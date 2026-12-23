/**
 * What the router MCP can do, independent of the transport: list domains
 * and sessions, read a session's chat, send a message and wait for its
 * answer, create a session, stop a turn, and guess the session a free-text
 * command is about.
 *
 * Messages go through deliverUserMessage, like the phone and the wake-ups:
 * a dead session is resumed with its whole conversation. A message is never
 * sent into a running turn (Claude would queue it, Codex would steer the
 * turn with it): the caller either gets "busy" or asks to queue, and queued
 * messages go out one at a time when the turn ends.
 *
 * Every forwarded message starts with "[message from <caller>, sent to this
 * session through the Companion router]" so the session knows who writes, and carries the client
 * message id "router-<ticket>", which is how the answer is found in the
 * history: the assistant text after that message, up to the turn's result.
 */
import { randomBytes } from "node:crypto";
import type { CliLauncher, SdkSessionInfo } from "../cli-launcher.js";
import type { WsBridge } from "../ws-bridge.js";
import type { CreateSessionRequest, CreateSessionResult } from "../session-orchestrator.js";
import type { BrowserIncomingMessage } from "../session-types.js";
import type { DomainInfo } from "../domain-store.js";
import type { Session } from "../ws-bridge-types.js";
import { companionBus } from "../event-bus.js";
import { deliverUserMessage } from "../session-delivery.js";
import { liveBackgroundWork } from "../session-work.js";
import { chatText } from "../session-chat.js";
import { matchSessions, type MatchableSession } from "./router-match.js";

export type RouterErrorCode =
  | "not_found"
  | "archived"
  | "busy"
  | "needs_input"
  | "backend_dead"
  | "timeout"
  | "invalid_argument"
  | "create_failed"
  | "ambiguous"
  | "no_match";

/** Everything the router answers: never thrown, always a value the caller can read aloud. */
export type RouterResult<T extends object = Record<string, unknown>> =
  | ({ ok: true } & T)
  | { ok: false; error: RouterErrorCode; message: string; [extra: string]: unknown };

export type SessionStatus = "idle" | "busy" | "needs_input" | "stopped" | "starting";

export interface SessionView {
  id: string;
  name: string;
  domain: string;
  backend: "claude" | "codex" | "local";
  status: SessionStatus;
  /** ISO time of the last message, if known. */
  last_activity?: string;
  cwd: string;
  model?: string;
  /** Background work (shells, monitors) still running after its turn: messages are still accepted. */
  background_tasks?: number;
  agent_run?: boolean;
}

export interface RouterDeps {
  launcher: Pick<CliLauncher, "listSessions" | "getSession" | "isAlive">;
  wsBridge: Pick<
    WsBridge,
    "getSession" | "getOrCreateSession" | "injectUserMessage" | "isCliConnected" | "injectInterrupt" | "broadcastNameUpdate"
  >;
  createSession: (body: CreateSessionRequest) => Promise<CreateSessionResult>;
  resetRelaunchBudget?: (sessionId: string) => void;
  listDomains: () => DomainInfo[];
  domainDir: (slug: string) => string;
  getName: (sessionId: string) => string | undefined;
  setName: (sessionId: string, name: string) => void;
  /** Who is writing, put in front of every forwarded message. */
  caller: () => string;
  /**
   * May queued messages still go out? False once the router is no longer in
   * full mode. A queued message also dies when the token changes (`epoch`):
   * whoever asked for it may be the reason it was regenerated.
   */
  canSend?: () => boolean;
  epoch?: () => number;
  now?: () => number;
}

type TicketStatus = "waiting_for_session" | "sent" | "done" | "failed" | "interrupted";

interface Ticket {
  id: string;
  sessionId: string;
  content: string;
  clientMsgId: string;
  status: TicketStatus;
  createdAt: number;
  sentAt?: number;
  doneAt?: number;
  reply?: string;
  error?: string;
  interruptRequested?: boolean;
  /** deps.epoch() when the ticket was made. */
  epoch: number;
  /** Someone else wrote to the session during the turn. */
  mixed?: boolean;
  waiters: Set<() => void>;
}

export interface TicketView {
  ticket: string;
  session_id: string;
  status: TicketStatus;
  reply?: string;
  error?: string;
  /** What the session is waiting for, when it stopped on a question. */
  needs_input?: string;
  /** The session's status while the ticket is not final. */
  session_status?: SessionStatus;
  /** Someone else wrote to the session during this turn: part of the reply may answer them. */
  mixed?: boolean;
}

/** Phases with no turn running (booting CLIs included, see isBusy). */
const REST_PHASES = new Set<string>(["ready", "terminated", "starting", "initializing"]);
const REPLY_MAX_CHARS = 12_000;
const MESSAGE_MAX_CHARS = 4_000;
const MESSAGES_MAX_TOTAL = 24_000;
const TEXT_MAX_CHARS = 20_000;
export const WAIT_DEFAULT_S = 90;
export const WAIT_MAX_S = 280;
/** A queued message gives up after this long without the turn ending. */
const QUEUE_MAX_MS = 30 * 60_000;
const QUEUE_POLL_MS = 5_000;
const TICKET_TTL_MS = 24 * 3_600_000;
/** A sent message with no answer after this long is given up (the turn may still finish in Companion). */
const SENT_MAX_MS = 6 * 3_600_000;
/**
 * Right after a delivery the CLI may not have reported its turn yet: a
 * second message in this window counts as sent into a running turn.
 */
const JUST_SENT_MS = 2 * 60_000;
const TICKETS_MAX = 200;

export class RouterService {
  private tickets = new Map<string, Ticket>();
  /** Last relaunch the router asked for, per session (nudgeRelaunch). */
  private nudged = new Map<string, number>();
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private started = false;
  private readonly now: () => number;

  private onResult = ({ sessionId, message }: { sessionId: string; message: BrowserIncomingMessage }) => {
    this.settleFromHistory(sessionId, message);
    this.flushQueue(sessionId);
  };
  private onExited = ({ sessionId }: { sessionId: string }) => {
    const queued = this.queuedInBridge(sessionId);
    for (const t of this.tickets.values()) {
      // Still in the bridge's queue: the relaunch that replaces this CLI delivers it.
      if (t.sessionId === sessionId && t.status === "sent" && !queued.includes(t.clientMsgId)) {
        this.finish(t, "failed", undefined, "backend_dead: the session's CLI exited before answering");
      }
    }
  };

  constructor(private deps: RouterDeps) {
    this.now = deps.now ?? Date.now;
  }

  start(): void {
    if (this.started) return;
    this.started = true;
    companionBus.on("message:result", this.onResult);
    companionBus.on("session:exited", this.onExited);
  }

  stop(): void {
    if (!this.started) return;
    this.started = false;
    companionBus.off("message:result", this.onResult);
    companionBus.off("session:exited", this.onExited);
    this.stopPoll();
  }

  // ── Reading ───────────────────────────────────────────────────────────────

  listDomains(): RouterResult<{ domains: Array<{ slug: string; name: string; description?: string; sessions: number; busy: number }> }> {
    const sessions = this.activeSessions();
    const domains = this.deps.listDomains().map((d) => {
      const mine = sessions.filter((s) => (s.domain ?? "global") === d.slug);
      return {
        slug: d.slug,
        name: d.name,
        ...(d.description ? { description: d.description } : {}),
        sessions: mine.length,
        busy: mine.filter((s) => this.status(s) === "busy").length,
      };
    });
    return { ok: true, domains };
  }

  listSessions(filter: { domain?: string; query?: string; backend?: string; status?: string; include_agent_runs?: boolean; limit?: number }): RouterResult<{ sessions: SessionView[]; total: number }> {
    let views = this.activeSessions({ includeAgentRuns: !!filter.include_agent_runs }).map((s) => this.view(s));
    if (filter.domain) {
      const slug = this.resolveDomain(filter.domain);
      if (!slug) return this.unknownDomain(filter.domain);
      views = views.filter((v) => v.domain === slug);
    }
    if (filter.backend) views = views.filter((v) => v.backend === filter.backend);
    if (filter.status) views = views.filter((v) => v.status === filter.status);
    if (filter.query) {
      const q = filter.query.toLowerCase();
      views = views.filter((v) => v.name.toLowerCase().includes(q) || v.cwd.toLowerCase().includes(q) || v.id.startsWith(q));
    }
    views.sort((a, b) => (b.last_activity ?? "").localeCompare(a.last_activity ?? ""));
    const limit = clampInt(filter.limit, 1, 100, 30);
    return { ok: true, total: views.length, sessions: views.slice(0, limit) };
  }

  getSession(id: string): RouterResult<{ session: SessionView & { needs_input?: string; last_reply?: string; pending_router_messages: number } }> {
    const found = this.findSession(id);
    if (!found.ok) return found;
    const info = found.info;
    const last = this.lastReply(info.sessionId);
    const pending = [...this.tickets.values()].filter((t) => t.sessionId === info.sessionId && (t.status === "sent" || t.status === "waiting_for_session")).length;
    const needs = this.needsInput(info.sessionId);
    return {
      ok: true,
      session: {
        ...this.view(info),
        ...(needs ? { needs_input: needs } : {}),
        ...(last ? { last_reply: truncate(last, 2_000) } : {}),
        pending_router_messages: pending,
      },
    };
  }

  getMessages(id: string, lastN?: number): RouterResult<{ session_id: string; messages: Array<{ role: "user" | "assistant"; text: string; at?: string }>; truncated: boolean }> {
    const found = this.findSession(id);
    if (!found.ok) return found;
    const n = clampInt(lastN, 1, 50, 10);
    const history = this.deps.wsBridge.getSession(found.info.sessionId)?.messageHistory ?? [];
    const picked: Array<{ role: "user" | "assistant"; text: string; at?: string }> = [];
    let total = 0;
    let truncated = false;
    for (let i = history.length - 1; i >= 0 && picked.length < n; i--) {
      const entry = history[i];
      const text = chatText(entry);
      if (!text) continue;
      const clipped = truncate(text, MESSAGE_MAX_CHARS);
      if (clipped !== text) truncated = true;
      if (total + clipped.length > MESSAGES_MAX_TOTAL) {
        truncated = true;
        break;
      }
      total += clipped.length;
      const ts = timestampOf(entry);
      picked.push({ role: entry.type === "user_message" ? "user" : "assistant", text: clipped, ...(ts ? { at: new Date(ts).toISOString() } : {}) });
    }
    return { ok: true, session_id: found.info.sessionId, messages: picked.reverse(), truncated };
  }

  // ── Sending ───────────────────────────────────────────────────────────────

  /**
   * Send `text` to a session. With `waitS` > 0, wait that long for the turn
   * to end and return its answer; otherwise (or on timeout) return a ticket
   * for get_reply.
   */
  async sendMessage(input: { sessionId: string; text: string; waitS?: number; ifBusy?: "fail" | "queue"; spoken?: boolean }): Promise<RouterResult<TicketView>> {
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (!text) return fail("invalid_argument", "text is empty");
    if (text.length > TEXT_MAX_CHARS) return fail("invalid_argument", `text is longer than ${TEXT_MAX_CHARS} characters`);
    const found = this.findSession(input.sessionId);
    if (!found.ok) return found;
    const sessionId = found.info.sessionId;

    const needs = this.deps.launcher.isAlive(sessionId) ? this.needsInput(sessionId) : undefined;
    if (needs && input.ifBusy !== "queue") {
      return fail("needs_input", `The session is waiting for an answer in Companion: ${needs}`, { session_id: sessionId });
    }
    const queuedAhead = this.queuedInBridge(sessionId).length;
    if (queuedAhead) this.nudgeRelaunch(sessionId);
    const blocked = !!needs || this.isBusy(sessionId) || this.inFlight(sessionId) || queuedAhead > 0;
    if (queuedAhead && !needs && input.ifBusy !== "queue") {
      return fail(
        "busy",
        `${queuedAhead} earlier message(s) are waiting for the session's CLI to start, and run first. Try again shortly, or send with if_busy="queue".`,
        { session_id: sessionId },
      );
    }
    if (blocked && input.ifBusy !== "queue") {
      return fail("busy", "The session is working on a turn. Try again later, or send with if_busy=\"queue\" to deliver it when the turn ends.", { session_id: sessionId });
    }

    const ticket = this.newTicket(sessionId, this.compose(text, !!input.spoken));
    if (!blocked) {
      const sent = this.deliver(ticket);
      if (!sent.ok) return sent;
    } else {
      this.startPoll();
    }
    return this.waitAndView(ticket, input.waitS);
  }

  /** The state of a ticket, or (with only a session) the session's last answer. */
  async getReply(input: { ticket?: string; sessionId?: string; waitS?: number }): Promise<RouterResult<TicketView | { session_id: string; status: SessionStatus; reply?: string }>> {
    if (input.ticket) {
      const ticket = this.tickets.get(input.ticket);
      if (!ticket) return fail("not_found", `No ticket ${input.ticket} (tickets are kept for 24 hours and lost on a Companion restart)`);
      return this.waitAndView(ticket, input.waitS ?? 0);
    }
    if (!input.sessionId) return fail("invalid_argument", "Give a ticket or a session_id");
    const found = this.findSession(input.sessionId);
    if (!found.ok) return found;
    const reply = this.lastReply(found.info.sessionId);
    return { ok: true, session_id: found.info.sessionId, status: this.status(found.info), ...(reply ? { reply: truncate(reply, REPLY_MAX_CHARS) } : {}) };
  }

  async createSession(input: {
    domain: string;
    backend?: string;
    cwd?: string;
    folder?: string;
    name?: string;
    prompt?: string;
    model?: string;
    effort?: string;
    waitS?: number;
    spoken?: boolean;
  }): Promise<RouterResult<{ session: SessionView } & Partial<TicketView>>> {
    const slug = this.resolveDomain(input.domain ?? "");
    if (!slug) return this.unknownDomain(input.domain ?? "");
    const backend = input.backend ?? "claude";
    if (backend !== "claude" && backend !== "codex" && backend !== "local") {
      return fail("invalid_argument", "backend must be claude, codex or local");
    }
    if (input.cwd && input.folder) return fail("invalid_argument", "Give cwd (an existing folder) or folder (a new one in the domain), not both");

    const body: CreateSessionRequest = {
      backend,
      domain: slug,
      ...(input.model && backend !== "local" ? { model: input.model } : {}),
      ...(backend === "local" ? { local: input.model ? { model: input.model } : {} } : {}),
      ...(input.effort ? { effort: input.effort } : {}),
      // Like a session created in the UI: nobody is at the keyboard to approve tools.
      ...(backend !== "codex" ? { permissionMode: "bypassPermissions" } : {}),
      ...(input.folder
        ? { folderMode: "new" as const, folderName: input.folder }
        : { folderMode: "existing" as const, cwd: input.cwd || this.deps.domainDir(slug) }),
    };
    let created: CreateSessionResult;
    try {
      created = await this.deps.createSession(body);
    } catch (err) {
      return fail("create_failed", err instanceof Error ? err.message : String(err));
    }
    if (!created.ok) return fail("create_failed", created.error, { status: created.status });
    const sessionId = created.session.sessionId;
    if (input.name?.trim()) {
      const name = input.name.trim().slice(0, 100);
      this.deps.setName(sessionId, name);
      this.deps.wsBridge.broadcastNameUpdate(sessionId, name);
    }
    const info = this.deps.launcher.getSession(sessionId) ?? created.session;
    if (!input.prompt?.trim()) return { ok: true, session: this.view(info) };
    const sent = await this.sendMessage({ sessionId, text: input.prompt, waitS: input.waitS, spoken: input.spoken });
    if (!sent.ok) return { ...sent, session: this.view(info) };
    const { ok: _ok, ...ticket } = sent;
    return { ok: true, session: this.view(info), ...ticket };
  }

  interrupt(sessionId: string): RouterResult<{ session_id: string; interrupted: boolean; message: string }> {
    const found = this.findSession(sessionId);
    if (!found.ok) return found;
    const id = found.info.sessionId;
    // Messages still waiting for this turn to end are dropped: they were meant for a session that is now being stopped.
    for (const t of this.tickets.values()) {
      if (t.sessionId === id && t.status === "waiting_for_session") this.finish(t, "interrupted", undefined, "Dropped: the session was interrupted before it was delivered");
    }
    if (!this.deps.launcher.isAlive(id) || !this.isBusy(id)) {
      const waiting = this.queuedInBridge(id).some((cid) => cid.startsWith("router-"));
      return {
        ok: true,
        session_id: id,
        interrupted: false,
        message: waiting
          ? "Nothing is running yet: a router message is queued for the session's restart and will still run"
          : "Nothing was running",
      };
    }
    for (const t of this.tickets.values()) if (t.sessionId === id && t.status === "sent") t.interruptRequested = true;
    const done = this.deps.wsBridge.injectInterrupt(id);
    return { ok: true, session_id: id, interrupted: done, message: done ? "Interrupt sent" : "The session could not be reached" };
  }

  /**
   * Pick the session a command is about and send it there. Ambiguous or
   * unmatched commands are not sent: the candidates come back instead.
   */
  async routeCommand(input: { text: string; message?: string; domainHint?: string; waitS?: number; ifBusy?: "fail" | "queue"; spoken?: boolean }): Promise<RouterResult> {
    const text = typeof input.text === "string" ? input.text.trim() : "";
    if (!text) return fail("invalid_argument", "text is empty");
    const hinted = input.domainHint ? this.resolveDomain(input.domainHint) : undefined;
    if (input.domainHint && !hinted) return this.unknownDomain(input.domainHint);
    const infos = this.activeSessions({ includeAgentRuns: true });
    const domainNames = new Map(this.deps.listDomains().map((d) => [d.slug, d.name]));
    const matchable: MatchableSession[] = infos.map((s) => {
      const view = this.view(s);
      return {
        id: s.sessionId,
        name: view.name,
        domain: view.domain,
        domainName: domainNames.get(view.domain) ?? view.domain,
        cwd: view.cwd,
        lastActivity: view.last_activity ? Date.parse(view.last_activity) : 0,
        agentRun: !!s.agentId,
      };
    });
    const match = matchSessions(text, matchable, { domain: hinted, now: this.now() });
    const byId = new Map(infos.map((s) => [s.sessionId, s]));
    const describe = (id: string, reasons: string[]) => ({ ...this.view(byId.get(id)!), why: reasons.join("; ") });

    if (!match.best) {
      const fallbackDomains = hinted ? [hinted] : match.domains;
      // Nothing scored: offer the most recent sessions of the domains the command names.
      const recent = match.candidates.length
        ? match.candidates.map((c) => describe(c.id, c.reasons))
        : infos
            .filter((s) => !s.agentId && fallbackDomains.includes(s.domain ?? "global"))
            .map((s) => ({ ...this.view(s), why: "recent session of the domain" }))
            .sort((a, b) => (b.last_activity ?? "").localeCompare(a.last_activity ?? ""))
            .slice(0, 5);
      const ambiguous = match.candidates.length > 1;
      return fail(
        ambiguous ? "ambiguous" : "no_match",
        ambiguous
          ? "More than one session fits: ask which one, then use send_message with its id."
          : recent.length
            ? "No session clearly fits: these are the recent sessions of the domain. Ask which one, or create_session."
            : "No session fits this command. Use list_sessions, or create_session in the right domain.",
        { candidates: recent, ...(fallbackDomains.length ? { domains: fallbackDomains } : {}) },
      );
    }

    const chosen = describe(match.best.id, match.best.reasons);
    const sent = await this.sendMessage({ sessionId: match.best.id, text: input.message?.trim() || text, waitS: input.waitS, ifBusy: input.ifBusy, spoken: input.spoken });
    return { ...sent, routed_to: chosen };
  }

  // ── Tickets ───────────────────────────────────────────────────────────────

  private compose(text: string, spoken: boolean): string {
    const tag = `[message from ${this.deps.caller()}, sent to this session through the Companion router${spoken ? "; it will be read aloud: answer briefly, in plain sentences" : ""}]`;
    return `${tag}\n${text}`;
  }

  private newTicket(sessionId: string, content: string): Ticket {
    this.prune();
    const id = `rt_${randomBytes(6).toString("hex")}`;
    const ticket: Ticket = {
      id,
      sessionId,
      content,
      clientMsgId: `router-${id}`,
      status: "waiting_for_session",
      createdAt: this.now(),
      epoch: this.deps.epoch?.() ?? 0,
      waiters: new Set(),
    };
    this.tickets.set(id, ticket);
    return ticket;
  }

  private deliver(ticket: Ticket): RouterResult {
    const result = deliverUserMessage(
      { launcher: this.deps.launcher, wsBridge: this.deps.wsBridge, resetRelaunchBudget: this.deps.resetRelaunchBudget },
      ticket.sessionId,
      ticket.content,
      undefined,
      { clientMsgId: ticket.clientMsgId },
    );
    if (!result.ok) {
      this.finish(ticket, "failed", undefined, result.error);
      return fail(result.status === 404 ? "not_found" : "archived", result.error, { session_id: ticket.sessionId });
    }
    ticket.status = "sent";
    ticket.sentAt = this.now();
    return { ok: true };
  }

  /**
   * A turn ended in `sessionId`: settle the router message it answered, if any.
   *
   * The answer is the assistant text after our message, up to this result.
   * If someone else wrote to the session meanwhile (the web UI, the phone)
   * part of it may answer them: the ticket says so (`mixed`). History order
   * cannot tell the two apart: a message typed while our turn runs is added
   * to the history at once, before the rest of our answer.
   *
   * A message still waiting in the bridge's queue (the CLI is restarting)
   * has not run yet, so this result is not its answer; that is also why a
   * send waits while anyone's message is queued there.
   */
  private settleFromHistory(sessionId: string, result: BrowserIncomingMessage): void {
    const queued = this.queuedInBridge(sessionId);
    const history = this.deps.wsBridge.getSession(sessionId)?.messageHistory ?? [];
    const data = result.type === "result" ? result.data : undefined;
    const sent = [...this.tickets.values()].filter((t) => t.sessionId === sessionId && t.status === "sent" && !queued.includes(t.clientMsgId));
    for (const ticket of sent) {
      const start = history.findIndex((m) => m.type === "user_message" && m.id === ticket.clientMsgId);
      if (start < 0) {
        // The bridge adds our message to the history when it is delivered, so
        // it is gone only if the history was trimmed (over 2000 entries) since.
        this.finish(ticket, "failed", undefined, "The message left the chat history before its turn ended: read the session with get_messages");
        continue;
      }
      const texts: string[] = [];
      let answered = false;
      let mixed = false;
      for (let i = start + 1; i < history.length; i++) {
        const entry = history[i];
        if (entry.type === "user_message") {
          if (entry.id !== ticket.clientMsgId) mixed = true;
        } else if (entry.type === "assistant") {
          answered = true;
          const t = chatText(entry);
          if (t) texts.push(t);
        }
      }
      // No assistant message after ours: this result ends something else, such
      // as the model-less turn a resumed Claude CLI runs for its own system
      // notifications (e.g. a background shell cut off by the restart).
      if (!answered && !data?.is_error && !ticket.interruptRequested) continue;
      const reply = texts.join("\n\n").trim();
      if (mixed) ticket.mixed = true;
      if (ticket.interruptRequested) {
        this.finish(ticket, "interrupted", reply || undefined, "The turn was interrupted");
      } else if (data?.is_error) {
        this.finish(ticket, "failed", reply || undefined, (data.result || data.subtype || "The turn ended with an error").toString().slice(0, 1_000));
      } else {
        this.finish(ticket, "done", reply || "(the session answered without text)");
      }
      // One result ends one turn.
      return;
    }
  }

  private finish(ticket: Ticket, status: TicketStatus, reply?: string, error?: string): void {
    ticket.status = status;
    ticket.doneAt = this.now();
    if (reply !== undefined) ticket.reply = reply;
    if (error !== undefined) ticket.error = error;
    for (const wake of ticket.waiters) wake();
    ticket.waiters.clear();
  }

  private async waitAndView(ticket: Ticket, waitS?: number): Promise<RouterResult<TicketView>> {
    const seconds = waitS === undefined ? WAIT_DEFAULT_S : clampInt(waitS, 0, WAIT_MAX_S, WAIT_DEFAULT_S);
    if (seconds > 0 && !isFinal(ticket.status)) {
      await new Promise<void>((resolve) => {
        const timer = setTimeout(done, seconds * 1_000);
        function done() {
          clearTimeout(timer);
          ticket.waiters.delete(done);
          resolve();
        }
        ticket.waiters.add(done);
      });
    }
    return { ok: true, ...this.ticketView(ticket) };
  }

  private ticketView(ticket: Ticket): TicketView {
    if (ticket.status === "sent" && this.now() - (ticket.sentAt ?? ticket.createdAt) > SENT_MAX_MS) {
      this.finish(ticket, "failed", undefined, "timeout: no answer within 6 hours (the turn may still end: read the session with get_messages)");
    }
    const final = isFinal(ticket.status);
    const needs = !final ? this.needsInput(ticket.sessionId) : undefined;
    const info = !final ? this.deps.launcher.getSession(ticket.sessionId) : undefined;
    return {
      ticket: ticket.id,
      session_id: ticket.sessionId,
      status: ticket.status,
      ...(ticket.reply ? { reply: truncate(ticket.reply, REPLY_MAX_CHARS) } : {}),
      ...(ticket.error ? { error: ticket.error } : {}),
      ...(ticket.mixed ? { mixed: true } : {}),
      ...(needs ? { needs_input: needs } : {}),
      ...(info ? { session_status: this.status(info) } : {}),
    };
  }

  /** Deliver the oldest queued message of a session whose turn has ended. */
  private flushQueue(sessionId?: string): void {
    const now = this.now();
    const waiting = [...this.tickets.values()].filter((t) => t.status === "waiting_for_session" && (!sessionId || t.sessionId === sessionId));
    const seen = new Set<string>();
    const allowed = this.deps.canSend?.() ?? true;
    const epoch = this.deps.epoch?.() ?? 0;
    for (const t of waiting) {
      if (!allowed || t.epoch !== epoch) {
        this.finish(t, "failed", undefined, allowed ? "Dropped: the router token was regenerated" : "Dropped: the router no longer has full access");
        continue;
      }
      if (now - t.createdAt > QUEUE_MAX_MS) {
        this.finish(t, "failed", undefined, "timeout: the session stayed busy for 30 minutes");
        continue;
      }
      if (seen.has(t.sessionId)) continue;
      seen.add(t.sessionId);
      const info = this.deps.launcher.getSession(t.sessionId);
      if (!info || info.archived) {
        this.finish(t, "failed", undefined, info ? "The session was archived" : "The session no longer exists");
        continue;
      }
      if (this.queuedInBridge(t.sessionId).length) {
        this.nudgeRelaunch(t.sessionId);
        continue;
      }
      if (this.isBusy(t.sessionId) || this.inFlight(t.sessionId) || this.needsInput(t.sessionId)) continue;
      this.deliver(t);
    }
    if (![...this.tickets.values()].some((t) => t.status === "waiting_for_session")) this.stopPoll();
  }

  private startPoll(): void {
    if (this.pollTimer) return;
    this.pollTimer = setInterval(() => this.flushQueue(), QUEUE_POLL_MS);
    this.pollTimer.unref?.();
  }

  private stopPoll(): void {
    if (this.pollTimer) clearInterval(this.pollTimer);
    this.pollTimer = null;
  }

  private prune(): void {
    const now = this.now();
    for (const t of this.tickets.values()) {
      if (t.status === "sent" && now - (t.sentAt ?? t.createdAt) > SENT_MAX_MS) this.finish(t, "failed", undefined, "timeout: no answer within 6 hours");
    }
    for (const [id, t] of this.tickets) {
      if (isFinal(t.status) && now - (t.doneAt ?? t.createdAt) > TICKET_TTL_MS) this.tickets.delete(id);
    }
    if (this.tickets.size < TICKETS_MAX) return;
    for (const [id, t] of this.tickets) {
      if (this.tickets.size < TICKETS_MAX) break;
      if (isFinal(t.status)) this.tickets.delete(id);
    }
  }

  // ── Sessions ──────────────────────────────────────────────────────────────

  private activeSessions(opts: { includeAgentRuns?: boolean } = {}): SdkSessionInfo[] {
    return this.deps.launcher.listSessions().filter((s) => !s.archived && (opts.includeAgentRuns || !s.agentId));
  }

  private findSession(id: string): { ok: true; info: SdkSessionInfo } | { ok: false; error: RouterErrorCode; message: string } {
    const wanted = typeof id === "string" ? id.trim() : "";
    if (!wanted) return fail("invalid_argument", "session_id is required");
    let info = this.deps.launcher.getSession(wanted);
    if (!info && wanted.length >= 6) {
      // Accept the short id shown in the UI, when it names exactly one session.
      const hits = this.deps.launcher.listSessions().filter((s) => s.sessionId.startsWith(wanted));
      if (hits.length === 1) info = hits[0];
    }
    if (!info) return fail("not_found", `No session ${wanted}`);
    if (info.archived) return fail("archived", `Session ${wanted} is archived`);
    return { ok: true, info };
  }

  private view(s: SdkSessionInfo): SessionView {
    const bridge = this.deps.wsBridge.getSession(s.sessionId);
    const last = bridge ? lastActivity(bridge) : 0;
    const activity = last || s.createdAt;
    const background = bridge && this.deps.launcher.isAlive(s.sessionId) ? liveBackgroundWork(bridge).length : 0;
    return {
      id: s.sessionId,
      name: this.deps.getName(s.sessionId) ?? s.name ?? s.sessionId.slice(0, 8),
      domain: s.domain ?? "global",
      backend: s.local ? "local" : (s.backendType ?? "claude"),
      status: this.status(s),
      ...(activity ? { last_activity: new Date(activity).toISOString() } : {}),
      cwd: bridge?.state.cwd || s.cwd,
      ...(s.model ? { model: s.model } : {}),
      ...(background ? { background_tasks: background } : {}),
      ...(s.agentId ? { agent_run: true } : {}),
    };
  }

  private status(s: SdkSessionInfo): SessionStatus {
    if (!this.deps.launcher.isAlive(s.sessionId)) return "stopped";
    if (this.needsInput(s.sessionId)) return "needs_input";
    if (this.isBusy(s.sessionId)) return "busy";
    if (s.state === "starting") return "starting";
    return "idle";
  }

  /**
   * A turn is running: the model is generating, a tool call is open, or an
   * approval is pending. A message now would not wait for the turn (Codex
   * steers it in), so it is refused or queued.
   *
   * Not isTurnBusy: that counts a CLI still booting as a turn, and over stdio
   * a relaunched CLI boots until its first message, so every session opened
   * in the browser would look busy (a message sent while it boots is queued
   * by the bridge). Not isSessionWorking either: background work (a Monitor,
   * a backgrounded shell) can outlive its turn by hours, and the session
   * takes new messages meanwhile; it is reported as background_tasks.
   */
  private isBusy(sessionId: string): boolean {
    const live = this.deps.wsBridge.getSession(sessionId);
    if (!live || !this.deps.wsBridge.isCliConnected(sessionId)) return false;
    if (live.pendingPermissions.size > 0 || live.openToolCalls.size > 0) return true;
    if (live.cliState === "running" || live.cliState === "requires_action") return true;
    return !REST_PHASES.has(live.stateMachine.phase);
  }

  /**
   * A router message went out moments ago and its turn has not shown up
   * yet. Older unanswered tickets do not block: if the session is not busy
   * by then, that answer was lost and must not lock the session forever.
   */
  private inFlight(sessionId: string): boolean {
    const now = this.now();
    return [...this.tickets.values()].some((t) => t.sessionId === sessionId && t.status === "sent" && now - (t.sentAt ?? 0) < JUST_SENT_MS);
  }

  /**
   * Messages wait in the bridge for a CLI that is not running: ask for the
   * relaunch that delivers them (the orchestrator dedupes the request), with
   * a fresh budget like a deliberate message gets. Nothing else would start
   * it until someone opened the session in the browser.
   */
  private nudgeRelaunch(sessionId: string): void {
    if (this.deps.launcher.isAlive(sessionId)) return;
    // At most once a minute: the queue poll runs every 5 s, and a CLI that
    // cannot start must not be relaunched in a loop.
    const now = this.now();
    if (now - (this.nudged.get(sessionId) ?? -Infinity) < 60_000) return;
    this.nudged.set(sessionId, now);
    this.deps.resetRelaunchBudget?.(sessionId);
    companionBus.emit("session:relaunch-needed", { sessionId });
  }

  /**
   * Client ids of the user messages waiting in the bridge for the CLI to
   * (re)connect, in order ("" for messages without one). They run before
   * anything sent now.
   */
  private queuedInBridge(sessionId: string): string[] {
    const pending = this.deps.wsBridge.getSession(sessionId)?.pendingMessages ?? [];
    const ids: string[] = [];
    for (const raw of pending) {
      try {
        const msg = JSON.parse(raw) as { type?: string; client_msg_id?: string };
        if (msg.type === "user_message") ids.push(msg.client_msg_id ?? "");
      } catch {
        // Not ours to judge.
      }
    }
    return ids;
  }


  /** The tool approval or MCP question the session is stopped on, as one line. */
  private needsInput(sessionId: string): string | undefined {
    const live = this.deps.wsBridge.getSession(sessionId);
    if (!live) return undefined;
    const perm = live.pendingPermissions.values().next().value;
    // A multiple-choice question: Claude puts its text only in the input, and a voice caller needs it.
    if (perm?.tool_name === "AskUserQuestion") return `approval for AskUserQuestion${questionText(perm.input)}`.slice(0, 600);
    if (perm) return `approval for ${perm.display_name || perm.tool_name}${perm.description ? `: ${perm.description}` : ""}`.slice(0, 300);
    const elicit = live.pendingElicitations?.values().next().value;
    if (elicit) return `question from ${elicit.request.server_name}: ${elicit.request.message}`.slice(0, 300);
    return undefined;
  }

  private lastReply(sessionId: string): string | undefined {
    const history = this.deps.wsBridge.getSession(sessionId)?.messageHistory ?? [];
    const texts: string[] = [];
    for (let i = history.length - 1; i >= 0; i--) {
      const entry = history[i];
      if (entry.type === "user_message") break;
      if (entry.type === "assistant") {
        const t = chatText(entry);
        if (t) texts.unshift(t);
      }
    }
    return texts.length ? texts.join("\n\n") : undefined;
  }

  private resolveDomain(value: string): string | undefined {
    const wanted = value.trim().toLowerCase();
    if (!wanted) return undefined;
    const domains = this.deps.listDomains();
    return (
      domains.find((d) => d.slug === wanted)?.slug ??
      domains.find((d) => d.name.toLowerCase() === wanted)?.slug ??
      (() => {
        const partial = domains.filter((d) => d.slug.includes(wanted) || d.name.toLowerCase().includes(wanted));
        return partial.length === 1 ? partial[0].slug : undefined;
      })()
    );
  }

  private unknownDomain(value: string): { ok: false; error: RouterErrorCode; message: string; domains: string[] } {
    return { ok: false, error: "not_found", message: `No domain "${value}"`, domains: this.deps.listDomains().map((d) => d.slug) };
  }
}

/** ": question (options: a, b)" for each question of an AskUserQuestion, "" when it has none. */
function questionText(input: unknown): string {
  const questions = (input as { questions?: unknown } | undefined)?.questions;
  if (!Array.isArray(questions)) return "";
  const lines = questions.flatMap((q: { question?: unknown; options?: unknown }) => {
    if (typeof q?.question !== "string" || !q.question.trim()) return [];
    const labels = Array.isArray(q.options) ? q.options.map((o: { label?: unknown }) => o?.label).filter((l) => typeof l === "string") : [];
    return [`${q.question.trim()}${labels.length ? ` (options: ${labels.join(", ")})` : ""}`];
  });
  return lines.length ? `: ${lines.join(" / ")}` : "";
}

function fail(error: RouterErrorCode, message: string, extra: Record<string, unknown> = {}): { ok: false; error: RouterErrorCode; message: string } {
  return { ok: false, error, message, ...extra };
}

function isFinal(status: TicketStatus): boolean {
  return status === "done" || status === "failed" || status === "interrupted";
}

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === "number" ? value : typeof value === "string" ? Number(value) : NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max)}… [${text.length - max} more characters]` : text;
}

function timestampOf(entry: BrowserIncomingMessage): number | undefined {
  const ts = (entry as { timestamp?: unknown }).timestamp;
  return typeof ts === "number" ? ts : undefined;
}

/** Time of the newest timestamped entry in the history. */
function lastActivity(session: Pick<Session, "messageHistory">): number {
  const history = session.messageHistory;
  for (let i = history.length - 1; i >= 0; i--) {
    const ts = timestampOf(history[i]);
    if (ts) return ts;
  }
  return 0;
}
