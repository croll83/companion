import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { companionBus } from "../event-bus.js";
import type { SdkSessionInfo } from "../cli-launcher.js";
import type { DomainInfo } from "../domain-store.js";
import type { CreateSessionRequest, CreateSessionResult } from "../session-orchestrator.js";
import { RouterService, type RouterDeps } from "./router-service.js";

/**
 * RouterService is the router MCP's core: everything the transport exposes
 * (list, read, send-and-wait, create, interrupt, route) lives here. These tests
 * drive it against an in-memory fake of the launcher and the ws-bridge, shaped
 * like the real ones (Session from ws-bridge-types.ts), and end turns the way
 * the bridge does: assistant entries appended to messageHistory, then a
 * "message:result" on companionBus. The clock is injected (deps.now), so
 * activity ordering, queue timeouts and ticket expiry never depend on when the
 * suite runs.
 */

const T0 = Date.UTC(2026, 11, 18, 12, 0, 0);
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

// ── Fake world ────────────────────────────────────────────────────────────────

interface FakeBridgeSession {
  id: string;
  messageHistory: any[];
  pendingPermissions: Map<string, any>;
  pendingElicitations: Map<string, any>;
  openToolCalls: Set<string>;
  backgroundTasks: Map<string, { type: string; description: string; ambient: boolean }>;
  /** Raw JSON of the browser messages queued for a CLI that is not connected (ws-bridge Session.pendingMessages). */
  pendingMessages: string[];
  cliState?: "idle" | "running" | "requires_action";
  stateMachine: { phase: string };
  state: { cwd: string };
}

function bridgeSession(id: string, cwd = ""): FakeBridgeSession {
  return {
    id,
    messageHistory: [],
    pendingPermissions: new Map(),
    pendingElicitations: new Map(),
    openToolCalls: new Set(),
    backgroundTasks: new Map(),
    pendingMessages: [],
    cliState: undefined,
    stateMachine: { phase: "ready" },
    state: { cwd },
  };
}

interface AddOpts extends Partial<SdkSessionInfo> {
  alive?: boolean;
  connected?: boolean;
  /** false = the bridge has never seen this session (no in-memory Session). */
  bridge?: boolean;
  bridgeCwd?: string;
}

function makeWorld() {
  let now = T0;
  const infos = new Map<string, SdkSessionInfo>();
  const bridges = new Map<string, FakeBridgeSession>();
  const alive = new Set<string>();
  const connected = new Set<string>();
  const names = new Map<string, string>();
  const domains: DomainInfo[] = [
    { slug: "global", name: "GLOBAL", createdAt: 0 } as DomainInfo,
    { slug: "companion", name: "Companion", createdAt: 0, description: "The web UI" } as DomainInfo,
    { slug: "brains", name: "Brains wiki", createdAt: 0 } as DomainInfo,
  ];
  /** Every injectUserMessage call, in order: what the sessions actually received. */
  const injected: Array<{ sessionId: string; content: string; clientMsgId?: string }> = [];
  let interruptAnswer = true;

  const add = (sessionId: string, opts: AddOpts = {}) => {
    const { alive: isAlive = true, connected: isConnected = true, bridge = true, bridgeCwd, ...info } = opts;
    infos.set(sessionId, { sessionId, state: "connected", cwd: `/work/${sessionId.slice(0, 4)}`, createdAt: T0 - DAY, ...info });
    if (isAlive) alive.add(sessionId);
    if (isConnected) connected.add(sessionId);
    if (bridge) bridges.set(sessionId, bridgeSession(sessionId, bridgeCwd ?? ""));
    return bridges.get(sessionId);
  };

  const wsBridge = {
    getSession: (id: string) => bridges.get(id),
    getOrCreateSession: vi.fn((id: string) => {
      if (!bridges.has(id)) bridges.set(id, bridgeSession(id));
      return bridges.get(id);
    }),
    injectUserMessage: vi.fn((id: string, content: string, _media?: unknown, opts?: { clientMsgId?: string }) => {
      injected.push({ sessionId: id, content, clientMsgId: opts?.clientMsgId });
      // Mimic the bridge: the message enters the history under its client id
      // right away, and is also queued in pendingMessages while no CLI is
      // connected (routeBrowserMessage stores, then enqueues; the queue is
      // flushed when the relaunched CLI connects).
      const live = bridges.get(id);
      live?.messageHistory.push({ type: "user_message", id: opts?.clientMsgId, content, timestamp: now });
      if (live && !connected.has(id)) {
        live.pendingMessages.push(JSON.stringify({ type: "user_message", content, ...(opts?.clientMsgId ? { client_msg_id: opts.clientMsgId } : {}) }));
      }
    }),
    isCliConnected: (id: string) => connected.has(id),
    injectInterrupt: vi.fn((_id: string) => interruptAnswer),
    broadcastNameUpdate: vi.fn(),
  };

  const createSession = vi.fn(async (_body: CreateSessionRequest): Promise<CreateSessionResult> => {
    const sessionId = "new00000-0000-0000-0000-000000000001";
    add(sessionId, { domain: "companion" });
    return { ok: true, session: infos.get(sessionId)! };
  });

  const deps: RouterDeps = {
    launcher: {
      listSessions: () => [...infos.values()],
      getSession: (id: string) => infos.get(id),
      isAlive: (id: string) => alive.has(id),
    } as unknown as RouterDeps["launcher"],
    wsBridge: wsBridge as unknown as RouterDeps["wsBridge"],
    createSession,
    resetRelaunchBudget: vi.fn(),
    listDomains: () => domains,
    domainDir: (slug: string) => `/home/u/companion_domain_${slug}`,
    getName: (id: string) => names.get(id),
    setName: vi.fn((id: string, name: string) => void names.set(id, name)),
    caller: () => "Ava",
    now: () => now,
  };

  return {
    deps,
    infos,
    bridges,
    alive,
    connected,
    names,
    domains,
    injected,
    wsBridge,
    createSession,
    add,
    advance: (ms: number) => (now += ms),
    nowMs: () => now,
    /** The (re)launched CLI connects and the bridge flushes its queue to it. */
    connect: (sessionId: string) => {
      alive.add(sessionId);
      connected.add(sessionId);
      bridges.get(sessionId)!.pendingMessages.length = 0;
    },
    setInterruptAnswer: (v: boolean) => (interruptAnswer = v),
    /** An assistant message from the main agent (or a subagent, with parent). */
    say: (sessionId: string, text: string, parent: string | null = null) =>
      bridges.get(sessionId)!.messageHistory.push({
        type: "assistant",
        message: { id: `m${Math.random()}`, role: "assistant", content: [{ type: "text", text }] },
        parent_tool_use_id: parent,
        timestamp: now,
      }),
    /** The turn ends: what the bridge emits after storing the CLI's result. */
    result: (sessionId: string, data: Record<string, unknown> = {}) =>
      companionBus.emit("message:result", {
        sessionId,
        message: { type: "result", data: { subtype: "success", is_error: false, result: "", ...data } } as any,
      }),
  };
}

const A = "aaaaaaaa-1111-4111-8111-111111111111";
const B = "bbbbbbbb-2222-4222-8222-222222222222";
const C = "cccccccc-3333-4333-8333-333333333333";

let world: ReturnType<typeof makeWorld>;
let service: RouterService;

beforeEach(() => {
  world = makeWorld();
  service = new RouterService(world.deps);
  service.start();
});

afterEach(() => {
  // companionBus is a process-wide singleton: leaving the service subscribed
  // would let one test's results settle another test's tickets.
  service.stop();
  vi.useRealTimers();
});

const PREFIX = "[message from Ava, sent to this session through the Companion router]";

// ── start / stop ──────────────────────────────────────────────────────────────

describe("start / stop", () => {
  it("subscribes once and unsubscribes on stop, so a stopped service ignores results", async () => {
    // start() twice must not double-subscribe; after stop() a result must not
    // settle anything (the handlers are gone from the singleton bus).
    service.start();
    world.add(A);
    const sent = await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 });
    expect(sent.ok && sent.status).toBe("sent");
    service.stop();
    service.stop(); // idempotent
    world.say(A, "answer");
    world.result(A);
    const view = await service.getReply({ ticket: (sent as any).ticket });
    expect(view.ok && (view as any).status).toBe("sent");
  });
});

// ── Reading ───────────────────────────────────────────────────────────────────

describe("listDomains", () => {
  it("counts sessions and busy sessions per domain, skipping archived and agent runs", () => {
    // The caller uses these counts to pick a domain; archived sessions and
    // scheduled agent runs are not something a person would talk to.
    world.add(A, { domain: "companion" });
    world.add(B, { domain: "companion" })!.stateMachine.phase = "streaming";
    world.add(C); // no domain → global
    world.add("dddddddd-4444", { domain: "companion", archived: true });
    world.add("eeeeeeee-5555", { domain: "companion", agentId: "agent-1" });

    const res = service.listDomains();
    expect(res.ok).toBe(true);
    const byslug = Object.fromEntries((res as any).domains.map((d: any) => [d.slug, d]));
    expect(byslug.companion).toEqual({ slug: "companion", name: "Companion", description: "The web UI", sessions: 2, busy: 1 });
    expect(byslug.global).toEqual({ slug: "global", name: "GLOBAL", sessions: 1, busy: 0 });
    // No description key when the domain has none.
    expect("description" in byslug.brains).toBe(false);
    expect(byslug.brains.sessions).toBe(0);
  });
});

describe("listSessions", () => {
  beforeEach(() => {
    world.add(A, { domain: "companion", name: "Router e2e", backendType: "claude", cwd: "/work/router" });
    world.add(B, { domain: "brains", name: "Wiki gardener", backendType: "codex", alive: false });
    world.add(C, { domain: "companion", name: "Android app", local: { provider: "x" } as any, model: "qwen" });
    world.add("dddddddd-4444", { domain: "companion", archived: true, name: "Old" });
    world.add("eeeeeeee-5555", { domain: "companion", agentId: "ag", name: "Nightly agent" });
    // Activity comes from the newest timestamped history entry: C newest, then A, then B (createdAt).
    world.bridges.get(A)!.messageHistory.push({ type: "user_message", content: "x", timestamp: T0 - HOUR });
    world.bridges.get(C)!.messageHistory.push({ type: "user_message", content: "x", timestamp: T0 - MIN }, { type: "result", data: {} });
  });

  it("returns active non-agent sessions, newest activity first, with their views", () => {
    // Sorting by last activity puts the session the person just used first.
    const res = service.listSessions({});
    expect(res.ok).toBe(true);
    const r = res as any;
    expect(r.total).toBe(3);
    expect(r.sessions.map((s: any) => s.id)).toEqual([C, A, B]);
    const c = r.sessions[0];
    expect(c.backend).toBe("local");
    expect(c.model).toBe("qwen");
    expect(c.last_activity).toBe(new Date(T0 - MIN).toISOString());
    expect(r.sessions[2].status).toBe("stopped");
    expect(r.sessions[2].backend).toBe("codex");
  });

  it("includes agent runs only when asked, marked agent_run", () => {
    const r = service.listSessions({ include_agent_runs: true }) as any;
    expect(r.total).toBe(4);
    expect(r.sessions.find((s: any) => s.id === "eeeeeeee-5555").agent_run).toBe(true);
  });

  it("filters by domain (slug, name or unique partial), backend, status and query", () => {
    expect((service.listSessions({ domain: "companion" }) as any).sessions.map((s: any) => s.id).sort()).toEqual([A, C].sort());
    // Domain name, case-insensitive.
    expect((service.listSessions({ domain: "brains wiki" }) as any).sessions.map((s: any) => s.id)).toEqual([B]);
    // Unique partial match of slug/name.
    expect((service.listSessions({ domain: "wiki" }) as any).sessions.map((s: any) => s.id)).toEqual([B]);
    expect((service.listSessions({ backend: "codex" }) as any).sessions.map((s: any) => s.id)).toEqual([B]);
    expect((service.listSessions({ status: "stopped" }) as any).sessions.map((s: any) => s.id)).toEqual([B]);
    // query matches name, cwd, or id prefix.
    expect((service.listSessions({ query: "ROUTER" }) as any).sessions.map((s: any) => s.id)).toEqual([A]);
    expect((service.listSessions({ query: "/work/router" }) as any).sessions.map((s: any) => s.id)).toEqual([A]);
    expect((service.listSessions({ query: "cccccc" }) as any).sessions.map((s: any) => s.id)).toEqual([C]);
  });

  it("refuses an unknown or ambiguous domain and lists the known slugs", () => {
    // "o" is in several domain names: a partial match must be unique, else it is no match.
    for (const domain of ["nope", "o"]) {
      const res = service.listSessions({ domain }) as any;
      expect(res.ok).toBe(false);
      expect(res.error).toBe("not_found");
      expect(res.domains).toEqual(["global", "companion", "brains"]);
    }
  });

  it("clamps limit to 1..100 and defaults to 30, keeping total", () => {
    expect((service.listSessions({ limit: 0 }) as any).sessions).toHaveLength(1);
    expect((service.listSessions({ limit: 2 }) as any).sessions).toHaveLength(2);
    for (let i = 0; i < 40; i++) world.add(`ffff${String(i).padStart(4, "0")}-x`, { domain: "global" });
    const def = service.listSessions({}) as any;
    expect(def.sessions).toHaveLength(30);
    expect(def.total).toBe(43);
    expect((service.listSessions({ limit: 1000 }) as any).sessions).toHaveLength(43);
  });
});

describe("session lookup (short ids)", () => {
  it("accepts a unique prefix of at least 6 characters, and nothing else", () => {
    // The UI shows short ids; a person reads one aloud. A prefix naming two
    // sessions, or too short to be meaningful, must not pick one at random.
    world.add("abc12300-aaaa");
    world.add("abc12399-bbbb");
    world.add(A);
    expect((service.getSession("aaaaaa") as any).session.id).toBe(A);
    expect((service.getSession(`  ${A}  `) as any).session.id).toBe(A);
    expect((service.getSession("abc123") as any).error).toBe("not_found");
    expect((service.getSession("aaaaa") as any).error).toBe("not_found");
    expect((service.getSession("") as any).error).toBe("invalid_argument");
    expect((service.getSession(undefined as any) as any).error).toBe("invalid_argument");
  });

  it("refuses archived sessions", () => {
    world.add(A, { archived: true });
    expect((service.getSession(A) as any).error).toBe("archived");
  });
});

describe("getSession", () => {
  it("names the tool approval the session waits for", () => {
    // A voice assistant must be able to say why a session is stuck.
    const s = world.add(A)!;
    s.pendingPermissions.set("p1", { tool_name: "Bash", display_name: "Run shell", description: "rm -rf build" });
    const res = service.getSession(A) as any;
    expect(res.session.status).toBe("needs_input");
    expect(res.session.needs_input).toBe("approval for Run shell: rm -rf build");
  });

  it("falls back to the tool name when there is no display name or description", () => {
    const s = world.add(A)!;
    s.pendingPermissions.set("p1", { tool_name: "Bash" });
    expect((service.getSession(A) as any).session.needs_input).toBe("approval for Bash");
  });

  it("gives the text and the options of a multiple-choice question", () => {
    // Claude's AskUserQuestion has no description: without this a voice caller only hears that the session waits.
    const s = world.add(A)!;
    s.pendingPermissions.set("p1", {
      tool_name: "AskUserQuestion",
      input: { questions: [{ question: "Which port?", options: [{ label: "80" }, { label: "8080" }] }, { question: "Deploy now?" }] },
    });
    expect((service.getSession(A) as any).session.needs_input).toBe(
      "approval for AskUserQuestion: Which port? (options: 80, 8080) / Deploy now?",
    );
  });

  it("still names a question whose input is missing or malformed", () => {
    // The input comes from the CLI: a different shape must not break get_session.
    const s = world.add(A)!;
    s.pendingPermissions.set("p1", { tool_name: "AskUserQuestion", input: { questions: [null, { question: 3 }] } });
    expect((service.getSession(A) as any).session.needs_input).toBe("approval for AskUserQuestion");
  });

  it("names the MCP question (elicitation) the session waits for", () => {
    const s = world.add(A)!;
    s.pendingElicitations.set("e1", { request: { server_name: "google-drive", message: "Open the external file?" } });
    expect((service.getSession(A) as any).session.needs_input).toBe("question from google-drive: Open the external file?");
  });

  it("reports the last reply, pending router messages, name, cwd and background tasks", async () => {
    // last_reply is the assistant text after the last user message; background
    // tasks count only non-ambient ones, and only while the CLI is alive.
    const s = world.add(A, { name: "launcher name", bridgeCwd: "/live/cwd" })!;
    world.names.set(A, "Stored name");
    s.messageHistory.push(
      { type: "assistant", message: { content: [{ type: "text", text: "old" }] }, parent_tool_use_id: null },
      { type: "user_message", content: "q" },
      { type: "assistant", message: { content: [{ type: "text", text: "part 1" }] }, parent_tool_use_id: null },
      { type: "assistant", message: { content: [{ type: "tool_use", id: "t", name: "Bash", input: {} }] }, parent_tool_use_id: null },
      { type: "assistant", message: { content: [{ type: "text", text: "part 2" }] }, parent_tool_use_id: null },
    );
    s.backgroundTasks.set("b1", { type: "shell", description: "tail", ambient: false });
    s.backgroundTasks.set("b2", { type: "monitor", description: "hk", ambient: true });
    await service.sendMessage({ sessionId: A, text: "hello", waitS: 0 });

    const res = service.getSession(A) as any;
    expect(res.session.name).toBe("Stored name");
    expect(res.session.cwd).toBe("/live/cwd");
    expect(res.session.background_tasks).toBe(1);
    expect(res.session.pending_router_messages).toBe(1);
    // Our message is now the last user message: no reply after it yet.
    expect(res.session.last_reply).toBeUndefined();
    expect("needs_input" in res.session).toBe(false);
  });

  it("returns last_reply when the last turn answered, and falls back to the short id as name", () => {
    const s = world.add(A)!;
    s.messageHistory.push(
      { type: "user_message", content: "q" },
      { type: "assistant", message: { content: [{ type: "text", text: "part 1" }] }, parent_tool_use_id: null },
      { type: "assistant", message: { content: [{ type: "text", text: "part 2" }] }, parent_tool_use_id: null },
    );
    const res = service.getSession(A) as any;
    expect(res.session.name).toBe(A.slice(0, 8));
    expect(res.session.last_reply).toBe("part 1\n\npart 2");
    expect(res.session.pending_router_messages).toBe(0);
  });

  it("reports starting while the launcher says so and nothing runs, and stopped for a dead CLI", () => {
    world.add(A, { state: "starting" });
    world.add(B, { alive: false, bridge: false });
    expect((service.getSession(A) as any).session.status).toBe("starting");
    const b = (service.getSession(B) as any).session;
    expect(b.status).toBe("stopped");
    // No bridge session: activity falls back to createdAt, cwd to the launcher's.
    expect(b.last_activity).toBe(new Date(T0 - DAY).toISOString());
    expect(b.cwd).toBe("/work/bbbb");
  });

  it("propagates lookup errors", () => {
    expect((service.getSession("missing-session") as any).error).toBe("not_found");
  });
});

describe("getMessages", () => {
  const user = (content: string, ts?: number) => ({ type: "user_message", content, ...(ts ? { timestamp: ts } : {}) });
  const asst = (text: string, parent: string | null = null) => ({ type: "assistant", message: { content: [{ type: "text", text }] }, parent_tool_use_id: parent });

  it("returns the last N chat messages in order, skipping tools, subagents and empty entries", () => {
    // Only what a person would read goes to the caller: no tool calls, no subagent chatter.
    const s = world.add(A)!;
    s.messageHistory.push(
      user("one", T0 - 3 * MIN),
      asst("two"),
      asst("sub", "toolu_1"),
      { type: "result", data: {} },
      { type: "assistant", message: { content: [{ type: "tool_use", id: "x", name: "Bash", input: {} }] }, parent_tool_use_id: null },
      user("three", T0 - MIN),
      asst("four"),
    );
    const res = service.getMessages(A, 3) as any;
    expect(res.ok).toBe(true);
    expect(res.session_id).toBe(A);
    expect(res.truncated).toBe(false);
    expect(res.messages).toEqual([
      { role: "assistant", text: "two" },
      { role: "user", text: "three", at: new Date(T0 - MIN).toISOString() },
      { role: "assistant", text: "four" },
    ]);
  });

  it("clamps last_n to 1..50, defaulting to 10 (strings accepted)", () => {
    const s = world.add(A)!;
    for (let i = 0; i < 60; i++) s.messageHistory.push(user(`m${i}`));
    expect((service.getMessages(A) as any).messages).toHaveLength(10);
    expect((service.getMessages(A, 0) as any).messages).toHaveLength(1);
    expect((service.getMessages(A, 500) as any).messages).toHaveLength(50);
    expect((service.getMessages(A, "4" as any) as any).messages).toHaveLength(4);
    expect((service.getMessages(A, Number.NaN) as any).messages).toHaveLength(10);
  });

  it("cuts each message at 4000 characters and flags truncated", () => {
    const s = world.add(A)!;
    s.messageHistory.push(user("x".repeat(5_000)));
    const res = service.getMessages(A) as any;
    expect(res.truncated).toBe(true);
    expect(res.messages[0].text).toBe(`${"x".repeat(4_000)}… [1000 more characters]`);
  });

  it("stops at 24000 characters in total, keeping the newest messages", () => {
    // The answer goes into another model's context: it must stay bounded.
    const s = world.add(A)!;
    for (let i = 0; i < 8; i++) s.messageHistory.push(user(String(i).repeat(3_999)));
    const res = service.getMessages(A, 50) as any;
    expect(res.truncated).toBe(true);
    // 6 × 3999 = 23994 fits; the 7th would exceed 24000.
    expect(res.messages).toHaveLength(6);
    expect(res.messages[5].text[0]).toBe("7");
    expect(res.messages[0].text[0]).toBe("2");
  });

  it("returns no messages for a session the bridge has not loaded, and propagates lookup errors", () => {
    world.add(A, { bridge: false });
    expect((service.getMessages(A) as any).messages).toEqual([]);
    expect((service.getMessages("nope") as any).error).toBe("not_found");
  });
});

// ── Sending ───────────────────────────────────────────────────────────────────

describe("sendMessage", () => {
  it("delivers with the caller prefix and a router client id, and returns only the answer to our message", async () => {
    // The reply is the main agent's text after our message: earlier turns and
    // subagent messages (parent_tool_use_id) are not part of the answer.
    const s = world.add(A)!;
    s.messageHistory.push({ type: "assistant", message: { content: [{ type: "text", text: "earlier turn" }] }, parent_tool_use_id: null });

    const pending = service.sendMessage({ sessionId: A, text: "  what is the status?  ", waitS: 30 });
    expect(world.injected).toHaveLength(1);
    const msg = world.injected[0];
    expect(msg.content).toBe(`${PREFIX}\nwhat is the status?`);
    expect(msg.clientMsgId).toMatch(/^router-rt_[0-9a-f]{12}$/);

    world.say(A, "subagent noise", "toolu_9");
    world.say(A, "All green.");
    world.say(A, "Deploy done.");
    world.result(A);

    const res = (await pending) as any;
    expect(res.ok).toBe(true);
    expect(res.status).toBe("done");
    expect(res.reply).toBe("All green.\n\nDeploy done.");
    expect(res.session_id).toBe(A);
    expect(msg.clientMsgId).toBe(`router-${res.ticket}`);
  });

  it("adds the spoken hint when the answer will be read aloud", async () => {
    world.add(A);
    await service.sendMessage({ sessionId: A, text: "hi", waitS: 0, spoken: true });
    expect(world.injected[0].content).toBe(
      "[message from Ava, sent to this session through the Companion router; it will be read aloud: answer briefly, in plain sentences]\nhi",
    );
  });

  it("reports a turn that answered without text", async () => {
    world.add(A);
    const pending = service.sendMessage({ sessionId: A, text: "go", waitS: 30 });
    world.bridges.get(A)!.messageHistory.push({ type: "assistant", message: { content: [{ type: "tool_use", id: "t", name: "Bash", input: {} }] }, parent_tool_use_id: null });
    world.result(A);
    expect(((await pending) as any).reply).toBe("(the session answered without text)");
  });

  it("truncates a very long reply to 12000 characters", async () => {
    world.add(A);
    const pending = service.sendMessage({ sessionId: A, text: "go", waitS: 30 });
    world.say(A, "y".repeat(12_005));
    world.result(A);
    expect(((await pending) as any).reply).toBe(`${"y".repeat(12_000)}… [5 more characters]`);
  });

  it("rejects empty, non-string and oversized text without sending", async () => {
    world.add(A);
    expect(((await service.sendMessage({ sessionId: A, text: "   " })) as any).error).toBe("invalid_argument");
    expect(((await service.sendMessage({ sessionId: A, text: 42 as any })) as any).error).toBe("invalid_argument");
    expect(((await service.sendMessage({ sessionId: A, text: "x".repeat(20_001) })) as any).error).toBe("invalid_argument");
    expect(((await service.sendMessage({ sessionId: "zzzzzz-none", text: "x" })) as any).error).toBe("not_found");
    expect(world.injected).toHaveLength(0);
  });

  describe("busy detection", () => {
    // A message must never go into a running turn: Codex would steer the turn with it.
    it.each([
      ["phase streaming", (s: FakeBridgeSession) => void (s.stateMachine.phase = "streaming")],
      ["phase compacting", (s: FakeBridgeSession) => void (s.stateMachine.phase = "compacting")],
      ["an open tool call", (s: FakeBridgeSession) => void s.openToolCalls.add("toolu_1")],
      ["cliState running", (s: FakeBridgeSession) => void (s.cliState = "running")],
      ["cliState requires_action", (s: FakeBridgeSession) => void (s.cliState = "requires_action")],
    ])("refuses with busy when %s", async (_label, mutate) => {
      mutate(world.add(A)!);
      const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
      expect(res.ok).toBe(false);
      expect(res.error).toBe("busy");
      expect(res.session_id).toBe(A);
      expect(world.injected).toHaveLength(0);
      expect((service.getSession(A) as any).session.status).toBe("busy");
    });

    it.each([
      // Over stdio a relaunched CLI sits in initializing until its first message:
      // treating that as busy would make every opened session refuse messages.
      ["phase initializing", (s: FakeBridgeSession) => void (s.stateMachine.phase = "initializing")],
      ["phase starting", (s: FakeBridgeSession) => void (s.stateMachine.phase = "starting")],
      // Background work outlives its turn; the session takes messages meanwhile.
      ["background tasks only", (s: FakeBridgeSession) => void s.backgroundTasks.set("b", { type: "shell", description: "x", ambient: false })],
    ])("sends when only %s", async (_label, mutate) => {
      mutate(world.add(A)!);
      const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
      expect(res.ok).toBe(true);
      expect(res.status).toBe("sent");
      expect(world.injected).toHaveLength(1);
    });

    it("does not treat a disconnected CLI as busy", async () => {
      // isBusy requires a connected CLI: a stale "streaming" from a lost connection must not block forever.
      world.add(A, { connected: false })!.stateMachine.phase = "streaming";
      const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
      expect(res.status).toBe("sent");
    });

    it("refuses a second message while the first router message is unanswered", async () => {
      // inFlight: our own message counts as a running turn even before the phase flips.
      world.add(A);
      await service.sendMessage({ sessionId: A, text: "one", waitS: 0 });
      const res = (await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any;
      expect(res.error).toBe("busy");
    });
  });

  it("refuses with needs_input when an approval or a question is pending", async () => {
    const s = world.add(A)!;
    s.pendingElicitations.set("e", { request: { server_name: "drive", message: "Allow?" } });
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
    expect(res.ok).toBe(false);
    expect(res.error).toBe("needs_input");
    expect(res.message).toContain("question from drive: Allow?");
    expect(world.injected).toHaveLength(0);
  });

  it("queues behind a pending approval with if_busy=queue, and shows needs_input on the ticket", async () => {
    const s = world.add(A)!;
    s.pendingPermissions.set("p", { tool_name: "Bash" });
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0, ifBusy: "queue" })) as any;
    expect(res.ok).toBe(true);
    expect(res.status).toBe("waiting_for_session");
    expect(res.needs_input).toBe("approval for Bash");
    expect(world.injected).toHaveLength(0);

    // A turn ends but the approval is still pending: the message keeps waiting.
    world.result(A);
    expect(world.injected).toHaveLength(0);
    s.pendingPermissions.clear();
    world.result(A);
    expect(world.injected).toHaveLength(1);
  });

  it("ignores needs_input of a dead CLI (its pending prompts died with it)", async () => {
    // A dead CLI (not alive, so not connected either) is resumed by delivery: a stale approval left in the bridge must not block it.
    const s = world.add(A, { alive: false, connected: false })!;
    s.pendingPermissions.set("p", { tool_name: "Bash" });
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
    expect(res.ok).toBe(true);
    expect(res.status).toBe("sent");
  });

  it("queues with if_busy=queue and delivers FIFO, one per turn end", async () => {
    // Queued messages must not pile into one turn: each waits for the previous answer.
    const s = world.add(A)!;
    s.stateMachine.phase = "streaming";
    const q1 = (await service.sendMessage({ sessionId: A, text: "first", waitS: 0, ifBusy: "queue" })) as any;
    const q2 = (await service.sendMessage({ sessionId: A, text: "second", waitS: 0, ifBusy: "queue" })) as any;
    expect(q1.status).toBe("waiting_for_session");
    expect(q2.status).toBe("waiting_for_session");
    expect(world.injected).toHaveLength(0);

    // The running (non-router) turn ends: only the oldest queued message goes out.
    s.stateMachine.phase = "ready";
    world.result(A);
    expect(world.injected.map((m) => m.content)).toEqual([`${PREFIX}\nfirst`]);
    expect(((await service.getReply({ ticket: q1.ticket })) as any).status).toBe("sent");
    expect(((await service.getReply({ ticket: q2.ticket })) as any).status).toBe("waiting_for_session");

    // The first is answered: it settles, then the second goes out.
    world.say(A, "answer one");
    world.result(A);
    expect(((await service.getReply({ ticket: q1.ticket })) as any)).toMatchObject({ status: "done", reply: "answer one" });
    expect(world.injected.map((m) => m.content)).toEqual([`${PREFIX}\nfirst`, `${PREFIX}\nsecond`]);

    world.say(A, "answer two");
    world.result(A);
    expect(((await service.getReply({ ticket: q2.ticket })) as any)).toMatchObject({ status: "done", reply: "answer two" });
  });

  it("delivers a queued message from the 5 s poll when the session goes idle without a result event", async () => {
    // A turn can come to rest without our handler seeing a result (e.g. a
    // reconnect): the poll is the safety net.
    vi.useFakeTimers();
    const s = world.add(A)!;
    s.openToolCalls.add("t");
    const q = (await service.sendMessage({ sessionId: A, text: "later", waitS: 0, ifBusy: "queue" })) as any;
    vi.advanceTimersByTime(5_000);
    expect(world.injected).toHaveLength(0);
    s.openToolCalls.clear();
    vi.advanceTimersByTime(5_000);
    expect(world.injected).toHaveLength(1);
    expect(((await service.getReply({ ticket: q.ticket })) as any).status).toBe("sent");
    // Nothing left waiting: the poll stopped itself.
    expect(vi.getTimerCount()).toBe(0);
  });

  it("gives up a queued message after 30 minutes of busy session", async () => {
    vi.useFakeTimers();
    world.add(A)!.stateMachine.phase = "streaming";
    const q = (await service.sendMessage({ sessionId: A, text: "late", waitS: 0, ifBusy: "queue" })) as any;
    world.advance(29 * MIN);
    vi.advanceTimersByTime(5_000);
    expect(((await service.getReply({ ticket: q.ticket })) as any).status).toBe("waiting_for_session");
    world.advance(2 * MIN);
    vi.advanceTimersByTime(5_000);
    const view = (await service.getReply({ ticket: q.ticket })) as any;
    expect(view.status).toBe("failed");
    expect(view.error).toMatch(/^timeout:/);
    expect(world.injected).toHaveLength(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("fails a queued message whose session was archived or removed meanwhile", async () => {
    world.add(A)!.stateMachine.phase = "streaming";
    world.add(B)!.stateMachine.phase = "streaming";
    const qa = (await service.sendMessage({ sessionId: A, text: "x", waitS: 0, ifBusy: "queue" })) as any;
    const qb = (await service.sendMessage({ sessionId: B, text: "x", waitS: 0, ifBusy: "queue" })) as any;
    world.infos.get(A)!.archived = true;
    world.result(A);
    expect(((await service.getReply({ ticket: qa.ticket })) as any)).toMatchObject({ status: "failed", error: "The session was archived" });
    world.infos.delete(B);
    world.result(B);
    expect(((await service.getReply({ ticket: qb.ticket })) as any)).toMatchObject({ status: "failed", error: "The session no longer exists" });
  });

  it("does not settle on a result with no assistant message after ours (resumed CLI's notification turn)", async () => {
    // A resumed Claude CLI first runs a model-less turn for its own system
    // notifications: that result must not be taken as the answer.
    world.add(A);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.result(A);
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
    world.say(A, "real answer");
    world.result(A);
    expect(((await service.getReply({ ticket: sent.ticket })) as any)).toMatchObject({ status: "done", reply: "real answer" });
  });

  it("fails the ticket when its message left the history before its turn ended (history trimmed)", async () => {
    // Changed on purpose in 8601cdb. This test used to expect "sent" for "our
    // message not in the history yet", modelled as a message queued for a
    // dead CLI. The real bridge puts a message in the history as soon as it
    // takes it, even when it only queues it (that case is now told apart
    // through pendingMessages, see "does not settle a ticket whose message
    // still waits in the bridge's queue"). So a missing message means the
    // history was trimmed: the answer can no longer be found, and keeping
    // the ticket open would only block until the 6 h expiry.
    world.add(A);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.bridges.get(A)!.messageHistory.length = 0; // the bridge trimmed old entries
    world.say(A, "answer to something");
    world.result(A);
    const view = (await service.getReply({ ticket: sent.ticket })) as any;
    expect(view.status).toBe("failed");
    expect(view.error).toBe("The message left the chat history before its turn ended: read the session with get_messages");
    expect(view.reply).toBeUndefined();
  });

  it("keeps the whole turn as the reply and flags it mixed when someone else wrote meanwhile", async () => {
    // A message typed in the web UI while our turn runs enters the history
    // at once, before the rest of our answer: history order cannot split the
    // two answers, so the router keeps the whole turn and says it is mixed.
    world.add(A);
    const pending = service.sendMessage({ sessionId: A, text: "q", waitS: 30 });
    world.say(A, "our answer");
    world.bridges.get(A)!.messageHistory.push({ type: "user_message", id: "web-1", content: "from the phone", timestamp: world.nowMs() });
    world.say(A, "rest of the turn");
    world.result(A);
    expect((await pending) as any).toMatchObject({ status: "done", reply: "our answer\n\nrest of the turn", mixed: true });
  });

  it("settles a ticket followed at once by someone else's message, and does not block later tickets", async () => {
    // Regression: stopping the reply at the first foreign message left a ticket
    // typed-over before any output unanswered for 6 hours, and every later
    // ticket of the session behind it.
    world.add(A);
    const t1 = (await service.sendMessage({ sessionId: A, text: "one", waitS: 0 })) as any;
    world.bridges.get(A)!.messageHistory.push({ type: "user_message", id: "web-1", content: "typed in the UI", timestamp: world.nowMs() });
    world.say(A, "answer to one");
    world.result(A);
    expect(((await service.getReply({ ticket: t1.ticket })) as any)).toMatchObject({ status: "done", reply: "answer to one", mixed: true });

    world.advance(3 * MIN);
    const t2 = (await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any;
    world.say(A, "answer to two");
    world.result(A);
    const view = (await service.getReply({ ticket: t2.ticket })) as any;
    expect(view).toMatchObject({ status: "done", reply: "answer to two" });
    expect(view.mixed).toBeUndefined();
  });

  it("settles the oldest answered ticket first, one per result", async () => {
    // Two router tickets open on one session (the second sent after the
    // 2-minute window): each result ends one turn and settles one ticket.
    world.add(A);
    const t1 = (await service.sendMessage({ sessionId: A, text: "one", waitS: 0 })) as any;
    world.advance(3 * MIN);
    const t2 = (await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any;
    world.say(A, "both");
    world.result(A);
    expect(((await service.getReply({ ticket: t1.ticket })) as any).status).toBe("done");
    expect(((await service.getReply({ ticket: t2.ticket })) as any).status).toBe("sent");
    world.result(A);
    expect(((await service.getReply({ ticket: t2.ticket })) as any).status).toBe("done");
  });

  describe("messages queued in the bridge (CLI restarting)", () => {
    // While a CLI is (re)launched the bridge keeps user messages in
    // Session.pendingMessages and flushes them, in order, once it connects.
    // 8601cdb makes the router wait behind that queue and not take results
    // that end before its own message ran.

    it("refuses a second router message while the first waits in the bridge's queue", async () => {
      world.add(A, { alive: false, connected: false });
      const first = (await service.sendMessage({ sessionId: A, text: "one", waitS: 0 })) as any;
      expect(first.status).toBe("sent");
      expect(world.bridges.get(A)!.pendingMessages).toHaveLength(1);
      // Past the 2-minute "just sent" window: only the bridge queue blocks now.
      world.advance(3 * MIN);
      const second = (await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any;
      expect(second).toMatchObject({ ok: false, error: "busy", session_id: A });
      expect(world.injected).toHaveLength(1);
      // The CLI connects and takes the queue: the session accepts messages again.
      world.connect(A);
      expect(((await service.sendMessage({ sessionId: A, text: "three", waitS: 0 })) as any).status).toBe("sent");
    });

    it("waits behind someone else's queued message, ignoring other queued entries", async () => {
      // Anything the queue runs first would take our place in the history:
      // a web-UI message without client id blocks too. Malformed JSON and
      // non-user messages (an interrupt) are not user turns and do not.
      const a = world.add(A)!;
      a.pendingMessages.push("not json", JSON.stringify({ type: "interrupt" }));
      expect(((await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any).status).toBe("sent");

      const b = world.add(B)!;
      b.pendingMessages.push(JSON.stringify({ type: "user_message", content: "from the web UI" }));
      expect(((await service.sendMessage({ sessionId: B, text: "hi", waitS: 0 })) as any).error).toBe("busy");
      const q = (await service.sendMessage({ sessionId: B, text: "later", waitS: 0, ifBusy: "queue" })) as any;
      expect(q.status).toBe("waiting_for_session");
      // A turn ends while the foreign message is still queued: ours keeps waiting.
      world.result(B);
      expect(world.injected.filter((m) => m.sessionId === B)).toHaveLength(0);
      b.pendingMessages.length = 0;
      world.result(B);
      expect(world.injected.filter((m) => m.sessionId === B)).toHaveLength(1);
      expect(((await service.getReply({ ticket: q.ticket })) as any).status).toBe("sent");
    });

    it("does not settle a ticket whose message still waits in the bridge's queue", async () => {
      // A result that comes while our message is queued ends a turn that ran
      // before it (e.g. the resumed CLI's own error or notification turn).
      // Without the skip, this error result would fail our ticket.
      world.add(A, { alive: false, connected: false });
      const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
      world.result(A, { is_error: true, result: "earlier turn failed" });
      expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
      // The CLI connects, reads our message and answers it.
      world.connect(A);
      world.say(A, "real answer");
      world.result(A);
      expect((await service.getReply({ ticket: sent.ticket })) as any).toMatchObject({ status: "done", reply: "real answer" });
    });

    it("keeps a still-queued ticket when the CLI exits, and fails it once the CLI had it", async () => {
      // The relaunch that replaces the exited CLI delivers what is still in
      // the bridge's queue, so only messages a CLI actually received die with it.
      world.add(A, { alive: false, connected: false });
      const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
      companionBus.emit("session:exited", { sessionId: A, exitCode: 1 });
      expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
      world.connect(A);
      companionBus.emit("session:exited", { sessionId: A, exitCode: 1 });
      expect((await service.getReply({ ticket: sent.ticket })) as any).toMatchObject({ status: "failed", error: expect.stringMatching(/^backend_dead/) });
    });
  });

  it("sends again once an unanswered router message is older than 2 minutes", async () => {
    // 8601cdb: inFlight covers only the moments before the CLI reports its
    // turn. An older unanswered ticket in an idle session means its answer
    // was lost; it must not lock the session until it expires.
    world.add(A);
    const first = (await service.sendMessage({ sessionId: A, text: "one", waitS: 0 })) as any;
    world.advance(2 * MIN - 1);
    expect(((await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any).error).toBe("busy");
    world.advance(1);
    expect(((await service.sendMessage({ sessionId: A, text: "two", waitS: 0 })) as any).status).toBe("sent");
    expect(((await service.getReply({ ticket: first.ticket })) as any).status).toBe("sent");
  });

  it("expires a sent ticket with no answer after 6 hours (read through get_reply)", async () => {
    // 8601cdb: a lost answer must not leave a ticket "sent" forever.
    world.add(A);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.advance(6 * HOUR);
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
    world.advance(1);
    const view = (await service.getReply({ ticket: sent.ticket })) as any;
    expect(view.status).toBe("failed");
    expect(view.error).toBe("timeout: no answer within 6 hours (the turn may still end: read the session with get_messages)");
    expect(view.session_status).toBeUndefined();
    // A late result no longer changes it.
    world.say(A, "late answer");
    world.result(A);
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("failed");
  });

  it("expires sent tickets older than 6 hours when a new ticket is made (prune)", async () => {
    world.add(A);
    world.add(B);
    const old = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.advance(6 * HOUR + 1);
    // Any new ticket prunes: the old one is failed with the shorter prune text.
    await service.sendMessage({ sessionId: B, text: "q", waitS: 0 });
    expect((await service.getReply({ ticket: old.ticket })) as any).toMatchObject({ status: "failed", error: "timeout: no answer within 6 hours" });
  });

  it("queues behind an MCP question with if_busy=queue even though no turn runs", async () => {
    // 8601cdb: needs_input blocks on its own. An elicitation does not make
    // isBusy true, so before this a queued send went straight into the
    // session while it waited for an answer in Companion.
    const s = world.add(A)!;
    s.pendingElicitations.set("e", { request: { server_name: "drive", message: "Allow?" } });
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0, ifBusy: "queue" })) as any;
    expect(res).toMatchObject({ ok: true, status: "waiting_for_session", needs_input: "question from drive: Allow?", session_status: "needs_input" });
    expect(world.injected).toHaveLength(0);
    world.result(A);
    expect(world.injected).toHaveLength(0);
    s.pendingElicitations.clear();
    world.result(A);
    expect(world.injected).toHaveLength(1);
  });

  describe("session_status on tickets", () => {
    // 8601cdb: a ticket that is not final also says what the session is
    // doing, so the caller can tell "still working" from "stuck".
    it("is present while the ticket is open and gone once it is final", async () => {
      const s = world.add(A)!;
      const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
      expect(sent.session_status).toBe("idle");
      s.stateMachine.phase = "streaming";
      expect(((await service.getReply({ ticket: sent.ticket })) as any).session_status).toBe("busy");
      s.stateMachine.phase = "ready";
      world.say(A, "ok");
      world.result(A);
      const done = (await service.getReply({ ticket: sent.ticket })) as any;
      expect(done.status).toBe("done");
      expect("session_status" in done).toBe(false);
    });

    it("shows busy on a queued ticket, and nothing once the launcher forgot the session", async () => {
      world.add(A)!.stateMachine.phase = "streaming";
      const q = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0, ifBusy: "queue" })) as any;
      expect(q).toMatchObject({ status: "waiting_for_session", session_status: "busy" });
      world.infos.delete(A);
      expect("session_status" in ((await service.getReply({ ticket: q.ticket })) as any)).toBe(false);
    });
  });

  describe("queued messages and router access", () => {
    // 8601cdb: a queued message is sent later, on behalf of whoever asked.
    // If the router lost full access, or its token was regenerated (maybe
    // because that caller should no longer write), it must not go out.
    let allowed: boolean;
    let epoch: number;
    beforeEach(() => {
      allowed = true;
      epoch = 1;
      world.deps.canSend = () => allowed;
      world.deps.epoch = () => epoch;
    });

    async function queued(): Promise<string> {
      world.add(A)!.stateMachine.phase = "streaming";
      const q = (await service.sendMessage({ sessionId: A, text: "later", waitS: 0, ifBusy: "queue" })) as any;
      expect(q.status).toBe("waiting_for_session");
      world.bridges.get(A)!.stateMachine.phase = "ready";
      return q.ticket;
    }

    it("delivers when access and token are unchanged", async () => {
      const ticket = await queued();
      world.result(A);
      expect(world.injected).toHaveLength(1);
      expect(((await service.getReply({ ticket })) as any).status).toBe("sent");
    });

    it("drops the message when the router no longer has full access", async () => {
      const ticket = await queued();
      allowed = false;
      world.result(A);
      expect(world.injected).toHaveLength(0);
      expect((await service.getReply({ ticket })) as any).toMatchObject({ status: "failed", error: "Dropped: the router no longer has full access" });
    });

    it("drops the message when the token was regenerated", async () => {
      const ticket = await queued();
      epoch = 2;
      world.result(A);
      expect(world.injected).toHaveLength(0);
      expect((await service.getReply({ ticket })) as any).toMatchObject({ status: "failed", error: "Dropped: the router token was regenerated" });
    });

    it("names lost access first when both changed", async () => {
      const ticket = await queued();
      allowed = false;
      epoch = 2;
      world.result(A);
      expect(((await service.getReply({ ticket })) as any).error).toBe("Dropped: the router no longer has full access");
    });

    it("drops from the 5 s poll too, and stops polling", async () => {
      vi.useFakeTimers();
      const ticket = await queued();
      epoch = 2;
      vi.advanceTimersByTime(5_000);
      expect(((await service.getReply({ ticket })) as any).error).toBe("Dropped: the router token was regenerated");
      expect(vi.getTimerCount()).toBe(0);
    });
  });

  it("fails the ticket on an error result even without an answer, with the error text", async () => {
    world.add(A);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.result(A, { is_error: true, result: "API overloaded", subtype: "error_during_execution" });
    const view = (await service.getReply({ ticket: sent.ticket })) as any;
    expect(view.status).toBe("failed");
    expect(view.error).toBe("API overloaded");
    expect(view.reply).toBeUndefined();
  });

  it("falls back to the subtype, then a generic text, for an error result, keeping a partial reply", async () => {
    world.add(A);
    world.add(B);
    const a = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.say(A, "partial");
    world.result(A, { is_error: true, result: "", subtype: "error_max_turns" });
    expect(((await service.getReply({ ticket: a.ticket })) as any)).toMatchObject({ status: "failed", error: "error_max_turns", reply: "partial" });

    const b = (await service.sendMessage({ sessionId: B, text: "q", waitS: 0 })) as any;
    world.result(B, { is_error: true, result: "", subtype: "" });
    expect(((await service.getReply({ ticket: b.ticket })) as any).error).toBe("The turn ended with an error");
  });

  it("ignores results of other sessions and non-result messages", async () => {
    world.add(A);
    world.add(B);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    world.say(A, "answer");
    world.result(B);
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
    // A non-"result" message type carries no data: settles as done when an answer exists.
    companionBus.emit("message:result", { sessionId: A, message: { type: "assistant" } as any });
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("done");
  });

  it("fails sent tickets with backend_dead when the CLI exits", async () => {
    world.add(A);
    world.add(B);
    const a = service.sendMessage({ sessionId: A, text: "q", waitS: 60 });
    const b = (await service.sendMessage({ sessionId: B, text: "q", waitS: 0 })) as any;
    companionBus.emit("session:exited", { sessionId: A, exitCode: 1 });
    const res = (await a) as any;
    expect(res.status).toBe("failed");
    expect(res.error).toMatch(/^backend_dead/);
    // Other sessions' tickets are untouched.
    expect(((await service.getReply({ ticket: b.ticket })) as any).status).toBe("sent");
  });

  it("returns status sent when the wait times out, and get_reply returns the answer later", async () => {
    vi.useFakeTimers();
    world.add(A);
    const pending = service.sendMessage({ sessionId: A, text: "slow job" });
    // Default wait is 90 s.
    await vi.advanceTimersByTimeAsync(89_000);
    let settled = false;
    void pending.then(() => (settled = true));
    await vi.advanceTimersByTimeAsync(0);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1_000);
    const res = (await pending) as any;
    expect(res.status).toBe("sent");
    expect(res.reply).toBeUndefined();

    world.say(A, "finished");
    world.result(A);
    const later = (await service.getReply({ ticket: res.ticket })) as any;
    expect(later).toMatchObject({ ok: true, status: "done", reply: "finished", session_id: A });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("clamps the wait to 280 s", async () => {
    vi.useFakeTimers();
    world.add(A);
    const pending = service.sendMessage({ sessionId: A, text: "q", waitS: 10_000 });
    await vi.advanceTimersByTimeAsync(280_000);
    expect(((await pending) as any).status).toBe("sent");
    expect(vi.getTimerCount()).toBe(0);
  });

  it("get_reply can wait on a ticket and wakes when it settles", async () => {
    world.add(A);
    const sent = (await service.sendMessage({ sessionId: A, text: "q", waitS: 0 })) as any;
    const waiting = service.getReply({ ticket: sent.ticket, waitS: 60 });
    world.say(A, "ok");
    world.result(A);
    expect(((await waiting) as any)).toMatchObject({ status: "done", reply: "ok" });
  });

  it("resumes a dead session: message queued in the bridge and a relaunch requested", async () => {
    // Like the phone and the wake-ups, a stopped session is resumed with its
    // whole conversation instead of being refused.
    world.add(A, { alive: false, connected: false, bridge: false });
    const relaunch = vi.fn();
    companionBus.on("session:relaunch-needed", relaunch);
    try {
      const res = (await service.sendMessage({ sessionId: A, text: "wake up", waitS: 0 })) as any;
      expect(res.ok).toBe(true);
      expect(res.status).toBe("sent");
      expect(relaunch).toHaveBeenCalledWith({ sessionId: A });
      expect(world.deps.resetRelaunchBudget).toHaveBeenCalledWith(A);
      expect(world.wsBridge.getOrCreateSession).toHaveBeenCalledWith(A, undefined);
      expect(world.injected).toHaveLength(1);
    } finally {
      companionBus.off("session:relaunch-needed", relaunch);
    }
  });

  it("refuses archived sessions", async () => {
    world.add(A, { archived: true });
    const res = (await service.sendMessage({ sessionId: A, text: "hi" })) as any;
    expect(res).toMatchObject({ ok: false, error: "archived" });
    expect(world.injected).toHaveLength(0);
  });

  it("reports archived if delivery itself is refused, and marks the ticket failed", async () => {
    // findSession and deliverUserMessage read the launcher separately: a session
    // archived between the two is refused by delivery with a 409.
    world.add(A);
    const real = world.deps.launcher.getSession;
    let calls = 0;
    (world.deps.launcher as any).getSession = (id: string) => {
      const info = real(id);
      return ++calls > 1 && info ? { ...info, archived: true } : info;
    };
    const res = (await service.sendMessage({ sessionId: A, text: "hi" })) as any;
    expect(res).toMatchObject({ ok: false, error: "archived", session_id: A });
    // Once failed it no longer counts as pending.
    (world.deps.launcher as any).getSession = real;
    expect((service.getSession(A) as any).session.pending_router_messages).toBe(0);
  });

  it("reports not_found if the session vanished before delivery", async () => {
    world.add(A);
    const real = world.deps.launcher.getSession;
    let calls = 0;
    (world.deps.launcher as any).getSession = (id: string) => (++calls > 1 ? undefined : real(id));
    const res = (await service.sendMessage({ sessionId: A, text: "hi" })) as any;
    expect(res).toMatchObject({ ok: false, error: "not_found" });
  });
});

describe("getReply", () => {
  it("reports an unknown ticket", async () => {
    const res = (await service.getReply({ ticket: "rt_nope" })) as any;
    expect(res).toMatchObject({ ok: false, error: "not_found" });
  });

  it("needs a ticket or a session id", async () => {
    expect(((await service.getReply({})) as any).error).toBe("invalid_argument");
  });

  it("returns a session's last answer and status by session id", async () => {
    const s = world.add(A)!;
    s.messageHistory.push(
      { type: "user_message", content: "q" },
      { type: "assistant", message: { content: [{ type: "text", text: "the answer" }] }, parent_tool_use_id: null },
    );
    expect(await service.getReply({ sessionId: "aaaaaaaa" })).toEqual({ ok: true, session_id: A, status: "idle", reply: "the answer" });
    world.add(B);
    expect(await service.getReply({ sessionId: B })).toEqual({ ok: true, session_id: B, status: "idle" });
    expect(((await service.getReply({ sessionId: "missing0" })) as any).error).toBe("not_found");
  });
});

describe("ticket pruning", () => {
  async function roundTrip(id: string): Promise<string> {
    const sent = (await service.sendMessage({ sessionId: id, text: "q", waitS: 0 })) as any;
    world.say(id, "a");
    world.result(id);
    return sent.ticket;
  }

  it("forgets finished tickets after 24 hours", async () => {
    // Tickets live in memory only: they must not grow forever.
    world.add(A);
    const old = await roundTrip(A);
    world.advance(25 * HOUR);
    await roundTrip(A);
    expect(((await service.getReply({ ticket: old })) as any).error).toBe("not_found");
  });

  it("keeps at most 200 tickets, dropping the oldest finished ones", async () => {
    world.add(A);
    const first = await roundTrip(A);
    for (let i = 0; i < 199; i++) await roundTrip(A);
    // 200 finished tickets exist; the next one makes room by dropping the oldest.
    expect(((await service.getReply({ ticket: first })) as any).status).toBe("done");
    const last = await roundTrip(A);
    expect(((await service.getReply({ ticket: first })) as any).error).toBe("not_found");
    expect(((await service.getReply({ ticket: last })) as any).status).toBe("done");
  });
});

// ── createSession ─────────────────────────────────────────────────────────────

describe("createSession", () => {
  const NEW = "new00000-0000-0000-0000-000000000001";

  it("creates in the domain folder by default, bypassing permissions like the UI", async () => {
    const res = (await service.createSession({ domain: "Companion" })) as any;
    expect(world.createSession).toHaveBeenCalledWith({
      backend: "claude",
      domain: "companion",
      permissionMode: "bypassPermissions",
      folderMode: "existing",
      cwd: "/home/u/companion_domain_companion",
    });
    expect(res.ok).toBe(true);
    expect(res.session.id).toBe(NEW);
    expect(res.ticket).toBeUndefined();
    expect(world.injected).toHaveLength(0);
  });

  it("uses cwd as an existing folder, or folder as a new one; never both", async () => {
    await service.createSession({ domain: "companion", cwd: "/repo/x", model: "opus", effort: "high" });
    expect(world.createSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ folderMode: "existing", cwd: "/repo/x", model: "opus", effort: "high" }),
    );
    await service.createSession({ domain: "companion", folder: "scratch" });
    const body = world.createSession.mock.lastCall![0] as any;
    expect(body).toMatchObject({ folderMode: "new", folderName: "scratch" });
    expect("cwd" in body).toBe(false);

    world.createSession.mockClear();
    const both = (await service.createSession({ domain: "companion", cwd: "/a", folder: "b" })) as any;
    expect(both.error).toBe("invalid_argument");
    expect(world.createSession).not.toHaveBeenCalled();
  });

  it("sets per-backend options: codex keeps its own permissions, local takes the model as local.model", async () => {
    await service.createSession({ domain: "companion", backend: "codex", model: "gpt-5" });
    const codex = world.createSession.mock.lastCall![0] as any;
    expect(codex.backend).toBe("codex");
    expect(codex.model).toBe("gpt-5");
    expect("permissionMode" in codex).toBe(false);

    await service.createSession({ domain: "companion", backend: "local", model: "qwen3" });
    const local = world.createSession.mock.lastCall![0] as any;
    expect(local).toMatchObject({ backend: "local", local: { model: "qwen3" }, permissionMode: "bypassPermissions" });
    expect("model" in local).toBe(false);

    await service.createSession({ domain: "companion", backend: "local" });
    expect((world.createSession.mock.lastCall![0] as any).local).toEqual({});
  });

  it("refuses an unknown domain or backend", async () => {
    expect(((await service.createSession({ domain: "nope" })) as any)).toMatchObject({ ok: false, error: "not_found", domains: ["global", "companion", "brains"] });
    expect(((await service.createSession({ domain: undefined as any })) as any).error).toBe("not_found");
    expect(((await service.createSession({ domain: "companion", backend: "gemini" })) as any).error).toBe("invalid_argument");
    expect(world.createSession).not.toHaveBeenCalled();
  });

  it("names the session (trimmed, at most 100 chars) and broadcasts the name", async () => {
    const long = `  ${"n".repeat(120)}  `;
    const res = (await service.createSession({ domain: "companion", name: long })) as any;
    const name = "n".repeat(100);
    expect(world.deps.setName).toHaveBeenCalledWith(NEW, name);
    expect(world.wsBridge.broadcastNameUpdate).toHaveBeenCalledWith(NEW, name);
    expect(res.session.name).toBe(name);
  });

  it("does not name the session for a blank name", async () => {
    await service.createSession({ domain: "companion", name: "   " });
    expect(world.deps.setName).not.toHaveBeenCalled();
  });

  it("sends the prompt and returns its ticket, waiting for the answer", async () => {
    const pending = service.createSession({ domain: "companion", prompt: "set up the repo", waitS: 30, spoken: true });
    // createSession awaits the factory before sending: let it resolve.
    await vi.waitFor(() => expect(world.injected).toHaveLength(1));
    expect(world.injected[0].content).toContain("it will be read aloud");
    expect(world.injected[0].content.endsWith("\nset up the repo")).toBe(true);
    world.say(NEW, "Repo ready.");
    world.result(NEW);
    const res = (await pending) as any;
    expect(res).toMatchObject({ ok: true, status: "done", reply: "Repo ready.", session_id: NEW });
    expect(res.session.id).toBe(NEW);
  });

  it("returns the send error together with the created session", async () => {
    // The session exists even if the prompt could not go out: the caller must learn its id.
    world.createSession.mockImplementationOnce(async () => {
      world.add(NEW, { domain: "companion" })!.stateMachine.phase = "streaming";
      return { ok: true, session: world.infos.get(NEW)! };
    });
    const res = (await service.createSession({ domain: "companion", prompt: "hi" })) as any;
    expect(res).toMatchObject({ ok: false, error: "busy" });
    expect(res.session.id).toBe(NEW);
  });

  it("falls back to the created info when the launcher does not know the session yet", async () => {
    world.createSession.mockImplementationOnce(async () => ({
      ok: true,
      session: { sessionId: "ghost000-1", state: "starting", cwd: "/g", createdAt: T0 } as SdkSessionInfo,
    }));
    const res = (await service.createSession({ domain: "companion" })) as any;
    expect(res.session).toMatchObject({ id: "ghost000-1", cwd: "/g", status: "stopped" });
  });

  it("reports create_failed for a refused or throwing creation", async () => {
    world.createSession.mockResolvedValueOnce({ ok: false, error: "cwd does not exist", status: 400 });
    expect(await service.createSession({ domain: "companion" })).toEqual({ ok: false, error: "create_failed", message: "cwd does not exist", status: 400 });
    world.createSession.mockRejectedValueOnce(new Error("spawn failed"));
    expect(((await service.createSession({ domain: "companion" })) as any)).toMatchObject({ error: "create_failed", message: "spawn failed" });
    world.createSession.mockRejectedValueOnce("plain string");
    expect(((await service.createSession({ domain: "companion" })) as any).message).toBe("plain string");
  });
});

// ── interrupt ─────────────────────────────────────────────────────────────────

describe("interrupt", () => {
  it("does nothing when no turn is running, or the CLI is dead", () => {
    world.add(A);
    world.add(B, { alive: false })!.stateMachine.phase = "streaming";
    expect(service.interrupt(A)).toEqual({ ok: true, session_id: A, interrupted: false, message: "Nothing was running" });
    expect((service.interrupt(B) as any).interrupted).toBe(false);
    expect(world.wsBridge.injectInterrupt).not.toHaveBeenCalled();
    expect((service.interrupt("nope00") as any).error).toBe("not_found");
  });

  it("sends the interrupt and marks our in-flight message interrupted when the turn ends", async () => {
    // The stopped turn still ends with a result, often without is_error: the
    // ticket must say "interrupted", keeping whatever text came before the stop.
    const s = world.add(A)!;
    const sent = (await service.sendMessage({ sessionId: A, text: "long job", waitS: 0 })) as any;
    s.stateMachine.phase = "streaming";
    const res = service.interrupt(A) as any;
    expect(res).toEqual({ ok: true, session_id: A, interrupted: true, message: "Interrupt sent" });
    expect(world.wsBridge.injectInterrupt).toHaveBeenCalledWith(A);

    world.say(A, "half done");
    world.result(A);
    expect(((await service.getReply({ ticket: sent.ticket })) as any)).toMatchObject({ status: "interrupted", reply: "half done", error: "The turn was interrupted" });
  });

  it("settles as interrupted even when the turn ends with no assistant message", async () => {
    const s = world.add(A)!;
    const sent = (await service.sendMessage({ sessionId: A, text: "job", waitS: 0 })) as any;
    s.openToolCalls.add("t");
    service.interrupt(A);
    world.result(A);
    const view = (await service.getReply({ ticket: sent.ticket })) as any;
    expect(view.status).toBe("interrupted");
    expect(view.reply).toBeUndefined();
  });

  it("says when a router message is still queued for the session's restart", async () => {
    // 8601cdb: "Nothing was running" would make the caller think its message
    // was stopped; a message queued in the bridge still runs after the relaunch.
    world.add(A, { alive: false, connected: false });
    const sent = (await service.sendMessage({ sessionId: A, text: "job", waitS: 0 })) as any;
    expect(service.interrupt(A)).toEqual({
      ok: true,
      session_id: A,
      interrupted: false,
      message: "Nothing is running yet: a router message is queued for the session's restart and will still run",
    });
    expect(world.wsBridge.injectInterrupt).not.toHaveBeenCalled();
    expect(((await service.getReply({ ticket: sent.ticket })) as any).status).toBe("sent");
    // Only someone else's message in the queue: nothing of ours will run.
    world.add(B, { alive: false, connected: false })!.pendingMessages.push(JSON.stringify({ type: "user_message", content: "from the web UI" }));
    expect((service.interrupt(B) as any).message).toBe("Nothing was running");
  });

  it("drops queued messages, and says when the session could not be reached", async () => {
    // Queued messages were meant for the turn being stopped: they must not fire afterwards.
    world.add(A)!.stateMachine.phase = "streaming";
    world.setInterruptAnswer(false);
    const q = (await service.sendMessage({ sessionId: A, text: "after", waitS: 0, ifBusy: "queue" })) as any;
    const res = service.interrupt(A) as any;
    expect(res).toMatchObject({ interrupted: false, message: "The session could not be reached" });
    expect(((await service.getReply({ ticket: q.ticket })) as any)).toMatchObject({ status: "interrupted", error: expect.stringMatching(/^Dropped/) });
    world.bridges.get(A)!.stateMachine.phase = "ready";
    world.result(A);
    expect(world.injected).toHaveLength(0);
  });
});

// ── routeCommand ──────────────────────────────────────────────────────────────

describe("routeCommand", () => {
  beforeEach(() => {
    // Recent sessions (active today): name matches decide.
    world.add(A, { domain: "companion", name: "Router e2e", cwd: "/home/u/companion_domain_companion" });
    world.add(B, { domain: "brains", name: "Wiki gardener", cwd: "/home/u/wiki" });
    for (const id of [A, B]) world.bridges.get(id)!.messageHistory.push({ type: "user_message", content: "x", timestamp: T0 - HOUR });
  });

  it("routes a clear winner and reports routed_to with the reasons", async () => {
    const res = (await service.routeCommand({ text: "chiedi alla sessione router e2e come va", waitS: 0 })) as any;
    expect(res.ok).toBe(true);
    expect(res.status).toBe("sent");
    expect(res.routed_to.id).toBe(A);
    expect(res.routed_to.why).toContain("name: router");
    expect(world.injected[0]).toMatchObject({ sessionId: A, content: `${PREFIX}\nchiedi alla sessione router e2e come va` });
  });

  it("sends `message` instead of the routing text when given", async () => {
    // The routing text names the target; the message is what the session should read.
    await service.routeCommand({ text: "router e2e", message: "  run the e2e suite  ", waitS: 0 });
    expect(world.injected[0].content).toBe(`${PREFIX}\nrun the e2e suite`);
  });

  it("passes if_busy through to the send", async () => {
    world.bridges.get(A)!.stateMachine.phase = "streaming";
    const busy = (await service.routeCommand({ text: "router e2e", waitS: 0 })) as any;
    expect(busy).toMatchObject({ ok: false, error: "busy" });
    expect(busy.routed_to.id).toBe(A);
    const queued = (await service.routeCommand({ text: "router e2e", waitS: 0, ifBusy: "queue" })) as any;
    expect(queued.status).toBe("waiting_for_session");
  });

  it("returns the candidates and sends nothing when the command is ambiguous", async () => {
    world.add(C, { domain: "companion", name: "Router docs" });
    world.bridges.get(C)!.messageHistory.push({ type: "user_message", content: "x", timestamp: T0 - HOUR });
    const res = (await service.routeCommand({ text: "router", waitS: 0 })) as any;
    expect(res.ok).toBe(false);
    expect(res.error).toBe("ambiguous");
    expect(res.candidates.map((c: any) => c.id).sort()).toEqual([A, C].sort());
    expect(res.candidates[0].why).toBeTruthy();
    expect(world.injected).toHaveLength(0);
  });

  it("offers the recent sessions of a named domain when no session fits", async () => {
    // Domain words alone score below the match threshold for old sessions: the
    // caller gets the domain's sessions to ask about, newest first, agent runs left out.
    world.bridges.get(B)!.messageHistory.length = 0;
    world.infos.get(B)!.createdAt = T0 - 10 * DAY;
    world.add(C, { domain: "brains", name: "Ingest", createdAt: T0 - 9 * DAY });
    world.add("dddddddd-4444", { domain: "brains", name: "Nightly", agentId: "ag", createdAt: T0 - 8 * DAY });
    const res = (await service.routeCommand({ text: "novità su brains?", waitS: 0 })) as any;
    expect(res.error).toBe("no_match");
    expect(res.message).toMatch(/recent sessions of the domain/);
    expect(res.domains).toEqual(["brains"]);
    expect(res.candidates.map((c: any) => c.id)).toEqual([C, B]);
    expect(res.candidates[0].why).toBe("recent session of the domain");
    expect(world.injected).toHaveLength(0);
  });

  it("uses the domain hint as fallback domain when the text names none", async () => {
    world.bridges.get(B)!.messageHistory.length = 0;
    const res = (await service.routeCommand({ text: "xyzzy plugh", domainHint: "brains", waitS: 0 })) as any;
    // B is active (created yesterday) but "xyzzy" matches nothing; the hint's +1 alone is below 3.
    expect(res.error).toBe("no_match");
    expect(res.domains).toEqual(["brains"]);
    expect(res.candidates.map((c: any) => c.id)).toEqual([B]);
  });

  it("limits routing to the hinted domain, resolved from its name", async () => {
    // 8601cdb: domain_hint is resolved once and passed to matchSessions as an
    // exact filter, so a strong name match in another domain cannot win.
    const res = (await service.routeCommand({ text: "router e2e", domainHint: "Brains wiki", waitS: 0 })) as any;
    expect(res.ok).toBe(false);
    expect(res.domains).toEqual(["brains"]);
    expect(res.candidates.map((c: any) => c.id)).not.toContain(A);
    expect(world.injected).toHaveLength(0);
    // The same command with the right domain still routes.
    const ok = (await service.routeCommand({ text: "router e2e", domainHint: "Companion", waitS: 0 })) as any;
    expect(ok.routed_to.id).toBe(A);
  });

  it("says nothing fits when there is no candidate and no domain", async () => {
    const res = (await service.routeCommand({ text: "xyzzy plugh", waitS: 0 })) as any;
    expect(res).toMatchObject({ ok: false, error: "no_match", candidates: [] });
    expect(res.message).toMatch(/^No session fits/);
    expect("domains" in res).toBe(false);
  });

  it("rejects an unknown domain hint and an empty text", async () => {
    expect(((await service.routeCommand({ text: "router", domainHint: "nowhere" })) as any)).toMatchObject({ ok: false, error: "not_found", domains: ["global", "companion", "brains"] });
    expect(((await service.routeCommand({ text: "  " })) as any).error).toBe("invalid_argument");
    expect(((await service.routeCommand({ text: undefined as any })) as any).error).toBe("invalid_argument");
    expect(world.injected).toHaveLength(0);
  });
});

describe("a stopped session with messages stuck in the bridge queue", () => {
  // Regression (verify of 8601cdb): sends wait while user messages sit in the
  // bridge queue, but only a relaunch drains it, and nothing starts one until
  // someone opens the session in the browser. The router now asks for it.
  const relaunches: string[] = [];
  const onRelaunch = ({ sessionId }: { sessionId: string }) => void relaunches.push(sessionId);
  beforeEach(() => {
    relaunches.length = 0;
    companionBus.on("session:relaunch-needed", onRelaunch);
  });
  afterEach(() => companionBus.off("session:relaunch-needed", onRelaunch));

  it("asks for a relaunch with a fresh budget and explains why the session is busy", async () => {
    const a = world.add(A, { alive: false, connected: false })!;
    a.pendingMessages.push(JSON.stringify({ type: "user_message", content: "left over", client_msg_id: "web-9" }));
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 })) as any;
    expect(res).toMatchObject({ ok: false, error: "busy", session_id: A });
    expect(res.message).toMatch(/1 earlier message\(s\) are waiting for the session's CLI to start/);
    expect(relaunches).toEqual([A]);
    expect(world.deps.resetRelaunchBudget).toHaveBeenCalledWith(A);
    expect(world.injected).toHaveLength(0);
  });

  it("asks at most once a minute, so a CLI that cannot start is not relaunched in a loop", async () => {
    const a = world.add(A, { alive: false, connected: false })!;
    a.pendingMessages.push(JSON.stringify({ type: "user_message", content: "left over" }));
    await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 });
    await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 });
    expect(relaunches).toHaveLength(1);
    world.advance(61_000);
    await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 });
    expect(relaunches).toHaveLength(2);
  });

  it("does not ask while the CLI is alive (it is just reconnecting)", async () => {
    const a = world.add(A, { alive: true, connected: false })!;
    a.pendingMessages.push(JSON.stringify({ type: "user_message", content: "left over" }));
    await service.sendMessage({ sessionId: A, text: "hi", waitS: 0 });
    expect(relaunches).toHaveLength(0);
  });

  it("with if_busy=queue, waits for the queue to drain, then delivers", async () => {
    const a = world.add(A, { alive: false, connected: false })!;
    a.pendingMessages.push(JSON.stringify({ type: "user_message", content: "left over" }));
    const res = (await service.sendMessage({ sessionId: A, text: "hi", waitS: 0, ifBusy: "queue" })) as any;
    expect(res.status).toBe("waiting_for_session");
    expect(relaunches).toEqual([A]);
    // The relaunched CLI connects, takes the queue and answers it.
    world.connect(A);
    world.say(A, "answer to the left-over message");
    world.result(A);
    expect(world.injected.map((m) => m.clientMsgId)).toEqual([`router-${res.ticket}`]);
  });
});
