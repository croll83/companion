import type { ServerWebSocket, Subprocess } from "bun";
import type {
  BrowserOutgoingMessage,
  BrowserIncomingMessage,
  SessionState,
  PermissionRequest,
  BackendType,
  McpServerConfig,
} from "./session-types.js";
import type { SessionStore } from "./session-store.js";
import type { IBackendAdapter } from "./backend-adapter.js";
import { getName as sessionName } from "./session-names.js";
import { ClaudeAdapter } from "./claude-adapter.js";
import type { ChromeControl } from "./chrome-browser.js";
import type { RecorderManager } from "./recorder.js";
import { resolveSessionGitInfo } from "./session-git-info.js";
import type {
  Session,
  SocketData,
  CLISocketData,
  BrowserSocketData,
  GitSessionKey,
} from "./ws-bridge-types.js";
import { makeDefaultState } from "./ws-bridge-types.js";
export type { SocketData } from "./ws-bridge-types.js";
import {
  isHistoryBackedEvent,
} from "./ws-bridge-replay.js";
import {
  parseBrowserMessage,
  deduplicateBrowserMessage,
  IDEMPOTENT_BROWSER_MESSAGE_TYPES,
} from "./ws-bridge-browser-ingest.js";
import {
  appendHistory as appendHistoryFn,
  persistSession as persistSessionFn, historyTail, historyPage } from "./ws-bridge-persist.js";
import {
  broadcastToBrowsers as broadcastToBrowsersFn,
  sendToBrowser as sendToBrowserFn,
  EVENT_BUFFER_LIMIT,
} from "./ws-bridge-publish.js";
import {
  handleSetAiValidation,
} from "./ws-bridge-controls.js";
import {
  handleSessionSubscribe,
  handleSessionAck,
} from "./ws-bridge-browser.js";
import { validatePermission } from "./ai-validator.js";
import { getEffectiveAiValidation } from "./ai-validation-settings.js";
import { companionBus } from "./event-bus.js";
import { SessionStateMachine } from "./session-state-machine.js";
import { metricsCollector } from "./metrics-collector.js";
import { isSessionWorking, isTurnInFlight, liveBackgroundWork, noteWorkFromCliMessage, clearWorkTracking } from "./session-work.js";
import { getCodexEffortLevels, getCodexDefaultEffort } from "./codex-models.js";
import { log } from "./logger.js";
import { storeMessageAttachments } from "./attachment-store.js";
import {
  cancelElicitation,
  clearElicitations,
  handleElicitationAnswer,
  handleElicitationRequest,
  pendingElicitationMessages,
  type ElicitationContext,
} from "./ws-bridge-elicitation.js";

// ─── Bridge ───────────────────────────────────────────────────────────────────

const RETRYABLE_BACKEND_MESSAGE_TYPES = new Set<BrowserOutgoingMessage["type"]>([
  "user_message",
  "mcp_get_status",
  "mcp_toggle",
  "mcp_reconnect",
  "mcp_set_servers",
  "mcp_authenticate",
  "mcp_oauth_callback",
]);

export class WsBridge {
  private static readonly PROCESSED_CLIENT_MSG_ID_LIMIT = 1000;
  /** Maximum number of queued browser→backend messages per session to prevent unbounded memory growth. */
  private static readonly PENDING_MESSAGES_LIMIT = 200;
  private static readonly DISCONNECT_DEBOUNCE_MS = Number(
    process.env.COMPANION_DISCONNECT_DEBOUNCE_MS || "15000",
  );
  /** Shorter debounce for Codex: no WS cycling, so 5s is plenty. */
  private static readonly CODEX_DISCONNECT_DEBOUNCE_MS = Number(
    process.env.COMPANION_CODEX_DISCONNECT_DEBOUNCE_MS || "5000",
  );
  /**
   * Short debounce for the Claude *stdio* disconnect path. The 15s ws debounce
   * was a band-aid for the CLI WebSocket cycling every ~30s, which does NOT
   * happen in stdio mode (the only disconnect signal is the child's stdout EOF
   * on process exit). A relaunch reattaches via handleCLIStdioReady within this
   * window and cancels the timer, so 2.5s is enough to absorb that gap while
   * surfacing genuine deaths quickly.
   */
  private static readonly STDIO_DISCONNECT_DEBOUNCE_MS = Number(
    process.env.COMPANION_STDIO_DISCONNECT_DEBOUNCE_MS || "2500",
  );
  private disconnectTimers = new Map<string, ReturnType<typeof setTimeout>>();
  private idleKillTimers = new Map<string, ReturnType<typeof setInterval>>();
  private sessions = new Map<string, Session>();
  private store: SessionStore | null = null;
  private recorder: RecorderManager | null = null;
  private autoNamingAttempted = new Set<string>();
  /** Resolves whether a session is archived; see setArchivedCheck. */
  private isArchived: (sessionId: string) => boolean = () => false;
  /** Whether a session runs on a local provider; see setLocalCheck. */
  private isLocal: (sessionId: string) => boolean = () => false;
  /** A session's domain and whether it is an unattended agent run (the launcher's record): picks the MCP elicitation policy. */
  private elicitationContext: (sessionId: string) => ElicitationContext = () => ({ unattended: false });
  private userMsgCounter = 0;
  private static readonly GIT_SESSION_KEYS: GitSessionKey[] = [
    "git_branch",
    "is_worktree",
    "repo_root",
    "git_ahead",
    "git_behind",
  ];

  /** Set the Linear agent session ID on a Companion session and persist it. */
  setLinearSessionId(sessionId: string, linearSessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.state.linearSessionId = linearSessionId;
    this.persistSession(session);
  }

  /** Return all sessions that have a linearSessionId set (for map restoration on startup). */
  getLinearSessionMappings(): Array<{ sessionId: string; linearSessionId: string }> {
    const mappings: Array<{ sessionId: string; linearSessionId: string }> = [];
    for (const [sessionId, session] of this.sessions) {
      if (session.state.linearSessionId) {
        mappings.push({ sessionId, linearSessionId: session.state.linearSessionId });
      }
    }
    return mappings;
  }

  /**
   * Pre-populate slash_commands and skills on a session so they are
   * available to browsers immediately (before system.init from the CLI).
   * If system.init arrives later, it overwrites these with the CLI's
   * authoritative list (see handleSystemMessage).
   */
  prePopulateCommands(sessionId: string, slashCommands: string[], skills: string[]): void {
    const session = this.getOrCreateSession(sessionId);
    let changed = false;
    if (session.state.slash_commands.length === 0 && slashCommands.length > 0) {
      session.state.slash_commands = slashCommands;
      changed = true;
    }
    if (session.state.skills.length === 0 && skills.length > 0) {
      session.state.skills = skills;
      changed = true;
    }
    if (changed && session.browserSockets.size > 0) {
      this.broadcastToBrowsers(session, { type: "session_init", session: session.state });
    }
  }

  /** Push a message to all connected browsers for a session (public, for PRPoller etc.). */
  broadcastToSession(sessionId: string, msg: BrowserIncomingMessage): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.broadcastToBrowsers(session, msg);
  }

  /** Attach a persistent store. Call restoreFromDisk() after. */
  setStore(store: SessionStore): void {
    this.store = store;
  }

  /** Attach a recorder for raw message capture. */
  /**
   * Teach the bridge which sessions are archived.
   *
   * The watchdog used to emit session:idle-kill for archived sessions too and
   * rely on the orchestrator to drop them — but it announced the disconnect
   * itself, unconditionally. An archived session was therefore never killed yet
   * still shown as disconnected in the UI. Owning the check here keeps the
   * decision and the announcement in the same place.
   */
  setArchivedCheck(isArchived: (sessionId: string) => boolean): void {
    this.isArchived = isArchived;
  }

  resolveClaudePeer?: (pid: number) => string | undefined;

  /**
   * How to tell a session runs on a local provider (the launcher's record).
   * Its model is never switched: a Claude model would move the conversation
   * off the provider, and local thinking blocks carry no signature the
   * Anthropic API accepts. Its effort goes the normal Claude way (the CLI
   * sends it as output_config.effort, which the provider's proxy maps).
   */
  setLocalCheck(isLocal: (sessionId: string) => boolean): void {
    this.isLocal = isLocal;
  }

  setElicitationContext(context: (sessionId: string) => ElicitationContext): void {
    this.elicitationContext = context;
  }

  private elicitationDeps() {
    return { context: this.elicitationContext, broadcast: this.broadcastToBrowsers.bind(this) };
  }

  setRecorder(recorder: RecorderManager): void {
    this.recorder = recorder;
  }

  /** Restore sessions from disk (call once at startup). */
  restoreFromDisk(): number {
    if (!this.store) return 0;
    const persisted = this.store.loadAll();
    let count = 0;
    for (const p of persisted) {
      if (this.sessions.has(p.id)) continue; // don't overwrite live sessions
      const session: Session = {
        id: p.id,
        backendType: p.state.backend_type || "claude",
        backendAdapter: null,
        browserSockets: new Set(),
        openToolCalls: new Set(),
        backgroundTasks: new Map(),
        lastFocusTs: 0,
        state: p.state,
        pendingPermissions: new Map(p.pendingPermissions || []),
        messageHistory: p.messageHistory || [],
        pendingMessages: p.pendingMessages || [],
        nextEventSeq: p.nextEventSeq && p.nextEventSeq > 0 ? p.nextEventSeq : 1,
        eventBuffer: Array.isArray(p.eventBuffer) ? p.eventBuffer : [],
        lastAckSeq: typeof p.lastAckSeq === "number" ? p.lastAckSeq : 0,
        processedClientMessageIds: Array.isArray(p.processedClientMessageIds) ? p.processedClientMessageIds : [],
        processedClientMessageIdSet: new Set(
          Array.isArray(p.processedClientMessageIds) ? p.processedClientMessageIds : [],
        ),
        lastCliActivityTs: Date.now(),
        lastUserActivityTs: Date.now(),
        stateMachine: new SessionStateMachine(p.id, "terminated"),
      };
      session.state.backend_type = session.backendType;
      // Resolve git info for restored sessions (may have been persisted without it)
      resolveSessionGitInfo(session.state);
      this.sessions.set(p.id, session);
      // Restored sessions with completed turns don't need auto-naming re-triggered
      if (session.state.num_turns > 0) {
        this.autoNamingAttempted.add(session.id);
      }
      count++;
    }
    if (count > 0) {
      console.log(`[ws-bridge] Restored ${count} session(s) from disk`);
    }
    return count;
  }

  /** Persist a session to disk (debounced). Delegates to ws-bridge-persist. */
  private persistSession(session: Session): void {
    persistSessionFn(session, this.store);
  }

  /**
   * Point a session at another working folder (see SessionOrchestrator
   * changeSessionFolder): update the state, re-read git info for the new
   * folder and tell the browsers.
   */
  setSessionCwd(sessionId: string, cwd: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.state.cwd = cwd;
    this.refreshGitInfo(session, { notifyPoller: true });
    this.broadcastToBrowsers(session, {
      type: "session_update",
      session: {
        cwd,
        git_branch: session.state.git_branch,
        is_worktree: session.state.is_worktree,
        repo_root: session.state.repo_root,
        git_ahead: session.state.git_ahead,
        git_behind: session.state.git_behind,
      },
    });
    this.persistSession(session);
  }

  /**
   * Claude in Chrome controls of a session's live Claude CLI, or null (Codex,
   * no CLI attached). See chrome-browser.ts.
   */
  chromeControl(sessionId: string): ChromeControl | null {
    const adapter = this.sessions.get(sessionId)?.backendAdapter;
    if (!(adapter instanceof ClaudeAdapter) || !adapter.isConnected()) return null;
    return adapter;
  }

  private refreshGitInfo(
    session: Session,
    options: { broadcastUpdate?: boolean; notifyPoller?: boolean } = {},
  ): void {
    const before = {
      git_branch: session.state.git_branch,
      is_worktree: session.state.is_worktree,
      repo_root: session.state.repo_root,
      git_ahead: session.state.git_ahead,
      git_behind: session.state.git_behind,
    };

    resolveSessionGitInfo(session.state);

    let changed = false;
    for (const key of WsBridge.GIT_SESSION_KEYS) {
      if (session.state[key] !== before[key]) {
        changed = true;
        break;
      }
    }

    if (changed) {
      if (options.broadcastUpdate) {
        this.broadcastToBrowsers(session, {
          type: "session_update",
          session: {
            git_branch: session.state.git_branch,
            is_worktree: session.state.is_worktree,
            repo_root: session.state.repo_root,
            git_ahead: session.state.git_ahead,
            git_behind: session.state.git_behind,
          },
        });
      }
      this.persistSession(session);
    }

    if (options.notifyPoller && session.state.git_branch && session.state.cwd) {
      companionBus.emit("session:git-info-ready", { sessionId: session.id, cwd: session.state.cwd, branch: session.state.git_branch });
    }
  }

  // ── Session management ──────────────────────────────────────────────────

  getOrCreateSession(sessionId: string, backendType?: BackendType): Session {
    let session = this.sessions.get(sessionId);
    if (!session) {
      const type = backendType || "claude";
      session = {
        id: sessionId,
        backendType: type,
        backendAdapter: null,
        browserSockets: new Set(),
        openToolCalls: new Set(),
        backgroundTasks: new Map(),
        lastFocusTs: 0,
        state: makeDefaultState(sessionId, type),
        pendingPermissions: new Map(),
        messageHistory: [],
        pendingMessages: [],
        nextEventSeq: 1,
        eventBuffer: [],
        lastAckSeq: 0,
        processedClientMessageIds: [],
        processedClientMessageIdSet: new Set(),
        lastCliActivityTs: Date.now(),
        lastUserActivityTs: Date.now(),
        stateMachine: new SessionStateMachine(sessionId),
      };
      this.sessions.set(sessionId, session);
      this.wireStateMachineListeners(session);
    } else if (backendType) {
      // Only overwrite backendType when explicitly provided (e.g. attachBackendAdapter)
      // Prevents handleBrowserOpen from resetting codex→claude
      session.backendType = backendType;
      session.state.backend_type = backendType;
    }
    return session;
  }

  getSession(sessionId: string): Session | undefined {
    return this.sessions.get(sessionId);
  }

  getAllSessions(): SessionState[] {
    return Array.from(this.sessions.values()).map((s) => s.state);
  }

  /** Return per-session memory stats for diagnostics. */
  getSessionMemoryStats(): { id: string; browsers: number; historyLen: number; eventBufferLen: number; pendingMsgs: number }[] {
    return Array.from(this.sessions.values()).map((s) => ({
      id: s.id,
      browsers: s.browserSockets.size,
      historyLen: s.messageHistory.length,
      eventBufferLen: s.eventBuffer.length,
      pendingMsgs: s.pendingMessages.length,
    }));
  }

  /** Return current phase for each session (for metrics gauges). */
  getSessionPhases(): Map<string, import("./session-state-machine.js").SessionPhase> {
    const phases = new Map<string, import("./session-state-machine.js").SessionPhase>();
    for (const [id, session] of this.sessions) {
      phases.set(id, session.stateMachine.phase);
    }
    return phases;
  }

  getCodexRateLimits(sessionId: string) {
    const session = this.sessions.get(sessionId);
    return session?.backendAdapter?.getRateLimits?.() ?? null;
  }

  isCliConnected(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return session?.backendAdapter?.isConnected() ?? false;
  }

  removeSession(sessionId: string) {
    const session = this.sessions.get(sessionId);
    session?.unsubscribeStateMachine?.();
    this.cancelDisconnectTimer(sessionId);
    this.stopIdleKillWatchdog(sessionId);
    this.sessions.delete(sessionId);
    this.autoNamingAttempted.delete(sessionId);
    this.store?.remove(sessionId);
  }

  /** Wire state machine transition listener to broadcast phase changes. */
  private wireStateMachineListeners(session: Session): void {
    // Unsubscribe any previous listener (e.g. from session restoration) to prevent leaks
    session.unsubscribeStateMachine?.();
    session.unsubscribeStateMachine = session.stateMachine.onTransition((event) => {
      // Coming to rest ends any turn, so outstanding tool bookkeeping is stale.
      // Without this a tool whose summary never arrived would keep the session
      // "working" forever and the watchdog could never reclaim it.
      if (event.to === "ready") clearWorkTracking(session, "turn");
      if (event.to === "terminated") clearWorkTracking(session, "process");
      companionBus.emit("session:phase-changed", {
        sessionId: event.sessionId,
        from: event.from,
        to: event.to,
        trigger: event.trigger,
      });
      this.broadcastToBrowsers(session, {
        type: "session_phase",
        phase: event.to,
        previousPhase: event.from,
      });
    });
  }

  /**
   * Close all sockets (CLI + browsers) for a session and remove it.
   */
  closeSession(sessionId: string) {
    this.cancelDisconnectTimer(sessionId);
    this.stopIdleKillWatchdog(sessionId);
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Unsubscribe state machine listener to prevent leaks
    session.unsubscribeStateMachine?.();

    // Disconnect backend adapter (Claude or Codex)
    if (session.backendAdapter) {
      session.backendAdapter.disconnect().catch(() => {});
      session.backendAdapter = null;
    }

    // Close all browser sockets
    for (const ws of session.browserSockets) {
      try { ws.close(); } catch {}
    }
    session.browserSockets.clear();

    this.sessions.delete(sessionId);
    this.autoNamingAttempted.delete(sessionId);
    this.store?.remove(sessionId);
  }

  // ── Backend adapter attachment ────────────────────────────────────────────

  /**
   * Attach a backend adapter (Claude or Codex) to a session.
   * Wires up the shared event pipeline: activity tracking, session state
   * merging, history appending, broadcasting, and persistence.
   */
  attachBackendAdapter(sessionId: string, adapter: IBackendAdapter, backendType?: BackendType): void {
    const session = this.getOrCreateSession(sessionId, backendType);
    // A new process is attached: an idle-kill still waiting for the old one's exit no longer applies.
    session.idleKilled = false;
    session.backendAdapter = adapter;

    // Advance the state machine so that system_init (starting → ready) is reachable.
    // For Claude, handleCLIOpen does starting → initializing via cli_ws_open.
    // For Codex (and any non-Claude adapter), the adapter attachment IS the transport
    // open event — no separate WS open fires — so do the equivalent transition here.
    // Also handles relaunched sessions stuck in "terminated": step through
    // terminated → starting → initializing so system_init can land on "ready".
    if (!(adapter instanceof ClaudeAdapter)) {
      // Cancel any pending disconnect debounce — new adapter is reconnecting
      this.cancelDisconnectTimer(sessionId);
      const phase = session.stateMachine.phase;
      if (phase === "terminated") {
        session.stateMachine.transition("starting", "adapter_reattached");
      }
      // starting → initializing (or reconnecting → initializing)
      session.stateMachine.transition("initializing", "adapter_attached");
    }

    if (adapter instanceof ClaudeAdapter) {
      adapter.prepareContact = (pid, summary) => {
        const id = this.resolveClaudePeer?.(pid);
        const peer = id && this.sessions.get(id);
        if (!peer || peer === session) return;
        return () => {
          if (this.sessions.get(peer.id) !== peer || this.sessions.get(session.id) !== session) return;
          const timestamp = Date.now();
          // UI history only. Never feed an extra prompt into either CLI.
          for (const target of [session, peer]) {
            const incoming = target === peer;
            const peerId = incoming ? session.id : peer.id;
            const notice: BrowserIncomingMessage = {
              type: "system_event", timestamp,
              event: { subtype: "session_contact", peerId, incoming, summary,
                peerName: sessionName(peerId) || peerId.slice(0, 8) },
            };
            this.appendHistory(target, notice);
            this.persistSession(target);
            this.broadcastToBrowsers(target, notice);
          }
        };
      };
    }

    // ── onBrowserMessage — messages from backend → browsers ──────────────
    adapter.onBrowserMessage((msg) => {
      // The end of a process that was replaced is not an error of this session.
      if (msg.type === "error" && session.backendAdapter && session.backendAdapter !== adapter) return;
      // Track activity for idle detection
      session.lastCliActivityTs = Date.now();
      noteWorkFromCliMessage(session, msg);
      metricsCollector.recordMessageProcessed(msg.type);

      // -- session_init: merge into session state, broadcast, persist -----
      if (msg.type === "session_init") {
        // Exclude session_id from the spread: the CLI reports its own internal
        // session ID which differs from the Companion's session ID.  Allowing
        // it to overwrite session.state.session_id causes the browser to key
        // the session under the wrong ID, producing duplicate sidebar entries.
        const { slash_commands, skills, session_id: _cliSessionId, ...rest } = msg.session;
        session.state = {
          ...session.state,
          ...rest,
          // Preserve pre-populated commands/skills when adapter sends empty arrays
          ...(slash_commands?.length ? { slash_commands } : {}),
          ...(skills?.length ? { skills } : {}),
          backend_type: session.backendType,
        };
        // Codex effort levels are per-model and only readable server-side, so
        // they travel with the session. This used to live only in a separate
        // Codex handler module that nothing in production called (removed
        // 2026-09-23) — its tests passed against code that never ran, and every
        // Codex session reached the browser without levels, hiding the effort
        // selector. Must happen before the broadcast below, or the UI gets them late.
        if (session.backendType === "codex") this.applyCodexEffort(session);
        this.refreshGitInfo(session, { notifyPoller: true });
        this.broadcastToBrowsers(session, { type: "session_init", session: session.state });
        session.stateMachine.transition("ready", "system_init");
        this.persistSession(session);
        return;
      }

      // -- session_update: merge into session state, persist ---------------
      if (msg.type === "session_update") {
        // Exclude session_id — same rationale as session_init above.
        const { slash_commands, skills, session_id: _cliSessionId, ...rest } = msg.session;
        session.state = {
          ...session.state,
          ...rest,
          ...(slash_commands?.length ? { slash_commands } : {}),
          ...(skills?.length ? { skills } : {}),
          backend_type: session.backendType,
        };
        // The adapter only reports ultracode once the CLI has confirmed it, so
        // this is the moment to make it survive relaunches.
        if (typeof rest.ultracode === "boolean") {
          companionBus.emit("session:ultracode-changed", { sessionId: session.id, enabled: rest.ultracode });
        }
        // Claude effort applied at runtime: record it so --effort carries it
        // into the next launch. No relaunch — the CLI already runs on it.
        if (session.backendType === "claude" && typeof rest.effort === "string" && rest.effortConfirmedAt) {
          companionBus.emit("session:effort-applied", { sessionId: session.id, effort: rest.effort });
        }
        this.refreshGitInfo(session, { notifyPoller: true });
        this.persistSession(session);
        if (session.pendingMessages.length > 0 && adapter.isConnected()) {
          this.flushQueuedBrowserMessages(session, adapter, "backend_session_update");
        }
      }

      // -- status_change: update compacting flag ---------------------------
      if (msg.type === "status_change") {
        const st = (msg as { status?: string | null }).status ?? null;
        const ph = session.stateMachine.phase;
        session.state.is_compacting = st === "compacting";
        if (st === "compacting") {
          session.stateMachine.transition("compacting", "compaction_started");
        } else if (ph === "compacting") {
          // Compaction ended. Rest at ready; the next assistant/stream frame
          // (see below) flips back to streaming if a turn is still in flight.
          session.stateMachine.transition("ready", "compaction_ended");
        } else if (st === "requesting" && (ph === "ready" || ph === "initializing")) {
          // The CLI is starting a model request: a turn is in flight even if
          // nothing routed a user_message through here (post-relaunch flush).
          session.stateMachine.transition("streaming", "cli_requesting");
        }
        // NEVER force `ready` from `streaming` on an arbitrary status: the CLI
        // emits status "requesting" before every API call, and doing so put a
        // live turn in `ready`, where the idle-kill watchdog would SIGTERM it
        // after 5 quiet minutes (long thinking / long tool). Root cause of the
        // "hangs" and lost answers seen over 2026-08-31 → 09-02.
        // Claude status messages may include permissionMode (not in the typed interface).
        // When the CLI changes mode autonomously (e.g. after ExitPlanMode approval),
        // we must broadcast the update so browsers sync their UI (plan toggle, etc.).
        const permMode = (msg as unknown as { permissionMode?: string }).permissionMode;
        if (permMode && permMode !== session.state.permissionMode) {
          session.state.permissionMode = permMode;
          this.broadcastToBrowsers(session, {
            type: "session_update",
            session: { permissionMode: permMode },
          });
        }
        this.persistSession(session);
      }

      if (msg.type === "user_message") {
        const alreadyPersisted = msg.id
          ? session.messageHistory.some((entry) => entry.type === "user_message" && entry.id === msg.id)
          : false;
        if (!alreadyPersisted) {
          this.appendHistory(session, msg);
          this.persistSession(session);
        }
      }

      // -- assistant: append to history, notify listeners ------------------
      if (msg.type === "assistant") {
        this.markStreamingOnCliOutput(session, "assistant_frame");
        const assistantMsg = { ...msg, timestamp: msg.timestamp || Date.now() };
        this.appendHistory(session, assistantMsg);
        this.persistSession(session);
        companionBus.emit("message:assistant", { sessionId: session.id, message: assistantMsg });

        // Refusal: the model declined (HTTP 200, empty content). Surface the
        // reason to the browser so it isn't rendered as a blank assistant turn.
        // Effort-capable models (fable-5) refuse via stop_reason rather than an
        // error, so this must be detected explicitly, not treated as success.
        const m = msg.message;
        if (m?.stop_reason === "refusal") {
          this.broadcastToBrowsers(session, {
            type: "refusal",
            category: m.stop_details?.category,
            explanation: m.stop_details?.explanation,
            model: m.model,
          });
        }
      }

      if (msg.type === "stream_event") {
        this.markStreamingOnCliOutput(session, "stream_event");
        companionBus.emit("message:stream_event", { sessionId: session.id, message: msg });
      }

      // -- result: update session cost/turns, refresh git, notify listeners
      if (msg.type === "result") {
        const resultData = msg.data;
        session.state.total_cost_usd = resultData.total_cost_usd;
        session.state.num_turns = resultData.num_turns;
        if (typeof resultData.total_lines_added === "number") {
          session.state.total_lines_added = resultData.total_lines_added;
        }
        if (typeof resultData.total_lines_removed === "number") {
          session.state.total_lines_removed = resultData.total_lines_removed;
        }
        if (resultData.modelUsage) {
          for (const usage of Object.values(resultData.modelUsage)) {
            if (usage.contextWindow > 0) {
              const pct = Math.round(
                ((usage.inputTokens + usage.outputTokens) / usage.contextWindow) * 100
              );
              session.state.context_used_percent = Math.max(0, Math.min(pct, 100));
            }
          }
        }
        this.refreshGitInfo(session, { broadcastUpdate: true, notifyPoller: true });
        this.appendHistory(session, msg);
        session.stateMachine.transition("ready", "turn_completed");
        this.persistSession(session);
        companionBus.emit("message:result", { sessionId: session.id, message: msg });

        // Trigger auto-naming after first successful result
        if (
          !(resultData as { is_error?: boolean }).is_error &&
          !this.autoNamingAttempted.has(session.id)
        ) {
          this.autoNamingAttempted.add(session.id);
          const firstUserMsg = session.messageHistory.find((m) => m.type === "user_message");
          if (firstUserMsg && firstUserMsg.type === "user_message") {
            companionBus.emit("session:first-turn-completed", { sessionId: session.id, firstUserMessage: firstUserMsg.content });
          }
        }
      }

      // -- elicitation_request: an MCP server asks something; always answered (ws-bridge-elicitation.ts)
      if (msg.type === "elicitation_request") {
        handleElicitationRequest(session, adapter, msg.request, this.elicitationDeps());
        return;
      }

      // -- permission_request: AI validation, add to pending ---------------
      if (msg.type === "permission_request") {
        const perm = msg.request;
        metricsCollector.recordPermissionRequested(perm.request_id, session.id);

        // AI Validation Mode: evaluate the tool call before showing to user
        const aiSettings = getEffectiveAiValidation(session.state);
        if (
          aiSettings.enabled
          && aiSettings.anthropicApiKey
          && perm.tool_name !== "AskUserQuestion"
          && perm.tool_name !== "ExitPlanMode"
        ) {
          // Run AI validation async
          this.handleAiValidation(session, adapter, perm).catch((err) => {
            console.warn(`[ws-bridge] AI validation error for tool=${perm.tool_name} request_id=${perm.request_id} session=${session.id}, falling through to manual:`, err);
            // On error, fall through to normal permission flow
            session.pendingPermissions.set(perm.request_id, perm);
            session.stateMachine.transition("awaiting_permission", "ai_validation_error_fallback");
            this.persistSession(session);
            this.broadcastToBrowsers(session, msg);
          });
          return; // Don't broadcast yet — AI validation is async
        }

        session.pendingPermissions.set(perm.request_id, perm);
        session.stateMachine.transition("awaiting_permission", "permission_requested");
        this.persistSession(session);
      }

      // -- permission_cancelled: remove from pending -----------------------
      if (msg.type === "permission_cancelled") {
        const reqId = (msg as { request_id: string }).request_id;
        session.pendingPermissions.delete(reqId);
        // The CLI withdraws an elicitation the same way.
        cancelElicitation(session, reqId, this.elicitationDeps());
        // If no more pending permissions, transition back to streaming
        if (session.pendingPermissions.size === 0 && session.stateMachine.phase === "awaiting_permission") {
          session.stateMachine.transition("streaming", "permission_cancelled");
        }
        this.persistSession(session);
      }

      // -- system_event: append to history (except hook_progress) ----------
      if (msg.type === "system_event") {
        const event = msg.event;
        if (event.subtype !== "hook_progress") {
          this.appendHistory(session, msg);
          this.persistSession(session);
        }
      }

      // Broadcast all messages to browsers
      this.broadcastToBrowsers(session, msg);
    });

    // ── onSessionMeta — metadata updates (CLI session ID, model, cwd) ────
    adapter.onSessionMeta((meta) => {
      // A replaced adapter that finishes initializing late must not point the
      // session at its own thread (2026-12-16: an orphan Codex did).
      if (session.backendAdapter && session.backendAdapter !== adapter) {
        log.warn("ws-bridge", "Ignoring session metadata from a replaced adapter", { sessionId, cliSessionId: meta.cliSessionId });
        return;
      }
      if (meta.cliSessionId) {
        companionBus.emit("session:cli-id-received", { sessionId: session.id, cliSessionId: meta.cliSessionId });
      }
      if (meta.model) session.state.model = meta.model;
      if (meta.cwd) {
        session.state.cwd = meta.cwd;
      }
      session.state.backend_type = session.backendType;
      this.refreshGitInfo(session, { broadcastUpdate: true, notifyPoller: true });
      this.persistSession(session);
      if (session.pendingMessages.length > 0 && adapter.isConnected()) {
        this.flushQueuedBrowserMessages(session, adapter, "backend_session_meta");
      }
    });

    // ── onDisconnect — handle transport disconnection ────────────────────
    adapter.onDisconnect(() => {
      // Guard: only act if THIS adapter is still the active one
      if (session.backendAdapter !== adapter) {
        console.log(`[ws-bridge] Ignoring stale disconnect for session ${sessionId} (adapter replaced)`);
        return;
      }
      // Questions to a backend that is gone can no longer be answered.
      clearElicitations(session, this.elicitationDeps());

      if (adapter instanceof ClaudeAdapter) {
        // ws transport: the CLI WebSocket close (handleCLIClose) owns the
        // debounce. stdio transport: no WebSocket ever opens, so handleCLIClose
        // never fires — this onDisconnect (triggered when the child's stdout
        // closes on process exit) is the only disconnect signal. Run the same
        // debounce → terminated → cli_disconnected path so the browser shows
        // the Reconnect button instead of a silently-dead session.
        if (adapter.isStdio()) {
          this.scheduleCliDisconnectConfirm(
            session,
            sessionId,
            "cli_stdio_closed",
            WsBridge.STDIO_DISCONNECT_DEBOUNCE_MS,
          );
        }
        return;
      }

      // For Codex adapters: transition to "reconnecting" with a short debounce
      // (5s vs 15s for Claude Code, since Codex doesn't cycle its WebSocket).
      session.backendAdapter = null;
      if (this.endIdleKilled(session)) return;
      session.stateMachine.transition("reconnecting", "codex_adapter_disconnected");
      this.persistSession(session);
      log.info("ws-bridge", "Codex adapter disconnected, starting debounce", { sessionId });

      const existing = this.disconnectTimers.get(sessionId);
      if (existing) clearTimeout(existing);
      this.disconnectTimers.set(sessionId, setTimeout(() => {
        this.disconnectTimers.delete(sessionId);
        // Check if a new adapter reconnected during the grace period
        if (session.backendAdapter?.isConnected()) return;

        log.warn("ws-bridge", "Codex disconnect confirmed", { sessionId });
        session.stateMachine.transition("terminated", "disconnect_confirmed");
        this.persistSession(session);
        this.notifyCliConnection(session, false, "codex_disconnect_confirmed");

        // No auto-relaunch — user clicks "Reconnect" in the UI.
      }, WsBridge.CODEX_DISCONNECT_DEBOUNCE_MS));
    });

    // ── onInitError (optional) ───────────────────────────────────────────
    adapter.onInitError?.((error, undelivered = []) => {
      const current = session.backendAdapter;
      const replaced = !!current && current !== adapter;
      log.error("ws-bridge", "Backend init error", { sessionId, error, replaced, undelivered: undelivered.length });
      // A message accepted by a launch that failed waits for the next one: a
      // wake-up or a Telegram message has nobody to send it again.
      if (undelivered.length > 0) {
        session.pendingMessages.unshift(...undelivered.map((m) => JSON.stringify(m)));
        if (replaced && current.isConnected()) this.flushQueuedBrowserMessages(session, current, "replaced_adapter_failed");
        this.persistSession(session);
      }
      if (replaced) return;
      this.broadcastToBrowsers(session, { type: "error", message: error });
    });

    // Flush pending messages for non-Claude backends (Codex uses stdio, not
    // a CLI WebSocket, so handleCLIOpen never runs to flush the queue).
    // For Claude backends, handleCLIOpen handles this after attachWebSocket.
    if (!(adapter instanceof ClaudeAdapter) && session.pendingMessages.length > 0) {
      this.flushQueuedBrowserMessages(session, adapter, "adapter_attach");
      this.persistSession(session);
    }

    // Broadcast cli_connected (deduped) and start the activity-based idle-kill
    // watchdog now that the CLI is live (idempotent).
    this.notifyCliConnection(session, true, "adapter_attached");
    this.startIdleKillWatchdog(sessionId);
    log.info("ws-bridge", "Backend adapter attached", {
      sessionId,
      backendType: session.backendType,
    });
  }

  /** AI validation for permission requests — shared by Claude and Codex paths. */
  private async handleAiValidation(
    session: Session,
    adapter: IBackendAdapter,
    perm: PermissionRequest,
  ): Promise<void> {
    const aiSettings = getEffectiveAiValidation(session.state);
    const result = await validatePermission(
      perm.tool_name,
      perm.input,
      perm.description,
    );

    perm.ai_validation = {
      verdict: result.verdict,
      reason: result.reason,
      ruleBasedOnly: result.ruleBasedOnly,
    };

    // Auto-approve safe tools
    if (result.verdict === "safe" && aiSettings.autoApprove) {
      metricsCollector.recordPermissionResolved(perm.request_id, "allow", true);
      this.broadcastToBrowsers(session, {
        type: "permission_auto_resolved",
        request: perm,
        behavior: "allow",
        reason: result.reason,
      });
      adapter.send({
        type: "permission_response",
        request_id: perm.request_id,
        behavior: "allow",
        updated_input: perm.input,
      });
      return;
    }

    // Auto-deny dangerous tools
    if (result.verdict === "dangerous" && aiSettings.autoDeny) {
      metricsCollector.recordPermissionResolved(perm.request_id, "deny", true);
      this.broadcastToBrowsers(session, {
        type: "permission_auto_resolved",
        request: perm,
        behavior: "deny",
        reason: result.reason,
      });
      adapter.send({
        type: "permission_response",
        request_id: perm.request_id,
        behavior: "deny",
      });
      return;
    }

    // Uncertain or auto-action disabled: fall through to manual
    session.pendingPermissions.set(perm.request_id, perm);
    session.stateMachine.transition("awaiting_permission", "ai_validation_manual_fallback");
    this.persistSession(session);
    this.broadcastToBrowsers(session, {
      type: "permission_request",
      request: perm,
    });
  }

  /**
   * Single, deduped entry point for CLI connection notifications.
   *
   * Routes every cli_connected / cli_disconnected broadcast through here so
   * the browser never sees a redundant transition (e.g. two cli_disconnected
   * in a row from both the disconnect debounce and the orchestrator's exit
   * handler). Dedupe is tracked on session.lastConnectionBroadcast and reset
   * on the opposite edge, so connected → disconnected → connected re-broadcasts
   * correctly.
   *
   * On a disconnected edge we also cancel any pending permissions: a dead CLI
   * will never answer them, and leaving them pending would strand the UI on a
   * permission banner. Each is cancelled with permission_cancelled so the
   * browser clears its banner.
   */
  private notifyCliConnection(session: Session, connected: boolean, reason: string): void {
    const next = connected ? "connected" : "disconnected";
    if (session.lastConnectionBroadcast === next) return; // deduped no-op
    session.lastConnectionBroadcast = next;

    if (connected) {
      log.info("ws-bridge", "CLI connection notification", { sessionId: session.id, connected, reason });
      this.broadcastToBrowsers(session, { type: "cli_connected" });
      return;
    }

    log.info("ws-bridge", "CLI connection notification", { sessionId: session.id, connected, reason });
    this.broadcastToBrowsers(session, { type: "cli_disconnected" });
    // Cancel pending permissions — the CLI is gone and can't resolve them.
    for (const [reqId] of session.pendingPermissions) {
      this.broadcastToBrowsers(session, { type: "permission_cancelled", request_id: reqId });
    }
    session.pendingPermissions.clear();
  }

  /**
   * Re-tell every browser that the CLI is alive, bypassing the dedupe.
   *
   * For a Reconnect pressed on a session whose CLI is in fact connected: the
   * browser was showing stale state, and the fix is to correct the browser,
   * not to kill a CLI that is working.
   */
  resyncCliConnected(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    session.lastConnectionBroadcast = "connected";
    this.broadcastToBrowsers(session, { type: "cli_connected" });
    // Only re-send a phase the browser reads as "connected". starting /
    // initializing / reconnecting / terminated all map to cliConnected=false in
    // the frontend and would undo the cli_connected just sent (caught in review).
    const phase = session.stateMachine.phase;
    if (phase === "ready" || phase === "streaming" || phase === "awaiting_permission" || phase === "compacting") {
      this.broadcastToBrowsers(session, { type: "session_phase", phase, previousPhase: phase });
    }
  }

  /**
   * Public wrapper for the orchestrator to announce a confirmed CLI death
   * (e.g. from the session:exited handler when no relaunch is in progress).
   * No-op for unknown sessions.
   */
  notifyCliDisconnected(sessionId: string, reason = "process_exited"): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.notifyCliConnection(session, false, reason);
  }

  /** Cancel a pending disconnect debounce timer for a session, if any. */
  cancelDisconnectTimer(sessionId: string): boolean {
    const timer = this.disconnectTimers.get(sessionId);
    if (!timer) return false;
    clearTimeout(timer);
    this.disconnectTimers.delete(sessionId);
    return true;
  }

  // ── CLI WebSocket handlers ──────────────────────────────────────────────

  handleCLIOpen(ws: ServerWebSocket<SocketData>, sessionId: string) {
    metricsCollector.recordWsConnection("cli", "open");
    this.recorder?.recordEvent(sessionId, "ws_open", "cli");
    const session = this.getOrCreateSession(sessionId);

    // Create or retrieve ClaudeAdapter for this session
    let adapter: ClaudeAdapter;
    let isNewAdapter = false;
    if (session.backendAdapter instanceof ClaudeAdapter) {
      adapter = session.backendAdapter;
    } else {
      isNewAdapter = true;
      adapter = new ClaudeAdapter(sessionId, {
        recorder: this.recorder,
        onActivityUpdate: () => { session.lastCliActivityTs = Date.now(); },
      });
      // Wire up the shared event pipeline via attachBackendAdapter
      // (also broadcasts cli_connected for new adapters)
      this.attachBackendAdapter(sessionId, adapter);
    }
    // For relaunched sessions the state machine may be "terminated".
    // Step through terminated → starting first so the cli_ws_open trigger can land.
    if (session.stateMachine.phase === "terminated") {
      session.stateMachine.transition("starting", "cli_reattached");
    }
    session.stateMachine.transition("initializing", "cli_ws_open");

    // Cancel any pending disconnect debounce timer — CLI reconnected in time
    if (this.cancelDisconnectTimer(sessionId)) {
      log.info("ws-bridge", "CLI reconnected (debounce cancelled)", { sessionId });
    } else {
      log.info("ws-bridge", "CLI connected", { sessionId });
    }

    // Attach the raw WebSocket to the adapter (flushes pending NDJSON)
    adapter.attachWebSocket(ws);

    // Broadcast cli_connected on reconnection (new adapters already got this
    // via attachBackendAdapter; notifyCliConnection dedupes either way). Also
    // (re)start the activity-based idle-kill watchdog.
    if (!isNewAdapter) {
      this.notifyCliConnection(session, true, "cli_ws_reconnected");
    }
    this.startIdleKillWatchdog(sessionId);

    // Flush any messages queued while waiting for the CLI WebSocket.
    // Per the SDK protocol, the CLI emits system.init ONLY AFTER it receives
    // the first user message (verified empirically against the raw recordings:
    // the order is always `out cli user` then `in cli system/init`, 39/39). So
    // the queued message must be sent as soon as the transport is open —
    // gating the flush on system.init would DEADLOCK (init never arrives
    // because the message that triggers it was never sent).
    if (session.pendingMessages.length > 0) {
      console.log(`[ws-bridge] Flushing ${session.pendingMessages.length} queued message(s) on CLI connect for session ${sessionId}`);
      const queued = session.pendingMessages.splice(0);
      for (const raw of queued) {
        try {
          const queued_msg = JSON.parse(raw) as BrowserOutgoingMessage;
          if (adapter.send(queued_msg)) this.noteFlushedUserTurn(session, queued_msg);
        } catch {
          console.warn(`[ws-bridge] Failed to parse queued message: ${raw.substring(0, 100)}`);
        }
      }
    }
  }

  /**
   * stdio equivalent of handleCLIOpen: the launcher spawned a host Claude CLI
   * without --sdk-url and handed us its live process. We attach a ClaudeAdapter
   * to the child's stdin/stdout instead of waiting for an inbound WebSocket.
   */
  handleCLIStdioReady(sessionId: string, proc: Subprocess<"pipe", "pipe", "pipe">) {
    this.recorder?.recordEvent(sessionId, "ws_open", "cli");
    const session = this.getOrCreateSession(sessionId);
    // A new CLI process: whatever the previous one was running in the
    // background died with it. It will re-announce its own set.
    clearWorkTracking(session, "process");

    // Create or retrieve ClaudeAdapter for this session
    let adapter: ClaudeAdapter;
    let isNewAdapter = false;
    if (session.backendAdapter instanceof ClaudeAdapter) {
      adapter = session.backendAdapter;
    } else {
      isNewAdapter = true;
      adapter = new ClaudeAdapter(sessionId, {
        recorder: this.recorder,
        onActivityUpdate: () => { session.lastCliActivityTs = Date.now(); },
      });
      this.attachBackendAdapter(sessionId, adapter);
    }

    // Advance the state machine (attachBackendAdapter skips this for Claude
    // adapters, expecting the transport-open handler to do it — same as the WS
    // path in handleCLIOpen).
    if (session.stateMachine.phase === "terminated") {
      session.stateMachine.transition("starting", "cli_reattached");
    }
    session.stateMachine.transition("initializing", "cli_ws_open");

    if (this.cancelDisconnectTimer(sessionId)) {
      log.info("ws-bridge", "CLI reconnected via stdio (debounce cancelled)", { sessionId });
    } else {
      log.info("ws-bridge", "CLI connected via stdio", { sessionId });
    }

    // Attach the child process to the adapter (flushes pending NDJSON).
    adapter.attachStdio(proc);

    if (!isNewAdapter) {
      this.notifyCliConnection(session, true, "cli_stdio_reconnected");
    }
    this.startIdleKillWatchdog(sessionId);

    // Flush any browser messages queued while waiting for the CLI to be ready.
    // As in handleCLIOpen, the CLI emits system.init only AFTER receiving the
    // first user message, so we flush on attach rather than gating on init.
    //
    // KNOWN ISSUE (not fixed on this branch): in stdio mode there is a
    // stdin-readiness race — the queued message can be written before the
    // child's stdin reader is fully wired, so the very first user message after
    // a fresh spawn / --resume relaunch is occasionally dropped (the "had to
    // send 'yo' to deliver the previous message" symptom). This needs live
    // debugging of adapter.attachStdio's write timing, NOT init gating (gating
    // on init deadlocks — see handleCLIOpen). Revisit separately.
    if (session.pendingMessages.length > 0) {
      console.log(`[ws-bridge] Flushing ${session.pendingMessages.length} queued message(s) on CLI stdio ready for session ${sessionId}`);
      const queued = session.pendingMessages.splice(0);
      for (const raw of queued) {
        try {
          const queued_msg = JSON.parse(raw) as BrowserOutgoingMessage;
          if (adapter.send(queued_msg)) this.noteFlushedUserTurn(session, queued_msg);
        } catch {
          console.warn(`[ws-bridge] Failed to parse queued message: ${raw.substring(0, 100)}`);
        }
      }
    }
  }

  handleCLIMessage(ws: ServerWebSocket<SocketData>, raw: string | Buffer) {
    const data = typeof raw === "string" ? raw : raw.toString("utf-8");
    const sessionId = (ws.data as CLISocketData).sessionId;
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Delegate raw NDJSON parsing, dedup, and routing to the ClaudeAdapter
    // (recording is done inside the adapter's handleRawMessage)
    if (!(session.backendAdapter instanceof ClaudeAdapter)) {
      console.warn(`[ws-bridge] handleCLIMessage: no ClaudeAdapter for session ${sessionId}, dropping message`);
      return;
    }
    session.backendAdapter.handleRawMessage(data);
  }

  handleCLIClose(ws: ServerWebSocket<SocketData>) {
    metricsCollector.recordWsConnection("cli", "close");
    const sessionId = (ws.data as CLISocketData).sessionId;
    this.recorder?.recordEvent(sessionId, "ws_close", "cli");
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Detach the WebSocket from the ClaudeAdapter (guards against stale sockets)
    if (session.backendAdapter instanceof ClaudeAdapter) {
      session.backendAdapter.detachWebSocket(ws);
    }

    this.scheduleCliDisconnectConfirm(session, sessionId, "cli_ws_closed");
  }

  /**
   * The exit of a CLI the idle-kill stopped: the session goes straight to
   * "terminated" (empty dot, Reconnect button). Going through "reconnecting"
   * like a lost connection made the browser show a spinner that stayed for
   * good when it missed the later "terminated" (a tab in the background).
   * Returns whether it handled the exit.
   */
  private endIdleKilled(session: Session): boolean {
    if (!session.idleKilled) return false;
    session.idleKilled = false;
    this.cancelDisconnectTimer(session.id);
    session.stateMachine.transition("terminated", "idle_kill");
    this.persistSession(session);
    return true;
  }

  /**
   * Debounced "disconnect confirmed" path shared by both Claude transports:
   * the CLI WebSocket close (ws mode, via handleCLIClose) and the stdio reader
   * EOF (stdio mode, where no WS close ever fires, via the adapter onDisconnect).
   *
   * Transitions to "reconnecting", then after a grace period — if the backend
   * has not reconnected — marks the session terminated and broadcasts
   * cli_disconnected so the browser shows the Reconnect button.
   *
   * Debounce is 15s: in ws mode the CLI cycles its WebSocket every ~30s (close
   * code 1000) with exponential reconnect backoff (1s → 2s → 4s → 8s …), so the
   * window must cover the worst case. In stdio mode it also absorbs the brief
   * gap during an intentional model/effort-change relaunch — handleCLIStdioReady
   * cancels this timer when the new process attaches.
   */
  private scheduleCliDisconnectConfirm(
    session: Session,
    sessionId: string,
    trigger: string,
    delayMs: number = WsBridge.DISCONNECT_DEBOUNCE_MS,
  ): void {
    // Capture this BEFORE the phase moves: at confirm time the session is
    // "terminated", which reads as at-rest and would lose the distinction.
    // Turn-scoped on purpose — see isTurnInFlight: background work must NOT
    // trigger this relaunch, because relaunching is what would kill it.
    if (this.endIdleKilled(session)) return;
    const wasWorking = isTurnInFlight(session);
    const orphanedBackgroundWork = liveBackgroundWork(session).length;
    session.stateMachine.transition("reconnecting", trigger);

    const existing = this.disconnectTimers.get(sessionId);
    if (existing) clearTimeout(existing);
    this.disconnectTimers.set(sessionId, setTimeout(() => {
      this.disconnectTimers.delete(sessionId);
      // Check if the CLI reconnected during the grace period
      if (session.backendAdapter?.isConnected()) return;
      log.warn("ws-bridge", "CLI disconnect confirmed", { sessionId });
      session.stateMachine.transition("terminated", "disconnect_confirmed");
      // notifyCliConnection broadcasts cli_disconnected (deduped) and cancels
      // any pending permissions.
      this.notifyCliConnection(session, false, trigger);
      // Stop the idle-kill watchdog — the CLI is dead, nothing to reclaim.
      this.stopIdleKillWatchdog(sessionId);

      // An idle session stays down on purpose: relaunching every one of them
      // after a server restart is what used to fill RAM with 20+ dead CLIs.
      // A session that was MID-TURN is different — the user is losing an answer
      // in progress, and leaving it down means they must click Reconnect and
      // then re-send the message to get it back. Bring that one back itself.
      if (wasWorking) {
        log.info("ws-bridge", "Disconnected mid-turn — relaunching", { sessionId, trigger });
        companionBus.emit("session:relaunch-needed", { sessionId });
      } else if (orphanedBackgroundWork > 0) {
        // Left alone on purpose: the CLI may still be running this work even
        // though we can no longer read it. A relaunch would SIGTERM it.
        log.warn("ws-bridge", "Lost contact with a CLI that has background work — not relaunching", {
          sessionId, trigger, backgroundTasks: orphanedBackgroundWork,
        });
      }
    }, delayMs));
  }

  // ── Browser WebSocket handlers ──────────────────────────────────────────

  handleBrowserOpen(ws: ServerWebSocket<SocketData>, sessionId: string) {
    metricsCollector.recordWsConnection("browser", "open");
    this.recorder?.recordEvent(sessionId, "ws_open", "browser");
    const session = this.getOrCreateSession(sessionId);
    const browserData = ws.data as BrowserSocketData;
    browserData.subscribed = false;
    browserData.lastAckSeq = 0;
    session.browserSockets.add(ws);
    log.info("ws-bridge", "Browser connected", { sessionId, browsers: session.browserSockets.size });

    // Refresh git state on browser connect so branch changes made mid-session are reflected.
    this.refreshGitInfo(session, { notifyPoller: true });

    // Send current session state as snapshot
    const snapshot: BrowserIncomingMessage = {
      type: "session_init",
      session: session.state,
    };
    this.sendToBrowser(ws, snapshot);

    // Replay message history so the browser can reconstruct the conversation
    if (session.messageHistory.length > 0) {
      this.sendToBrowser(ws, { type: "message_history", ...historyTail(session.messageHistory) });
    }

    // Send any pending permission requests
    for (const perm of session.pendingPermissions.values()) {
      this.sendToBrowser(ws, { type: "permission_request", request: perm });
    }
    for (const question of pendingElicitationMessages(session)) this.sendToBrowser(ws, question);

    // Send a per-socket disconnect snapshot when the session is dead. The state
    // machine is the source of truth here, NOT `!!session.backendAdapter` — a
    // dead-but-still-attached adapter (terminated session that hasn't been torn
    // down) would otherwise look alive and the browser would never show the
    // Reconnect button.
    //
    // Use sendToBrowser (not broadcast) so we only correct the newly-connected
    // socket; other browsers already have the correct state and broadcasting
    // would corrupt notifyCliConnection's dedupe bookkeeping.
    //
    // Do NOT auto-relaunch here — the frontend opens a browser WS to every
    // session on page load, which would relaunch ALL sessions. Relaunch happens
    // explicitly (Reconnect button) or on send (routeBrowserMessage).
    if (session.stateMachine.phase === "terminated") {
      this.sendToBrowser(ws, { type: "cli_disconnected" });
    }
  }

  handleBrowserMessage(ws: ServerWebSocket<SocketData>, raw: string | Buffer) {
    const data = typeof raw === "string" ? raw : raw.toString("utf-8");
    const sessionId = (ws.data as BrowserSocketData).sessionId;
    const session = this.sessions.get(sessionId);
    if (!session) return;

    // Record raw incoming browser message
    this.recorder?.record(sessionId, "in", data, "browser", session.backendType, session.state.cwd);

    // Pipeline: parse → route (dedup happens inside routeBrowserMessage)
    const msg = parseBrowserMessage(data);
    if (!msg) return;

    this.routeBrowserMessage(session, msg, ws);
  }

  /** Send a user message into a session programmatically (no browser required).
   *  Used by the agent executor, the Linear bridge and POST /sessions/:id/message. */
  injectUserMessage(
    sessionId: string,
    content: string,
    media?: import("./session-delivery.js").MessageMedia,
    opts: { clientMsgId?: string } = {},
  ): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      console.error(`[ws-bridge] Cannot inject message: session ${sessionId} not found`);
      return;
    }
    this.routeBrowserMessage(session, {
      type: "user_message",
      content,
      ...(media ? { images: [media] } : {}),
      ...(opts.clientMsgId ? { client_msg_id: opts.clientMsgId } : {}),
    });
  }

  /** Stop the running turn, like the browser's Stop button (no browser required). */
  injectInterrupt(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    // A disconnected CLI would get the interrupt queued, and a relaunch would
    // deliver it into whatever turn runs next.
    if (!session || !this.isCliConnected(sessionId)) return false;
    this.routeBrowserMessage(session, { type: "interrupt" });
    return true;
  }

  /** Configure MCP servers on a session programmatically (no browser required).
   *  Used by the agent executor to set up MCP servers after CLI connects. */
  injectMcpSetServers(sessionId: string, servers: Record<string, McpServerConfig>): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      console.error(`[ws-bridge] Cannot inject MCP servers: session ${sessionId} not found`);
      return;
    }
    this.routeBrowserMessage(session, { type: "mcp_set_servers", servers });
  }

  /** Send an initialize control request with context appended to the system prompt.
   *  Must be called before the first user message. Claude-specific: uses ClaudeAdapter
   *  to send a raw control_request. If CLI isn't connected yet, the adapter queues it. */
  injectSystemPrompt(sessionId: string, appendSystemPrompt: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) {
      console.error(`[ws-bridge] Cannot inject system prompt: session ${sessionId} not found`);
      return;
    }
    if (session.backendAdapter instanceof ClaudeAdapter) {
      const { randomUUID } = require("node:crypto") as typeof import("node:crypto");
      const ndjson = JSON.stringify({
        type: "control_request",
        request_id: randomUUID(),
        request: { subtype: "initialize", appendSystemPrompt },
      });
      session.backendAdapter.sendRawNDJSON(ndjson);
    }
  }

  handleBrowserClose(ws: ServerWebSocket<SocketData>) {
    metricsCollector.recordWsConnection("browser", "close");
    const sessionId = (ws.data as BrowserSocketData).sessionId;
    this.recorder?.recordEvent(sessionId, "ws_close", "browser");
    const session = this.sessions.get(sessionId);
    if (!session) return;

    session.browserSockets.delete(ws);
    log.info("ws-bridge", "Browser disconnected", { sessionId, browsers: session.browserSockets.size });

    // NOTE: the idle-kill watchdog is now activity-based and browser-INDEPENDENT
    // (started when the CLI connects, see startIdleKillWatchdog). Browser
    // connect/disconnect no longer starts or stops it — a focused-but-idle
    // session is still killed to free RAM, per the owner's policy.
  }

  // ── Idle kill watchdog ─────────────────────────────────────────────────

  private static readonly IDLE_KILL_THRESHOLD_MS = Number(
    process.env.COMPANION_IDLE_KILL_MINUTES
      ? Number(process.env.COMPANION_IDLE_KILL_MINUTES) * 60_000
      : 24 * 60 * 60_000, // 24 hours default
  );
  private static readonly IDLE_CHECK_INTERVAL_MS = 60_000; // check every 60s
  /**
   * How long a session kept alive ONLY by background tasks may stay silent
   * before it is reclaimed anyway. Generous on purpose: a long terraform apply or
   * Docker build must finish; this only catches tasks that never end.
   */
  private static get BG_WORK_MAX_IDLE_MS(): number {
    const h = Number(process.env.COMPANION_BG_WORK_MAX_IDLE_HOURS);
    return (Number.isFinite(h) && h > 0 ? h : 6) * 3_600_000;
  }
  /**
   * How recently a client must have had the session focused for it to be spared.
   *
   * Reverses the earlier browser-independent policy: a focused-but-idle session
   * used to be killed anyway to free RAM. Clients refresh this while the session
   * stays on screen, so the window is "still looking at it", not "opened it once".
   */
  private static readonly FOCUS_GRACE_MS = Number(
    process.env.COMPANION_FOCUS_GRACE_MINUTES
      ? Number(process.env.COMPANION_FOCUS_GRACE_MINUTES) * 60_000
      : 10 * 60_000,
  );

  /**
   * Start the activity-based idle-kill watchdog. Called when the CLI connects
   * (handleCLIOpen / handleCLIStdioReady / attachBackendAdapter). Idempotent —
   * a second call while a timer already runs is a no-op, so the running timer's
   * activity measurement is preserved.
   *
   * Browser-INDEPENDENT by design: the goal is to free RAM when a session sees
   * no activity (user-side OR Claude-side) for the threshold, even with a
   * browser focused. There is no auto-reconnect — the session resumes only on a
   * Reconnect click or on send (relaunch-on-send).
   */
  private startIdleKillWatchdog(sessionId: string) {
    if (this.idleKillTimers.has(sessionId)) return; // already running — keep it
    console.log(`[ws-bridge] Starting idle kill watchdog for ${sessionId} (threshold: ${WsBridge.IDLE_KILL_THRESHOLD_MS / 60_000}min)`);
    const timer = setInterval(() => {
      this.checkIdleKill(sessionId);
    }, WsBridge.IDLE_CHECK_INTERVAL_MS);
    this.idleKillTimers.set(sessionId, timer);
  }

  private stopIdleKillWatchdog(sessionId: string) {
    const timer = this.idleKillTimers.get(sessionId);
    if (timer) {
      clearInterval(timer);
      this.idleKillTimers.delete(sessionId);
      console.log(`[ws-bridge] Cancelled idle kill watchdog for ${sessionId}`);
    }
  }

  private checkIdleKill(sessionId: string) {
    const session = this.sessions.get(sessionId);
    if (!session) {
      this.stopIdleKillWatchdog(sessionId);
      return;
    }

    // Idle is measured from the most recent activity on EITHER side: a user
    // interaction (lastUserActivityTs) or a CLI message (lastCliActivityTs).
    const idleMs = Date.now() - Math.max(session.lastCliActivityTs, session.lastUserActivityTs);
    if (idleMs < WsBridge.IDLE_KILL_THRESHOLD_MS) {
      return; // still active or not idle long enough
    }

    const phase = session.stateMachine.phase;
    if (phase === "terminated") {
      this.stopIdleKillWatchdog(sessionId);
      return;
    }

    // A session someone is actually looking at is not cleanup material, even if
    // nothing has happened in it for a while.
    const focusAgeMs = Date.now() - session.lastFocusTs;
    if (session.lastFocusTs > 0 && focusAgeMs < WsBridge.FOCUS_GRACE_MS) {
      return;
    }

    // Archived sessions are out of scope for cleanup entirely.
    if (this.isArchived(sessionId)) {
      this.stopIdleKillWatchdog(sessionId);
      return;
    }

    // Is it actually working? Ask directly rather than inferring it from the
    // phase: a Bash command, an MCP call or a delegated sub-agent can run for
    // tens of minutes while the phase sits at "ready", and a rejected
    // transition can strand it there too. See session-work.ts.
    if (isSessionWorking(session)) {
      // Background work alone may not hold a CLI forever: a dev server or a
      // Monitor left running would otherwise pin the session indefinitely and
      // defeat the RAM policy. Real background work keeps the CLI talking (task
      // progress, notifications, wake-ups), so only a long total silence ends it.
      const onlyBackground = !isTurnInFlight(session)
        && session.cliState !== "running" && session.cliState !== "requires_action";
      if (!onlyBackground || idleMs < WsBridge.BG_WORK_MAX_IDLE_MS) {
        return; // work in flight (or a permission pending) — defer the kill
      }
      log.warn("ws-bridge", "Background work silent past the cap — reclaiming", {
        sessionId,
        idleHours: Math.round(idleMs / 3_600_000),
        tasks: liveBackgroundWork(session).map((t) => `${t.type}: ${t.description}`).join(" | "),
      });
    }

    // Truly idle and at rest — kill to reclaim RAM. No auto-reconnect.
    console.log(`[ws-bridge] Idle kill triggered for ${sessionId} (idle ${Math.round(idleMs / 60_000)}min, phase=ready)`);
    this.stopIdleKillWatchdog(sessionId);
    session.idleKilled = true;
    companionBus.emit("session:idle-kill", { sessionId });
    this.notifyCliConnection(session, false, "idle_kill");
  }

  /**
   * Put the Codex model's effort levels on the session state, and settle an
   * effort the model can actually take.
   *
   * Levels differ per model (Astra reaches `ultra`, Luna stops at `max`), so a
   * session carrying an effort its new model lacks — after a model switch —
   * falls back to that model's own default instead of being relaunched with a
   * level Codex would reject.
   */
  private applyCodexEffort(session: Session): void {
    const model = session.state.model;
    const levels = getCodexEffortLevels(model);
    if (levels.length === 0) {
      delete session.state.supportedEfforts;
      return;
    }
    session.state.supportedEfforts = levels;
    const current = session.state.effort;
    if (!current || !levels.includes(current as (typeof levels)[number])) {
      session.state.effort = getCodexDefaultEffort(model) ?? undefined;
    }
  }

  /** Append to messageHistory with cap. Delegates to ws-bridge-persist. */
  private appendHistory(session: Session, msg: BrowserIncomingMessage) {
    appendHistoryFn(session, msg);
  }

  // ── Browser message routing ─────────────────────────────────────────────

  private routeBrowserMessage(
    session: Session,
    msg: BrowserOutgoingMessage,
    ws?: ServerWebSocket<SocketData>,
  ) {
    // Bridge-level message types — never forwarded to backend
    // Older history, pulled on demand by the "load more" control. Sent as a
    // prepend so the client merges it above what is on screen instead of
    // replacing the live conversation.
    if (msg.type === "history_load_more") {
      const page = historyPage(session.messageHistory, msg.before_index);
      if (page.messages.length > 0 && ws) {
        this.sendToBrowser(ws, { type: "message_history", ...page, prepend: true });
      }
      return;
    }

    // Focus is reported explicitly by the client: an open socket says nothing,
    // because the frontend opens one to EVERY session on load.
    if (msg.type === "session_focus") {
      session.lastFocusTs = Date.now();
      return;
    }

    if (msg.type === "session_subscribe") {
      handleSessionSubscribe(
        session,
        ws,
        msg.last_seq,
        this.sendToBrowser.bind(this),
        isHistoryBackedEvent,
      );
      return;
    }

    if (msg.type === "session_ack") {
      handleSessionAck(session, ws, msg.last_seq, this.persistSession.bind(this));
      return;
    }

    // Dedup idempotent messages
    if (deduplicateBrowserMessage(
      msg,
      IDEMPOTENT_BROWSER_MESSAGE_TYPES,
      session,
      WsBridge.PROCESSED_CLIENT_MSG_ID_LIMIT,
      this.persistSession.bind(this),
    )) {
      return;
    }

    // -- set_model: neither CLI switches model in place. Claude's set_model
    // control_request silently no-ops; the Codex adapter rejects it outright
    // ("Runtime model switching not supported"). A comment here used to claim
    // the Codex path worked, and the picker hid itself for Codex to match — so
    // Codex sessions could never change model. Both go through the
    // orchestrator, which relaunches on the resumed conversation.
    // A local session never changes model here: a Claude model would move the
    // conversation off the provider (see SdkSessionInfo.local).
    if (msg.type === "set_model" && this.isLocal(session.id)) {
      this.broadcastToBrowsers(session, {
        type: "error",
        message: "A session on a local provider keeps its model: start a new session to use another one",
      });
      return;
    }

    if (msg.type === "set_model" && (session.backendType === "claude" || session.backendType === "codex")) {
      session.state.model = msg.model;
      this.persistSession(session);
      this.broadcastToBrowsers(session, {
        type: "session_update",
        session: { model: msg.model },
      });
      companionBus.emit("session:model-change", {
        sessionId: session.id,
        model: msg.model,
      });
      return;
    }

    // -- set_effort (Codex): Codex takes effort only at launch
    // (`-c model_reasoning_effort`), so persist + relaunch on thread/resume.
    // Claude is NOT handled here: its CLI changes effort at runtime through
    // apply_flag_settings, so the message falls through to the adapter and the
    // session is never relaunched (see ClaudeAdapter.handleOutgoingSetEffort).
    if (msg.type === "set_effort" && session.backendType === "codex") {
      session.state.effort = msg.effort;
      this.persistSession(session);
      this.broadcastToBrowsers(session, {
        type: "session_update",
        session: { effort: msg.effort },
      });
      companionBus.emit("session:effort-change", {
        sessionId: session.id,
        effort: msg.effort,
      });
      return;
    }

    // -- set_ai_validation: bridge-level, not forwarded to backend --------
    if (msg.type === "set_ai_validation") {
      handleSetAiValidation(session, msg);
      this.persistSession(session);
      this.broadcastToBrowsers(session, {
        type: "session_update",
        session: {
          aiValidationEnabled: session.state.aiValidationEnabled,
          aiValidationAutoApprove: session.state.aiValidationAutoApprove,
          aiValidationAutoDeny: session.state.aiValidationAutoDeny,
        },
      });
      return;
    }

    // -- user_message: store in history before delegating to adapter ------
    // The user's answer to an MCP elicitation the session showed: never queued.
    if (msg.type === "elicitation_response") {
      handleElicitationAnswer(session, session.backendAdapter, msg, this.elicitationDeps());
      return;
    }

    // A side question needs a live CLI: unlike a message it is not queued
    // (nor does it relaunch the session), it is answered now or not at all.
    if (msg.type === "side_question" && !session.backendAdapter?.isConnected()) {
      this.broadcastToBrowsers(session, {
        type: "side_question_result",
        request_id: msg.request_id,
        error: "The session is not running: send a message to start it, then ask again",
      });
      return;
    }

    if (msg.type === "user_message") {
      session.lastUserActivityTs = Date.now();
      metricsCollector.recordTurnStarted(session.id);
      const ts = Date.now();
      // Attachments are kept as files: the history (and every reload of the
      // chat) shows them by path instead of carrying their base64.
      // Saved one by one so each attachment keeps its path: the backend then
      // hands the model that file instead of writing a second copy.
      const stored = (msg.images ?? []).map((img) => storeMessageAttachments(session.id, [img])[0] ?? null);
      if (msg.images?.length) msg = { ...msg, images: msg.images.map((img, i) => (stored[i] ? { ...img, path: stored[i]!.path } : img)) };
      const attachments = stored.filter((a): a is NonNullable<typeof a> => !!a);
      const userMessage: BrowserIncomingMessage = {
        type: "user_message",
        content: msg.content,
        timestamp: ts,
        id: msg.client_msg_id || `user-${ts}-${this.userMsgCounter++}`,
        ...(attachments.length ? { attachments } : {}),
      };
      this.appendHistory(session, userMessage);
      const transitioned = session.stateMachine.transition("streaming", "user_message");
      if (!transitioned) {
        // Session not ready yet (e.g. still initializing). Log a warning so
        // protocol drift is visible, but still forward the message — the
        // backend adapter has its own internal queue for pre-init messages.
        log.warn("ws-bridge", "Session not ready for user message, forwarding to adapter queue", {
          sessionId: session.id,
          phase: session.stateMachine.phase,
        });
      }
      this.persistSession(session);
      this.broadcastToBrowsers(session, userMessage);
    }

    // -- permission_response: populate updatedInput fallback from pending, then remove -------
    if (msg.type === "permission_response") {
      session.lastUserActivityTs = Date.now();
      metricsCollector.recordPermissionResolved(msg.request_id, msg.behavior as "allow" | "deny", false);
      const pending = session.pendingPermissions.get(msg.request_id);
      // When the browser sends allow without updated_input, use the original tool input
      // as a fallback. This matches the pre-adapter behavior.
      if (msg.behavior === "allow" && !msg.updated_input && pending?.input) {
        msg = { ...msg, updated_input: pending.input };
      }
      session.pendingPermissions.delete(msg.request_id);
      session.stateMachine.transition("streaming", "permission_resolved");
      this.persistSession(session);
    }

    // Delegate to the backend adapter if connected; otherwise queue for later flush.
    // For Claude: adapter may exist but WS is disconnected (CLI cycling). Queue at
    // bridge level so handleCLIOpen flushes via adapter.send() after reconnect.
    if (session.backendAdapter?.isConnected()) {
      if (session.pendingMessages.length > 0) {
        this.flushQueuedBrowserMessages(session, session.backendAdapter, "backend_connected_send");
        // Preserve FIFO ordering: if flush was interrupted and left pending
        // messages, queue this incoming message behind them instead of sending
        // it immediately (which could overtake older queued work).
        if (session.pendingMessages.length > 0) {
          this.enqueuePendingMessage(session, JSON.stringify(msg));
          this.persistSession(session);
          return;
        }
      }
      const sent = session.backendAdapter.send(msg);
      // Codex can be "adapter-connected" while its underlying transport is in a
      // transient disconnected state. If send rejects retryable messages, keep
      // them queued so they can be flushed after reconnect/relaunch.
      if (!sent && RETRYABLE_BACKEND_MESSAGE_TYPES.has(msg.type)) {
        log.warn("ws-bridge", "Backend send failed, re-queuing", {
          sessionId: session.id,
          messageType: msg.type,
        });
        this.enqueuePendingMessage(session, JSON.stringify(msg));
      }
      this.persistSession(session);
    } else {
      // Adapter not yet attached or transport disconnected — queue for when it reconnects
      log.info("ws-bridge", "Backend not connected, queuing message", {
        sessionId: session.id,
        messageType: msg.type,
      });
      this.enqueuePendingMessage(session, JSON.stringify(msg));
      this.persistSession(session);

      // Relaunch-on-send: if the CLI is actually dead (terminated, or attached
      // but disconnected), proactively relaunch with --resume so the queued
      // message is delivered after init. handleAutoRelaunch is guarded against
      // storms (grace + liveness + anti-storm budget) and against archived
      // sessions, so this is safe to emit on every send to a dead session.
      const phase = session.stateMachine.phase;
      const cliDead = phase === "terminated" || !session.backendAdapter?.isConnected();
      if (cliDead && phase !== "starting") {
        // Reflect the in-flight relaunch in the UI: transition to "reconnecting"
        // (the phase broadcast drives the "Reconnecting…" hint). The queued
        // message still flushes post-init via the session_init/meta hooks.
        if (phase === "terminated") {
          session.stateMachine.mustTransition("starting", "relaunch_on_send");
          session.stateMachine.transition("reconnecting", "relaunch_on_send");
        }
        companionBus.emit("session:relaunch-needed", { sessionId: session.id });
      }
    }
  }

  // ── Transport helpers (delegate to ws-bridge-publish) ────────────────────

  /** Push a session name update to all connected browsers for a session. */
  broadcastNameUpdate(sessionId: string, name: string): void {
    const session = this.sessions.get(sessionId);
    if (!session) return;
    this.broadcastToBrowsers(session, { type: "session_name_update", name });
  }

  private broadcastToBrowsers(session: Session, msg: BrowserIncomingMessage) {
    broadcastToBrowsersFn(session, msg, {
      eventBufferLimit: EVENT_BUFFER_LIMIT,
      recorder: this.recorder,
      persistFn: this.persistSession.bind(this),
    });
  }

  private sendToBrowser(ws: ServerWebSocket<SocketData>, msg: BrowserIncomingMessage) {
    sendToBrowserFn(ws, msg);
  }

  /**
   * Flush queued browser-originated messages to an attached backend adapter.
   * Keeps ordering and re-queues retryable messages if dispatch fails.
   */
  /** Enqueue a browser→backend message, dropping the oldest if the queue is full. */
  private enqueuePendingMessage(session: Session, raw: string): void {
    if (session.pendingMessages.length >= WsBridge.PENDING_MESSAGES_LIMIT) {
      const dropped = session.pendingMessages.shift();
      log.warn("ws-bridge", "Pending message queue full, dropping oldest message", {
        sessionId: session.id,
        queueSize: session.pendingMessages.length,
        droppedPreview: dropped?.substring(0, 80),
      });
      this.broadcastToBrowsers(session, {
        type: "error",
        message: "Message queue full: the oldest queued message was discarded.",
      });
    }
    session.pendingMessages.push(raw);
  }

  /**
   * A queued user_message delivered by a post-(re)launch flush bypasses
   * routeBrowserMessage, so it never bumped lastUserActivityTs nor moved the
   * phase to streaming — leaving the whole turn in `ready`, where the idle-kill
   * watchdog could SIGTERM it mid-work. Mirror that bookkeeping here.
   */
  private noteFlushedUserTurn(session: Session, msg: BrowserOutgoingMessage): void {
    if (msg.type !== "user_message") return;
    session.lastUserActivityTs = Date.now();
    const ph = session.stateMachine.phase;
    if (ph === "ready" || ph === "initializing" || ph === "starting" || ph === "reconnecting") {
      session.stateMachine.transition("streaming", "user_message_flushed");
    }
  }

  /** CLI is visibly producing output: a turn is in flight, whatever started it. */
  private markStreamingOnCliOutput(session: Session, trigger: string): void {
    const ph = session.stateMachine.phase;
    if (ph === "ready" || ph === "initializing") {
      session.stateMachine.transition("streaming", trigger);
    }
  }

  private flushQueuedBrowserMessages(session: Session, adapter: IBackendAdapter, reason: string): void {
    if (session.pendingMessages.length === 0) return;

    log.info("ws-bridge", "Flushing queued messages", {
      sessionId: session.id,
      backendType: session.backendType,
      reason,
      count: session.pendingMessages.length,
    });

    const queued = session.pendingMessages.splice(0);
    for (let i = 0; i < queued.length; i++) {
      const raw = queued[i];
      let queuedMsg: BrowserOutgoingMessage;
      try {
        queuedMsg = JSON.parse(raw) as BrowserOutgoingMessage;
      } catch {
        log.warn("ws-bridge", "Failed to parse queued message during flush", {
          sessionId: session.id,
          backendType: session.backendType,
          rawPreview: raw.substring(0, 100),
        });
        continue;
      }

      const sent = adapter.send(queuedMsg);
      if (sent) this.noteFlushedUserTurn(session, queuedMsg);
      if (!sent && RETRYABLE_BACKEND_MESSAGE_TYPES.has(queuedMsg.type)) {
        const remaining = queued.slice(i);
        session.pendingMessages = remaining.concat(session.pendingMessages);
        log.warn("ws-bridge", "Queued message flush interrupted, re-queued remaining messages", {
          sessionId: session.id,
          backendType: session.backendType,
          reason,
          failedMessageType: queuedMsg.type,
          remaining: remaining.length,
        });
        break;
      }

      if (!sent) {
        log.warn("ws-bridge", "Dropping non-retryable queued message after flush failure", {
          sessionId: session.id,
          backendType: session.backendType,
          reason,
          failedMessageType: queuedMsg.type,
        });
      }
    }
  }
}
