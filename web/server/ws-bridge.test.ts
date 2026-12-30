import { vi } from "vitest";

// Stub Bun global for vitest (runs under Node, not Bun).
// Bun.hash is used for CLI message deduplication in ws-bridge.ts.
// A simple string hash is sufficient for test determinism.
if (typeof globalThis.Bun === "undefined") {
  (globalThis as any).Bun = {
    hash(input: string | Uint8Array): number {
      const s = typeof input === "string" ? input : new TextDecoder().decode(input);
      let h = 0;
      for (let i = 0; i < s.length; i++) {
        h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
      }
      return h >>> 0; // unsigned 32-bit
    },
  };
}

const mockExecSync = vi.hoisted(() => vi.fn());
vi.mock("node:child_process", () => ({ execSync: mockExecSync }));
vi.mock("node:crypto", () => ({ randomUUID: () => "test-uuid" }));
// MCP elicitation policies come from the domain registry: a fake one here, never the real ~/.companion.
const mockRegistry = vi.hoisted(() => ({ global: { slug: "global", mcp: {} } as Record<string, unknown>, domains: {} as Record<string, Record<string, unknown>> }));
vi.mock("./domain-store.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./domain-store.js")>()),
  ensureGlobalDomain: () => mockRegistry.global,
  getDomain: (slug: string) => mockRegistry.domains[slug],
}));
// Attachments of user messages are saved as files: never under the real ~/.companion in tests.
const mockStoreAttachments = vi.hoisted(() => vi.fn((sessionId: string, images: { media_type: string; name?: string }[]) =>
  images.map((img, i) => ({ path: `/uploads/${sessionId}/${i}-${img.name ?? "image"}`, name: img.name ?? "image", media_type: img.media_type }))));
vi.mock("./attachment-store.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./attachment-store.js")>()),
  storeMessageAttachments: mockStoreAttachments,
}));

// Mock settings-manager to prevent AI validation from interfering with tests.
// Without this mock, the real settings file (~/.companion/settings.json) may have
// aiValidationEnabled: true, causing handleControlRequest to call validatePermission
// (an external API call) and auto-approve/deny permissions before they reach pendingPermissions.
vi.mock("./settings-manager.js", () => ({
  getSettings: () => ({
    aiValidationEnabled: false,
    aiValidationAutoApprove: false,
    aiValidationAutoDeny: false,
    anthropicApiKey: "",
  }),
  DEFAULT_ANTHROPIC_MODEL: "claude-sonnet-4-6",
}));

import { WsBridge, type SocketData } from "./ws-bridge.js";
import { SessionStore } from "./session-store.js";
import { companionBus } from "./event-bus.js";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

function createMockSocket(data: SocketData) {
  return {
    data,
    send: vi.fn(),
    close: vi.fn(),
    readyState: 1,
  } as any;
}

function makeCliSocket(sessionId: string) {
  return createMockSocket({ kind: "cli", sessionId });
}

function makeBrowserSocket(sessionId: string) {
  return createMockSocket({ kind: "browser", sessionId });
}

// Mock of a host Claude CLI subprocess for stdio bridge mode. The adapter reads
// NDJSON from `stdout`; closing that stream simulates the process exiting, which
// is the only disconnect signal in stdio mode (no CLI WebSocket exists).
function makeStdioProc() {
  let ctrl!: ReadableStreamDefaultController<Uint8Array>;
  const stdout = new ReadableStream<Uint8Array>({
    start(c) { ctrl = c; },
  });
  return {
    proc: {
      stdout,
      stdin: { write: vi.fn(), end: vi.fn(), flush: vi.fn(), ref: vi.fn(), unref: vi.fn() },
      stderr: undefined,
      exited: new Promise<number>(() => {}),
      kill: vi.fn(),
      pid: 4242,
    } as any,
    closeStdout: () => ctrl.close(),
  };
}

let bridge: WsBridge;
let tempDir: string;
let store: SessionStore;

beforeEach(() => {
  delete process.env.COMPANION_BG_WORK_MAX_IDLE_HOURS;
  tempDir = mkdtempSync(join(tmpdir(), "bridge-test-"));
  store = new SessionStore(tempDir);
  bridge = new WsBridge();
  bridge.setStore(store);
  mockExecSync.mockReset();
  companionBus.clear();
  // Suppress console output to prevent Vitest EnvironmentTeardownError.
  // ws-bridge.ts and session-store.ts log via console.log/warn/error;
  // when the Vitest worker tears down while a console relay RPC is still
  // in-flight, it causes "Closing rpc while onUserConsoleLog was pending".
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "warn").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  // Cancel pending debounce timers from SessionStore before removing
  // the temp directory. Without this, debounced writes fire after rmSync
  // and produce console.error calls that race with Vitest worker teardown.
  store.dispose();
  rmSync(tempDir, { recursive: true, force: true });
  vi.restoreAllMocks();
});

// Re-suppress console after the last test to prevent "Closing rpc while
// onUserConsoleLog was pending" during Vitest worker teardown.
afterAll(() => {
  const noop = () => {};
  console.log = noop;
  console.warn = noop;
  console.error = noop;
});

// ─── Helper: build a system.init NDJSON string ────────────────────────────────

function makeInitMsg(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    type: "system",
    subtype: "init",
    session_id: "cli-123",
    model: "claude-sonnet-4-6",
    cwd: "/test",
    tools: ["Bash", "Read"],
    permissionMode: "default",
    claude_code_version: "1.0",
    mcp_servers: [],
    agents: [],
    slash_commands: [],
    skills: [],
    output_style: "normal",
    uuid: "uuid-1",
    apiKeySource: "env",
    ...overrides,
  });
}

// ─── Session management ──────────────────────────────────────────────────────

describe("Session management", () => {
  it("getOrCreateSession: creates new session with default state", () => {
    const session = bridge.getOrCreateSession("s1");
    expect(session.id).toBe("s1");
    expect(session.state.session_id).toBe("s1");
    expect(session.state.model).toBe("");
    expect(session.state.cwd).toBe("");
    expect(session.state.tools).toEqual([]);
    expect(session.state.permissionMode).toBe("default");
    expect(session.state.total_cost_usd).toBe(0);
    expect(session.state.num_turns).toBe(0);
    expect(session.state.context_used_percent).toBe(0);
    expect(session.state.is_compacting).toBe(false);
    expect(session.state.git_branch).toBe("");
    expect(session.state.is_worktree).toBe(false);
    expect(session.state.repo_root).toBe("");
    expect(session.state.git_ahead).toBe(0);
    expect(session.state.git_behind).toBe(0);
    expect(session.backendAdapter).toBeNull();
    expect(session.browserSockets.size).toBe(0);
    expect(session.pendingPermissions.size).toBe(0);
    expect(session.messageHistory).toEqual([]);
    expect(session.pendingMessages).toEqual([]);
  });

  it("getOrCreateSession: returns existing session on second call", () => {
    const first = bridge.getOrCreateSession("s1");
    first.state.model = "modified";
    const second = bridge.getOrCreateSession("s1");
    expect(second).toBe(first);
    expect(second.state.model).toBe("modified");
  });

  it("getOrCreateSession: sets backendType when creating a new session", () => {
    const session = bridge.getOrCreateSession("s1", "codex");
    expect(session.backendType).toBe("codex");
    expect(session.state.backend_type).toBe("codex");
  });

  it("getOrCreateSession: does NOT overwrite backendType when called without explicit type", () => {
    // Simulate: attachCodexAdapter creates session as "codex"
    const session = bridge.getOrCreateSession("s1", "codex");
    expect(session.backendType).toBe("codex");
    expect(session.state.backend_type).toBe("codex");

    // Simulate: handleBrowserOpen calls getOrCreateSession without backendType
    const same = bridge.getOrCreateSession("s1");
    expect(same.backendType).toBe("codex");
    expect(same.state.backend_type).toBe("codex");
  });

  it("getOrCreateSession: overwrites backendType when explicitly provided on existing session", () => {
    const session = bridge.getOrCreateSession("s1");
    expect(session.backendType).toBe("claude");

    // Explicit override (e.g. attachCodexAdapter)
    bridge.getOrCreateSession("s1", "codex");
    expect(session.backendType).toBe("codex");
    expect(session.state.backend_type).toBe("codex");
  });

  it("getSession: returns undefined for unknown session", () => {
    expect(bridge.getSession("nonexistent")).toBeUndefined();
  });

  it("getAllSessions: returns all session states", () => {
    bridge.getOrCreateSession("s1");
    bridge.getOrCreateSession("s2");
    bridge.getOrCreateSession("s3");
    const all = bridge.getAllSessions();
    expect(all).toHaveLength(3);
    const ids = all.map((s) => s.session_id);
    expect(ids).toContain("s1");
    expect(ids).toContain("s2");
    expect(ids).toContain("s3");
  });

  it("isCliConnected: returns false without CLI socket", () => {
    bridge.getOrCreateSession("s1");
    expect(bridge.isCliConnected("s1")).toBe(false);
    expect(bridge.isCliConnected("nonexistent")).toBe(false);
  });

  it("removeSession: deletes from map and store", () => {
    bridge.getOrCreateSession("s1");
    const removeSpy = vi.spyOn(store, "remove");
    bridge.removeSession("s1");
    expect(bridge.getSession("s1")).toBeUndefined();
    expect(removeSpy).toHaveBeenCalledWith("s1");
  });

  it("closeSession: closes all sockets and removes session", () => {
    const cli = makeCliSocket("s1");
    const browser1 = makeBrowserSocket("s1");
    const browser2 = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser1, "s1");
    bridge.handleBrowserOpen(browser2, "s1");

    bridge.closeSession("s1");

    expect(cli.close).toHaveBeenCalled();
    expect(browser1.close).toHaveBeenCalled();
    expect(browser2.close).toHaveBeenCalled();
    expect(bridge.getSession("s1")).toBeUndefined();
  });
});

// ─── prePopulateCommands ─────────────────────────────────────────────────────

describe("prePopulateCommands", () => {
  it("populates empty session state with commands and skills", () => {
    // When a session has no commands/skills yet, prePopulateCommands should
    // set them so the slash menu works before system.init arrives.
    bridge.prePopulateCommands("s1", ["commit", "review-pr"], ["my-skill"]);
    const session = bridge.getSession("s1")!;
    expect(session.state.slash_commands).toEqual(["commit", "review-pr"]);
    expect(session.state.skills).toEqual(["my-skill"]);
  });

  it("does not overwrite existing commands if already set", () => {
    // If system.init already arrived and set commands, prePopulateCommands
    // should not clobber them (guard against race condition).
    const session = bridge.getOrCreateSession("s1");
    session.state.slash_commands = ["existing-cmd"];
    session.state.skills = ["existing-skill"];

    bridge.prePopulateCommands("s1", ["new-cmd"], ["new-skill"]);

    expect(session.state.slash_commands).toEqual(["existing-cmd"]);
    expect(session.state.skills).toEqual(["existing-skill"]);
  });

  it("partially populates when only one field is empty", () => {
    // If commands are already set but skills are empty, only skills
    // should be populated.
    const session = bridge.getOrCreateSession("s1");
    session.state.slash_commands = ["existing-cmd"];
    session.state.skills = [];

    bridge.prePopulateCommands("s1", ["new-cmd"], ["new-skill"]);

    expect(session.state.slash_commands).toEqual(["existing-cmd"]);
    expect(session.state.skills).toEqual(["new-skill"]);
  });

  it("does nothing when provided arrays are empty", () => {
    // Empty discovery results should not replace the (also empty) defaults.
    bridge.prePopulateCommands("s1", [], []);
    const session = bridge.getSession("s1")!;
    expect(session.state.slash_commands).toEqual([]);
    expect(session.state.skills).toEqual([]);
  });

  it("pre-populated data appears in session_init broadcast to browsers", () => {
    // When a browser connects after prePopulateCommands, the session_init
    // message should include the pre-populated commands/skills.
    bridge.prePopulateCommands("s1", ["deploy"], ["prd"]);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    // The session_init message sent to the browser should contain the pre-populated data
    expect(browser.send).toHaveBeenCalled();
    const sentData = JSON.parse(browser.send.mock.calls[0][0]);
    expect(sentData.type).toBe("session_init");
    expect(sentData.session.slash_commands).toEqual(["deploy"]);
    expect(sentData.session.skills).toEqual(["prd"]);
  });

  it("broadcasts session_init to already-connected browsers when state changes", () => {
    // If a browser is already connected when prePopulateCommands runs
    // (e.g. discovery resolved after browser connected), the browser should
    // receive a session_init with the updated commands/skills.
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.prePopulateCommands("s1", ["deploy"], ["prd"]);

    expect(browser.send).toHaveBeenCalledTimes(1);
    const sentData = JSON.parse(browser.send.mock.calls[0][0]);
    expect(sentData.type).toBe("session_init");
    expect(sentData.session.slash_commands).toEqual(["deploy"]);
    expect(sentData.session.skills).toEqual(["prd"]);
  });

  it("does not broadcast when no browsers are connected", () => {
    // When no browsers are subscribed, prePopulateCommands should not
    // attempt to broadcast (no-op beyond state mutation).
    bridge.prePopulateCommands("s1", ["deploy"], ["prd"]);
    const session = bridge.getSession("s1")!;
    // State should still be updated
    expect(session.state.slash_commands).toEqual(["deploy"]);
    expect(session.state.skills).toEqual(["prd"]);
    // No browser sockets to verify send wasn't called -- just ensure no throw
  });

  it("does not broadcast when state did not change", () => {
    // When provided arrays are empty, no state change occurs and no
    // broadcast should be sent even if browsers are connected.
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.prePopulateCommands("s1", [], []);

    expect(browser.send).not.toHaveBeenCalled();
  });

  it("system.init overwrites pre-populated data with authoritative list", async () => {
    // After prePopulateCommands, when CLI sends system.init, the CLI's
    // authoritative list should replace the pre-populated data.
    bridge.prePopulateCommands("s1", ["pre-cmd"], ["pre-skill"]);

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(
      cli,
      makeInitMsg({
        slash_commands: ["cli-cmd-1", "cli-cmd-2"],
        skills: ["cli-skill"],
      }),
    );

    const session = bridge.getSession("s1")!;
    expect(session.state.slash_commands).toEqual(["cli-cmd-1", "cli-cmd-2"]);
    expect(session.state.skills).toEqual(["cli-skill"]);
  });
});

// ─── CLI handlers ────────────────────────────────────────────────────────────

describe("CLI handlers", () => {
  // A lifecycle signal is not proof of delivery. Only the matching successful tool result is.
  it("links both histories once on a confirmed Claude session send", async () => {
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleCLIOpen(makeCliSocket("s2"), "s2");
    bridge.resolveClaudePeer = (pid) => pid === 42 ? "s2" : undefined;
    const frame = (msg: object) => bridge.handleCLIMessage(cli, JSON.stringify(msg) + "\n");
    const history = (id: string) => bridge.getSession(id)!.messageHistory.filter(m => m.type === "system_event");
    for (const state of ["started", "completed"]) {
      await frame({ type: "command_lifecycle", state, command_uuid: "cmd", uuid: state });
    }
    const send = (id: string) => frame({ type: "assistant", uuid: id, message: { id, content: [{
      type: "tool_use", id, name: "SendMessage", input: {
        recipient_kind: "session", recipient: "uds:/tmp/cc-socks/42.sock", summary: "Check tests",
      },
    }] } });
    const result = (id: string, success: boolean) => frame({ type: "user", tool_use_result: { success },
      message: { content: [{ type: "tool_result", tool_use_id: id }] } });
    await send("a");
    await result("a", false);
    await send("b");
    await result("other", true);
    expect(history("s1")).toHaveLength(0);
    expect(history("s2")).toHaveLength(0);
    await result("b", true);
    await result("b", true);
    expect(history("s1")).toMatchObject([{ event: { subtype: "session_contact", incoming: false, peerId: "s2", summary: "Check tests" } }]);
    expect(history("s2")).toMatchObject([{ event: { incoming: true, peerId: "s1" } }]);
  });

  it("handleCLIOpen: sets backendAdapter and broadcasts cli_connected", () => {
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    // Clear session_init send calls
    browser.send.mockClear();

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    const session = bridge.getSession("s1")!;
    expect(session.backendAdapter).not.toBeNull();
    expect(session.backendAdapter?.isConnected()).toBe(true);
    expect(bridge.isCliConnected("s1")).toBe(true);

    // Should have broadcast cli_connected
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "cli_connected" }));
  });

  it("handleCLIOpen: flushes pending messages immediately", () => {
    // Per the SDK protocol, the CLI emits system.init ONLY AFTER it receives the
    // first user message (verified empirically against the raw recordings: the
    // order is always `out cli user` then `in cli system/init`). So queued
    // messages must be flushed as soon as the CLI transport connects — NOT
    // deferred until system.init, which would deadlock (init never arrives
    // because the message that triggers it was never sent).
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "hello queued",
    }));

    // CLI not yet connected, message should be queued
    const session = bridge.getSession("s1")!;
    expect(session.pendingMessages.length).toBe(1);

    // Now connect CLI — messages should be flushed immediately
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // Pending should have been flushed
    expect(session.pendingMessages).toEqual([]);
    // The CLI socket should have received the queued message
    expect(cli.send).toHaveBeenCalled();
    const sentCalls = cli.send.mock.calls.map(([arg]: [string]) => arg);
    const userMsg = sentCalls.find((s: string) => s.includes('"type":"user"'));
    expect(userMsg).toBeDefined();
    const parsed = JSON.parse(userMsg!.trim());
    expect(parsed.type).toBe("user");
    expect(parsed.message.content).toBe("hello queued");
  });

  it("handleCLIMessage: system.init does not re-flush already-sent messages", async () => {
    // Messages are flushed on CLI connect, so by the time system.init
    // arrives the queue should already be empty (no double-send).
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "hello queued",
    }));

    const session = bridge.getSession("s1")!;
    expect(session.pendingMessages.length).toBe(1);

    // Connect CLI — messages flushed immediately
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    expect(session.pendingMessages).toEqual([]);
    const sendCountAfterOpen = cli.send.mock.calls.length;

    // Send system.init — no additional flush should happen
    await bridge.handleCLIMessage(cli, makeInitMsg());

    // Verify no additional user messages were sent after system.init
    const newCalls = cli.send.mock.calls.slice(sendCountAfterOpen);
    const userMsgAfterInit = newCalls.find(([arg]: [string]) => arg.includes('"type":"user"'));
    expect(userMsgAfterInit).toBeUndefined();
  });

  it("handleCLIMessage: parses NDJSON and routes system.init", async () => {
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, makeInitMsg());

    const session = bridge.getSession("s1")!;
    expect(session.state.model).toBe("claude-sonnet-4-6");
    expect(session.state.cwd).toBe("/test");

    // Should broadcast session_init to browser
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const initCall = calls.find((c: any) => c.type === "session_init");
    expect(initCall).toBeDefined();
    expect(initCall.session.model).toBe("claude-sonnet-4-6");
  });

  it("handleCLIMessage: system.init fires onCLISessionIdReceived callback", async () => {
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const callback = vi.fn();
    companionBus.on("session:cli-id-received", ({ sessionId, cliSessionId }) => callback(sessionId, cliSessionId));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg({ session_id: "cli-internal-id" }));

    expect(callback).toHaveBeenCalledWith("s1", "cli-internal-id");
  });

  it("handleCLIMessage: system.init preserves Companion session_id (does not overwrite with CLI internal ID)", async () => {
    // Regression test for duplicate sidebar entries bug.
    // The CLI sends its own internal session_id in the system.init message.
    // The bridge must NOT allow this to overwrite session.state.session_id
    // (which is the Companion's session ID used by the browser as a Map key).
    // If overwritten, the browser adds the session under the CLI's ID while
    // the sdkSessions poll uses the Companion's ID — creating two entries.
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    // CLI reports a different session_id than the Companion's "s1"
    await bridge.handleCLIMessage(cli, makeInitMsg({ session_id: "cli-internal-uuid-abc123" }));

    const session = bridge.getSession("s1")!;
    // session.state.session_id must remain the Companion's ID
    expect(session.state.session_id).toBe("s1");

    // The broadcast to the browser must also use the Companion's ID
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const initCall = calls.find((c: any) => c.type === "session_init");
    expect(initCall).toBeDefined();
    expect(initCall.session.session_id).toBe("s1");
  });

  it("handleCLIMessage: session_update preserves Companion session_id (does not overwrite with CLI internal ID)", async () => {
    // Regression test: after session_init lands, a subsequent session_update
    // from the adapter must NOT overwrite session.state.session_id with the
    // CLI's internal ID.  This mirrors the session_init regression test above.
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // First, send session_init to get the session into ready state
    await bridge.handleCLIMessage(cli, makeInitMsg({ session_id: "cli-internal-uuid-abc123" }));

    const session = bridge.getSession("s1")!;
    expect(session.state.session_id).toBe("s1"); // sanity check after init

    // Now simulate a session_update with a different session_id coming through
    // the adapter pipeline.  We invoke the adapter's browserMessageCb directly
    // because the Claude adapter does not natively emit session_update — this
    // path is exercised by the Codex adapter in production.
    const adapter = session.backendAdapter as any;
    adapter.browserMessageCb({
      type: "session_update",
      session: {
        session_id: "cli-internal-uuid-abc123",
        model: "claude-opus-4-6",
      },
    });

    // session.state.session_id must still be the Companion's ID
    expect(session.state.session_id).toBe("s1");
    // The model update should still have been applied
    expect(session.state.model).toBe("claude-opus-4-6");
  });

  it("handleCLIMessage: updates state from init (model, cwd, tools, permissionMode)", async () => {
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    await bridge.handleCLIMessage(cli, makeInitMsg({
      model: "claude-opus-4-5-20250929",
      cwd: "/workspace",
      tools: ["Bash", "Read", "Edit"],
      permissionMode: "bypassPermissions",
      claude_code_version: "2.0",
      mcp_servers: [{ name: "test-mcp", status: "connected" }],
      agents: ["agent1"],
      slash_commands: ["/commit"],
      skills: ["pdf"],
    }));

    const state = bridge.getSession("s1")!.state;
    expect(state.model).toBe("claude-opus-4-5-20250929");
    expect(state.cwd).toBe("/workspace");
    expect(state.tools).toEqual(["Bash", "Read", "Edit"]);
    expect(state.permissionMode).toBe("bypassPermissions");
    expect(state.claude_code_version).toBe("2.0");
    expect(state.mcp_servers).toEqual([{ name: "test-mcp", status: "connected" }]);
    expect(state.agents).toEqual(["agent1"]);
    expect(state.slash_commands).toEqual(["/commit"]);
    expect(state.skills).toEqual(["pdf"]);
  });

  it("handleCLIMessage: system.init resolves git info via execSync", async () => {
    mockExecSync.mockImplementation((cmd: string) => {
      if (cmd.includes("--abbrev-ref HEAD")) return "feat/test-branch\n";
      if (cmd.includes("--show-toplevel")) return "/repo\n";
      if (cmd.includes("--left-right --count")) return "2\t5\n";
      throw new Error("unknown git cmd");
    });

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const state = bridge.getSession("s1")!.state;
    expect(state.git_branch).toBe("feat/test-branch");
    expect(state.repo_root).toBe("/repo");
    expect(state.git_ahead).toBe(5);
    expect(state.git_behind).toBe(2);
  });

  it("handleCLIMessage: system.init resolves repo_root via --show-toplevel for standard repo", async () => {
    mockExecSync.mockImplementation((cmd: string) => {
      if (cmd.includes("--abbrev-ref HEAD")) return "main\n";
      if (cmd.includes("--git-dir")) return ".git\n";
      if (cmd.includes("--show-toplevel")) return "/home/user/myproject\n";
      if (cmd.includes("--left-right --count")) return "0\t0\n";
      throw new Error("unknown git cmd");
    });

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg({ cwd: "/home/user/myproject" }));

    const state = bridge.getSession("s1")!.state;
    expect(state.repo_root).toBe("/home/user/myproject");
  });

  it("handleCLIMessage: system.status updates compacting and permissionMode", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const statusMsg = JSON.stringify({
      type: "system",
      subtype: "status",
      status: "compacting",
      permissionMode: "plan",
      uuid: "uuid-2",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, statusMsg);

    const state = bridge.getSession("s1")!.state;
    expect(state.is_compacting).toBe(true);
    expect(state.permissionMode).toBe("plan");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "status_change", status: "compacting" }));
    // When the CLI changes permissionMode via system.status, the server should
    // broadcast a session_update so browsers sync their UI (e.g. plan toggle).
    expect(calls).toContainEqual(expect.objectContaining({
      type: "session_update",
      session: expect.objectContaining({ permissionMode: "plan" }),
    }));
  });

  it("handleCLIMessage: system.status does NOT broadcast session_update when permissionMode unchanged", async () => {
    // Pre-set the session to "default" mode, then send a status with the same mode.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const statusMsg = JSON.stringify({
      type: "system",
      subtype: "status",
      status: "idle",
      permissionMode: "default",
      uuid: "uuid-3",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, statusMsg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    // Should NOT have a session_update for permissionMode since it didn't change.
    const permUpdates = calls.filter(
      (c: Record<string, unknown>) => c.type === "session_update" && (c.session as Record<string, unknown>)?.permissionMode,
    );
    expect(permUpdates).toHaveLength(0);
  });

  it("handleCLIMessage: system.status broadcasts session_update on plan→default (ExitPlanMode scenario)", async () => {
    // Regression test for the exact bug: after ExitPlanMode approval, the CLI
    // sends system.status with permissionMode:"default" but the browser was
    // never notified, leaving the plan toggle stuck.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    // First put the session into plan mode
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "status", status: "idle",
      permissionMode: "plan", uuid: "uuid-plan", session_id: "s1",
    }));
    expect(bridge.getSession("s1")!.state.permissionMode).toBe("plan");
    browser.send.mockClear();

    // CLI exits plan mode (ExitPlanMode scenario)
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "status", status: "idle",
      permissionMode: "default", uuid: "uuid-exit-plan", session_id: "s1",
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({
      type: "session_update",
      session: expect.objectContaining({ permissionMode: "default" }),
    }));
    expect(bridge.getSession("s1")!.state.permissionMode).toBe("default");
  });

  it("handleCLIMessage: forwards compact_boundary as system_event and persists it", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system",
      subtype: "compact_boundary",
      compact_metadata: { trigger: "auto", pre_tokens: 4096 },
      uuid: "uuid-compact",
      session_id: "s1",
    }));

    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(1);
    expect(session.messageHistory[0]).toMatchObject({
      type: "system_event",
      event: {
        subtype: "compact_boundary",
      },
    });

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const forwarded = calls.find((c: any) => c.type === "system_event");
    expect(forwarded).toBeDefined();
    expect(forwarded.event.subtype).toBe("compact_boundary");
  });

  it("handleCLIMessage: forwards hook_progress as system_event without persisting history", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system",
      subtype: "hook_progress",
      hook_id: "hk-1",
      hook_name: "lint",
      hook_event: "post_tool_use",
      stdout: "running",
      stderr: "",
      output: "running",
      uuid: "uuid-hook-progress",
      session_id: "s1",
    }));

    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(0);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const forwarded = calls.find((c: any) => c.type === "system_event");
    expect(forwarded).toBeDefined();
    expect(forwarded.event.subtype).toBe("hook_progress");
  });

  it("handleCLIClose: disconnects backendAdapter and broadcasts cli_disconnected", () => {
    vi.useFakeTimers();
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleCLIClose(cli);

    const session = bridge.getSession("s1")!;
    expect(session.backendAdapter?.isConnected()).toBe(false);
    expect(bridge.isCliConnected("s1")).toBe(false);

    // Advance past disconnect debounce (15s)
    vi.advanceTimersByTime(16_000);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "cli_disconnected" }));
    vi.useRealTimers();
  });

  it("stdio disconnect: broadcasts cli_disconnected when the CLI process stdout closes", async () => {
    // Regression: in stdio bridge mode there is no CLI WebSocket, so
    // handleCLIClose never fires. The session's only disconnect signal is the
    // adapter onDisconnect (triggered when the child's stdout closes on process
    // exit). Without handling it, the browser never receives cli_disconnected
    // and the Reconnect button never appears until a server restart + refresh.
    vi.useFakeTimers();
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const { proc, closeStdout } = makeStdioProc();
    bridge.handleCLIStdioReady("s1", proc);

    const session = bridge.getSession("s1")!;
    expect((session.backendAdapter as unknown as { isStdio(): boolean }).isStdio()).toBe(true);
    expect(session.backendAdapter?.isConnected()).toBe(true);

    // Simulate the CLI process exiting: stdout closes → stdio reader hits EOF →
    // adapter fires onDisconnect.
    closeStdout();
    await vi.advanceTimersByTimeAsync(0); // let the stdio reader observe EOF

    // Before the debounce elapses: no cli_disconnected broadcast yet.
    let calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: { type: string }) => c.type === "cli_disconnected")).toBeUndefined();

    // After the 15s debounce with no reconnect: cli_disconnected is broadcast.
    await vi.advanceTimersByTimeAsync(16_000);
    calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "cli_disconnected" }));

    vi.useRealTimers();
  });

  it("stdio disconnect: debounce cancelled when CLI reattaches via stdio (relaunch)", async () => {
    // A model/effort change relaunches the CLI: the old process exits (stdout
    // closes) but a new process attaches via handleCLIStdioReady within the
    // grace period. The pending disconnect must be cancelled so no spurious
    // cli_disconnected reaches the browser.
    vi.useFakeTimers();
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const first = makeStdioProc();
    bridge.handleCLIStdioReady("s1", first.proc);

    // Old process exits.
    first.closeStdout();
    await vi.advanceTimersByTimeAsync(0);

    // New process attaches before the debounce elapses (the relaunch).
    const second = makeStdioProc();
    bridge.handleCLIStdioReady("s1", second.proc);

    // Let the full debounce window pass.
    await vi.advanceTimersByTimeAsync(16_000);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: { type: string }) => c.type === "cli_disconnected")).toBeUndefined();
    expect(bridge.getSession("s1")!.backendAdapter?.isConnected()).toBe(true);

    vi.useRealTimers();
  });

  it("handleCLIClose: cancels pending permissions", async () => {
    vi.useFakeTimers();
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    // Simulate a pending permission request
    const controlReq = JSON.stringify({
      type: "control_request",
      request_id: "req-1",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "rm -rf /" },
        tool_use_id: "tu-1",
      },
    });
    await bridge.handleCLIMessage(cli, controlReq);
    browser.send.mockClear();

    bridge.handleCLIClose(cli);

    // Advance past disconnect debounce (15s)
    vi.advanceTimersByTime(16_000);

    const session = bridge.getSession("s1")!;
    expect(session.pendingPermissions.size).toBe(0);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const cancelMsg = calls.find((c: any) => c.type === "permission_cancelled");
    expect(cancelMsg).toBeDefined();
    expect(cancelMsg.request_id).toBe("req-1");
    vi.useRealTimers();
  });

  it("handleCLIClose: ignores stale socket close (new WS opened before old closed)", () => {
    const cli1 = makeCliSocket("s1");
    const cli2 = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli1, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    // CLI reconnects — new socket opens before old one closes
    bridge.handleCLIOpen(cli2, "s1");
    browser.send.mockClear();

    // Stale close event fires from cli1
    bridge.handleCLIClose(cli1);

    // backendAdapter should still be connected via cli2, not disconnected
    const session = bridge.getSession("s1")!;
    expect(session.backendAdapter).not.toBeNull();
    expect(session.backendAdapter?.isConnected()).toBe(true);
    expect(bridge.isCliConnected("s1")).toBe(true);

    // No cli_disconnected should be broadcast
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: any) => c.type === "cli_disconnected")).toBeUndefined();
  });

  it("handleCLIClose: debounces disconnect notification", () => {
    vi.useFakeTimers();
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleCLIClose(cli);

    // Immediately after close: no cli_disconnected broadcast yet
    const immediateCalls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(immediateCalls.find((c: any) => c.type === "cli_disconnected")).toBeUndefined();

    // After debounce period: cli_disconnected should be broadcast
    vi.advanceTimersByTime(16_000);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "cli_disconnected" }));

    vi.useRealTimers();
  });

  it("handleCLIClose: debounce cancelled by reconnect", () => {
    vi.useFakeTimers();
    const cli1 = makeCliSocket("s1");
    const cli2 = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli1, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    // CLI disconnects
    bridge.handleCLIClose(cli1);

    // CLI reconnects within debounce window
    vi.advanceTimersByTime(5_000);
    bridge.handleCLIOpen(cli2, "s1");
    browser.send.mockClear();

    // Debounce timer fires — should NOT broadcast disconnect
    vi.advanceTimersByTime(16_000);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: any) => c.type === "cli_disconnected")).toBeUndefined();
    expect(bridge.isCliConnected("s1")).toBe(true);

    vi.useRealTimers();
  });

  it("Codex adapter disconnect: uses debounce and broadcasts cli_disconnected only after 5s", () => {
    vi.useFakeTimers();
    const session = bridge.getOrCreateSession("s1", "codex");
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    // Create a mock Codex adapter and capture the onDisconnect callback
    let disconnectCb: (() => void) | undefined;
    const adapter = {
      isConnected: () => false,
      send: () => true,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: (cb: () => void) => { disconnectCb = cb; },
      onInitError: () => {},
    };

    bridge.attachBackendAdapter("s1", adapter as any, "codex");
    browser.send.mockClear();

    // Trigger disconnect
    disconnectCb!();

    // Immediately after disconnect: should transition to "reconnecting" but NOT broadcast cli_disconnected yet
    expect(session.stateMachine.phase).toBe("reconnecting");
    const immediateCalls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(immediateCalls.find((c: any) => c.type === "cli_disconnected")).toBeUndefined();
    // session_phase: reconnecting should be broadcast (sets cliReconnecting=true on frontend)
    expect(immediateCalls).toContainEqual(expect.objectContaining({ type: "session_phase", phase: "reconnecting" }));

    // After 5s debounce: cli_disconnected should be broadcast
    vi.advanceTimersByTime(5_000);
    const laterCalls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(laterCalls).toContainEqual(expect.objectContaining({ type: "cli_disconnected" }));

    vi.useRealTimers();
  });

  it("Codex adapter disconnect: debounce is cancelled when new adapter attaches", () => {
    vi.useFakeTimers();
    bridge.getOrCreateSession("s1", "codex");
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    let disconnectCb: (() => void) | undefined;
    const adapter1 = {
      isConnected: () => false,
      send: () => true,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: (cb: () => void) => { disconnectCb = cb; },
      onInitError: () => {},
    };

    bridge.attachBackendAdapter("s1", adapter1 as any, "codex");
    browser.send.mockClear();

    // Trigger disconnect
    disconnectCb!();

    // Advance 2s (before debounce fires)
    vi.advanceTimersByTime(2_000);

    // Attach a new adapter (simulating relaunch)
    const adapter2 = {
      isConnected: () => true,
      send: () => true,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: () => {},
      onInitError: () => {},
    };
    bridge.attachBackendAdapter("s1", adapter2 as any, "codex");
    browser.send.mockClear();

    // Advance past the original debounce time
    vi.advanceTimersByTime(5_000);

    // cli_disconnected should NOT have been broadcast (debounce was cancelled)
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: any) => c.type === "cli_disconnected")).toBeUndefined();

    vi.useRealTimers();
  });

  it("Codex adapter disconnect: does NOT auto-emit session:relaunch-needed", () => {
    // Auto-relaunch on disconnect was removed to fix a mass-relaunch bug
    // where 20+ idle CLI processes would respawn after a server restart and
    // exhaust system RAM. Sessions only relaunch via explicit user action
    // through POST /api/sessions/:id/relaunch.
    vi.useFakeTimers();
    bridge.getOrCreateSession("s1", "codex");

    let disconnectCb: (() => void) | undefined;
    const adapter = {
      isConnected: () => false,
      send: () => true,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: (cb: () => void) => { disconnectCb = cb; },
      onInitError: () => {},
    };

    const relaunchCb = vi.fn();
    const off = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchCb(sessionId));

    bridge.attachBackendAdapter("s1", adapter as any, "codex");

    // Trigger disconnect
    disconnectCb!();
    vi.advanceTimersByTime(5_000);

    expect(relaunchCb).not.toHaveBeenCalled();

    off();
    vi.useRealTimers();
  });
});

// ─── Browser handlers ────────────────────────────────────────────────────────

describe("Browser handlers", () => {
  it("handleBrowserOpen: adds to set and sends session_init", () => {
    bridge.getOrCreateSession("s1");
    const browser = makeBrowserSocket("s1");

    bridge.handleBrowserOpen(browser, "s1");

    const session = bridge.getSession("s1")!;
    expect(session.browserSockets.has(browser)).toBe(true);

    expect(browser.send).toHaveBeenCalled();
    const firstMsg = JSON.parse(browser.send.mock.calls[0][0]);
    expect(firstMsg.type).toBe("session_init");
    expect(firstMsg.session.session_id).toBe("s1");
  });

  it("handleBrowserOpen: refreshes git branch before sending session snapshot", () => {
    mockExecSync.mockImplementation((cmd: string) => {
      if (cmd.includes("--abbrev-ref HEAD")) return "feat/dynamic-branch\n";
      if (cmd.includes("--git-dir")) return ".git\n";
      if (cmd.includes("--show-toplevel")) return "/repo\n";
      if (cmd.includes("--left-right --count")) return "0\t0\n";
      throw new Error("unknown git cmd");
    });

    const session = bridge.getOrCreateSession("s1");
    session.state.cwd = "/repo";
    session.state.git_branch = "main";

    const gitInfoCb = vi.fn();
    companionBus.on("session:git-info-ready", ({ sessionId, cwd, branch }) => gitInfoCb(sessionId, cwd, branch));

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const firstMsg = JSON.parse(browser.send.mock.calls[0][0]);
    expect(firstMsg.type).toBe("session_init");
    expect(firstMsg.session.git_branch).toBe("feat/dynamic-branch");
    expect(gitInfoCb).toHaveBeenCalledWith("s1", "/repo", "feat/dynamic-branch");
  });

  it("handleBrowserOpen: replays message history", async () => {
    // First populate some history
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    const assistantMsg = JSON.stringify({
      type: "assistant",
      message: {
        id: "msg-1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "Hello!" }],
        stop_reason: null,
        usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "uuid-2",
      session_id: "s1",
    });
    await bridge.handleCLIMessage(cli, assistantMsg);

    // Now connect a new browser
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const historyMsg = calls.find((c: any) => c.type === "message_history");
    expect(historyMsg).toBeDefined();
    expect(historyMsg.messages).toHaveLength(1);
    expect(historyMsg.messages[0].type).toBe("assistant");
  });

  it("emits a refusal message to browsers when stop_reason is 'refusal'", async () => {
    // A refusal is an HTTP 200 with empty content; it must be surfaced as its
    // own message, not rendered as a blank assistant turn.
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "msg-r",
        type: "message",
        role: "assistant",
        model: "claude-fable-5",
        content: [],
        stop_reason: "refusal",
        stop_details: { type: "refusal", category: "cyber", explanation: "Declined." },
        usage: { input_tokens: 1, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "uuid-r",
      session_id: "s1",
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const refusal = calls.find((c: any) => c.type === "refusal");
    expect(refusal).toBeDefined();
    expect(refusal.category).toBe("cyber");
    expect(refusal.explanation).toBe("Declined.");
    expect(refusal.model).toBe("claude-fable-5");
    // Server send time, so the chat can show when the refusal happened.
    expect(typeof refusal.timestamp).toBe("number");
    expect(refusal.timestamp).toBeGreaterThan(0);
    // The assistant frame itself also reaches the browser with a timestamp.
    const assistant = calls.find((c: any) => c.type === "assistant");
    expect(typeof assistant.timestamp).toBe("number");
  });

  // Messages injected server-side (Telegram bridge, cron, agents) go through
  // the same path as typed ones: stored and broadcast with a server timestamp,
  // so they show a send time in the chat on both backends.
  it("stamps injected user messages in history and on the wire", () => {
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    browser.send.mockClear();

    const before = Date.now();
    bridge.injectUserMessage("s1", "from telegram");

    const stored = bridge.getSession("s1")!.messageHistory.find((m) => m.type === "user_message") as
      { content: string; timestamp: number } | undefined;
    expect(stored?.content).toBe("from telegram");
    expect(stored!.timestamp).toBeGreaterThanOrEqual(before);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const sent = calls.find((c: any) => c.type === "user_message");
    expect(sent.timestamp).toBe(stored!.timestamp);
  });

  // The router MCP injects with its own id so it can later find its message
  // (and the answer after it) in the history: that id must become the
  // history entry's id instead of a generated "user-<ts>-<n>" one.
  it("injectUserMessage with clientMsgId uses it as the history id", () => {
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    bridge.injectUserMessage("s1", "from the router", undefined, { clientMsgId: "router-abc" });
    bridge.injectUserMessage("s1", "no id");

    const users = bridge.getSession("s1")!.messageHistory.filter((m) => m.type === "user_message") as
      { content: string; id?: string }[];
    expect(users.find((m) => m.content === "from the router")?.id).toBe("router-abc");
    expect(users.find((m) => m.content === "no id")?.id).toMatch(/^user-/);

    // An unknown session is not created by an injection (delivery creates it first).
    bridge.injectUserMessage("missing", "lost", undefined, { clientMsgId: "router-x" });
    expect(bridge.getSession("missing")).toBeUndefined();
  });

  // The router's "interrupt" tool needs a boolean: false when the bridge does
  // not know the session (nothing to stop), true after routing the same
  // interrupt the browser's Stop button sends to a connected CLI.
  it("injectInterrupt: false for an unknown session, routes an interrupt to a connected CLI", () => {
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    expect(bridge.injectInterrupt("missing")).toBe(false);
    expect(bridge.getSession("missing")).toBeUndefined();

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    cli.send.mockClear();

    expect(bridge.injectInterrupt("s1")).toBe(true);
    const sent = cli.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg.trim()));
    expect(sent.some((m: any) => m.type === "control_request" && m.request?.subtype === "interrupt")).toBe(true);
  });

  // A known session whose CLI is not connected must refuse the interrupt
  // (false) and queue nothing: a queued interrupt would be delivered by the
  // next relaunch into whatever turn runs then, stopping the wrong work.
  it("injectInterrupt: false for a known session with a disconnected CLI, nothing queued", () => {
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const session = bridge.getOrCreateSession("s1");
    expect(bridge.isCliConnected("s1")).toBe(false);

    expect(bridge.injectInterrupt("s1")).toBe(false);
    expect(session.pendingMessages).toEqual([]);

    // Same after a CLI that was connected has gone away.
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleCLIClose(cli);
    cli.send.mockClear();
    expect(bridge.isCliConnected("s1")).toBe(false);
    expect(bridge.injectInterrupt("s1")).toBe(false);
    expect(bridge.getSession("s1")!.pendingMessages).toEqual([]);
    expect(cli.send).not.toHaveBeenCalled();
  });

  it("does not emit a refusal for a normal assistant turn", async () => {
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "msg-ok",
        type: "message",
        role: "assistant",
        model: "claude-fable-5",
        content: [{ type: "text", text: "Sure!" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 2, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "uuid-ok",
      session_id: "s1",
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls.find((c: any) => c.type === "refusal")).toBeUndefined();
  });

  it("handleBrowserOpen: sends pending permissions", async () => {
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // Create a pending permission
    const controlReq = JSON.stringify({
      type: "control_request",
      request_id: "req-1",
      request: {
        subtype: "can_use_tool",
        tool_name: "Edit",
        input: { file_path: "/test.ts" },
        tool_use_id: "tu-1",
      },
    });
    await bridge.handleCLIMessage(cli, controlReq);

    // Now connect a browser
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const permMsg = calls.find((c: any) => c.type === "permission_request");
    expect(permMsg).toBeDefined();
    expect(permMsg.request.tool_name).toBe("Edit");
    expect(permMsg.request.request_id).toBe("req-1");
  });

  it("handleBrowserOpen: sends cli_disconnected snapshot when phase is terminated", () => {
    // CHANGED: the liveness check is now the state machine, not
    // `!!session.backendAdapter` (a dead-but-attached adapter would look alive).
    // When a newly-connected browser joins a TERMINATED session, it receives a
    // per-socket cli_disconnected snapshot so it shows the Reconnect UI. No
    // auto-relaunch — the frontend opens a WS for every session on page load,
    // which would respawn every CLI and exhaust RAM.
    const relaunchCb = vi.fn();
    const off = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchCb(sessionId));

    const session = bridge.getOrCreateSession("s1");
    // Drive the session to "terminated" (starting → initializing → reconnecting
    // → terminated is a valid path).
    session.stateMachine.transition("initializing", "test");
    session.stateMachine.transition("terminated", "test");

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    expect(relaunchCb).not.toHaveBeenCalled();

    // Browser is told the CLI is gone so it can show the Reconnect UI.
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const disconnectedMsg = calls.find((c: any) => c.type === "cli_disconnected");
    expect(disconnectedMsg).toBeDefined();

    off();
  });

  it("handleBrowserOpen: does NOT send cli_disconnected when phase is not terminated", () => {
    // A session that is still starting/initializing/ready must NOT trigger the
    // Reconnect UI on browser connect — only "terminated" does.
    const session = bridge.getOrCreateSession("s1");
    expect(session.stateMachine.phase).toBe("starting");

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const disconnectedMsg = calls.find((c: any) => c.type === "cli_disconnected");
    expect(disconnectedMsg).toBeUndefined();
  });

  it("handleBrowserOpen: does NOT relaunch when Codex adapter is attached but still initializing", () => {
    const relaunchCb = vi.fn();
    companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchCb(sessionId));

    const session = bridge.getOrCreateSession("s1", "codex");
    session.backendAdapter = { isConnected: () => false, send: () => false, disconnect: async () => {}, onBrowserMessage: () => {}, onSessionMeta: () => {}, onDisconnect: () => {} } as any;

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    expect(relaunchCb).not.toHaveBeenCalled();

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const disconnectedMsg = calls.find((c: any) => c.type === "cli_disconnected");
    expect(disconnectedMsg).toBeUndefined();
  });

  it("handleBrowserClose: removes from set", () => {
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    expect(bridge.getSession("s1")!.browserSockets.has(browser)).toBe(true);

    bridge.handleBrowserClose(browser);
    expect(bridge.getSession("s1")!.browserSockets.has(browser)).toBe(false);
  });

  it("session_subscribe: replays buffered sequenced events after last_seq", async () => {
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // Generate replayable events while no browser is connected.
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "a" } },
      parent_tool_use_id: null,
      uuid: "u1",
      session_id: "s1",
    }));
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "b" } },
      parent_tool_use_id: null,
      uuid: "u2",
      session_id: "s1",
    }));

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    // Ask for replay after seq=2 (session_phase + cli_connected). The first
    // stream_event also flips the phase initializing→streaming (CLI output while
    // at rest = turn in flight), so the buffer holds that session_phase + both
    // stream events.
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 2,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const replay = calls.find((c: any) => c.type === "event_replay");
    expect(replay).toBeDefined();
    expect(replay.events).toHaveLength(3);
    expect(replay.events[0].seq).toBe(3);
    expect(replay.events[0].message.type).toBe("session_phase");
    expect(replay.events[0].message.phase).toBe("streaming");
    expect(replay.events[1].message.type).toBe("stream_event");
    expect(replay.events[2].message.type).toBe("stream_event");
  });

  it("session_subscribe: sends full message_history on first subscribe even without a replay gap", async () => {
    // A brand-new browser tab starts with last_seq=0 and needs the persisted
    // message history, including user messages that are never sequenced in the
    // event buffer. Without this bootstrap payload, Codex sessions can reopen
    // without their first user prompt in chat.
    const session = bridge.getOrCreateSession("s1", "codex");
    session.messageHistory.push({
      type: "user_message",
      id: "user-1",
      content: "first prompt",
      timestamp: 1000,
    });
    session.messageHistory.push({
      type: "assistant",
      message: {
        id: "assistant-1",
        type: "message",
        role: "assistant",
        model: "gpt-5.4",
        content: [{ type: "text", text: "reply" }],
        stop_reason: "end_turn",
        usage: {
          input_tokens: 1,
          output_tokens: 1,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
        },
      },
      parent_tool_use_id: null,
      timestamp: 2000,
    });
    session.eventBuffer.push({
      seq: 1,
      message: {
        type: "assistant",
        message: {
          id: "assistant-1",
          type: "message",
          role: "assistant",
          model: "gpt-5.4",
          content: [{ type: "text", text: "reply" }],
          stop_reason: "end_turn",
          usage: {
            input_tokens: 1,
            output_tokens: 1,
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: 0,
          },
        },
        parent_tool_use_id: null,
        timestamp: 2000,
      },
    });
    session.eventBuffer.push({
      seq: 2,
      message: {
        type: "stream_event",
        event: {
          type: "content_block_delta",
          delta: { type: "text_delta", text: "stream-only" },
        },
        parent_tool_use_id: null,
      },
    });
    session.nextEventSeq = 3;

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 0,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const historyMsg = calls.find((c: any) => c.type === "message_history");
    expect(historyMsg).toBeDefined();
    expect(historyMsg.messages).toHaveLength(2);
    expect(historyMsg.messages.some((m: any) => m.type === "user_message")).toBe(true);
    expect(historyMsg.messages.some((m: any) => m.type === "assistant")).toBe(true);

    const replayMsg = calls.find((c: any) => c.type === "event_replay");
    expect(replayMsg).toBeDefined();
    expect(replayMsg.events).toHaveLength(1);
    expect(replayMsg.events[0].message.type).toBe("stream_event");
  });

  it("session_subscribe: falls back to message_history when last_seq is older than buffer window", async () => {
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // Populate history so fallback payload has content.
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "hist-1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "from history" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "hist-u1",
      session_id: "s1",
    }));

    // Generate several stream events, then trim the first one from in-memory buffer.
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "1" } },
      parent_tool_use_id: null,
      uuid: "se-u1",
      session_id: "s1",
    }));
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "2" } },
      parent_tool_use_id: null,
      uuid: "se-u2",
      session_id: "s1",
    }));
    const session = bridge.getSession("s1")!;
    session.eventBuffer.shift();
    session.eventBuffer.shift(); // force earliest seq high enough to create a gap for last_seq=1

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 1,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const historyMsg = calls.find((c: any) => c.type === "message_history");
    expect(historyMsg).toBeDefined();
    expect(historyMsg.messages.some((m: any) => m.type === "assistant")).toBe(true);
    const replayMsg = calls.find((c: any) => c.type === "event_replay");
    expect(replayMsg).toBeDefined();
    expect(replayMsg.events.some((e: any) => e.message.type === "stream_event")).toBe(true);
  });

  it("session_subscribe: sends ground-truth status_change=idle after event_replay when last history is result", async () => {
    // When the CLI finished (result in messageHistory), the server should send
    // a status_change after event_replay so the browser clears stale "running" state.
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // Simulate a completed turn: assistant → result in history
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "a1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "hello" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "u1",
      session_id: "s1",
    }));
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      is_error: false,
      total_cost_usd: 0.01,
      num_turns: 1,
      session_id: "s1",
    }));

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 0,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    // Last message should be a status_change with idle
    const statusMsg = calls.filter((c: any) => c.type === "status_change");
    expect(statusMsg.length).toBeGreaterThanOrEqual(1);
    const lastStatus = statusMsg[statusMsg.length - 1];
    expect(lastStatus.status).toBe("idle");
  });

  it("session_subscribe: sends ground-truth status_change=running after event_replay when last history is assistant", async () => {
    // When the CLI is mid-turn (assistant in messageHistory but no result yet),
    // the ground-truth status should be "running".
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "a1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "working on it" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "u1",
      session_id: "s1",
    }));

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 0,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const statusMsg = calls.filter((c: any) => c.type === "status_change");
    expect(statusMsg.length).toBeGreaterThanOrEqual(1);
    const lastStatus = statusMsg[statusMsg.length - 1];
    expect(lastStatus.status).toBe("running");
  });

  it("session_subscribe: sends status_change=idle in gap path when session completed", async () => {
    // Even when falling back to message_history + transient replay,
    // a trailing status_change should correct stale state.
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "a1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "done" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "u1",
      session_id: "s1",
    }));
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      is_error: false,
      total_cost_usd: 0.01,
      num_turns: 1,
      session_id: "s1",
    }));
    // Add a stream event and then force a gap by trimming the buffer
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "x" } },
      parent_tool_use_id: null,
      uuid: "se1",
      session_id: "s1",
    }));
    const session = bridge.getSession("s1")!;
    session.eventBuffer.shift(); // force a gap

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_subscribe",
      last_seq: 1,
    }));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const statusMsg = calls.filter((c: any) => c.type === "status_change");
    expect(statusMsg.length).toBeGreaterThanOrEqual(1);
    expect(statusMsg[statusMsg.length - 1].status).toBe("idle");
  });

  it("session_ack: updates lastAckSeq for the session", () => {
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "session_ack",
      last_seq: 42,
    }));

    const session = bridge.getSession("s1")!;
    expect(session.lastAckSeq).toBe(42);
  });
});

// ─── CLI message routing ─────────────────────────────────────────────────────

describe("CLI message routing", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();
  });

  it("assistant: stores in history and broadcasts", async () => {
    const msg = JSON.stringify({
      type: "assistant",
      message: {
        id: "msg-1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "Hello world!" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "uuid-3",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(1);
    expect(session.messageHistory[0].type).toBe("assistant");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const assistantBroadcast = calls.find((c: any) => c.type === "assistant");
    expect(assistantBroadcast).toBeDefined();
    expect(assistantBroadcast.message.content[0].text).toBe("Hello world!");
    expect(assistantBroadcast.parent_tool_use_id).toBeNull();
  });

  it("result: updates cost/turns/context% and stores + broadcasts", async () => {
    const msg = JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "Done!",
      duration_ms: 5000,
      duration_api_ms: 4000,
      num_turns: 3,
      total_cost_usd: 0.05,
      stop_reason: "end_turn",
      usage: { input_tokens: 500, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      total_lines_added: 42,
      total_lines_removed: 10,
      uuid: "uuid-4",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const state = bridge.getSession("s1")!.state;
    expect(state.total_cost_usd).toBe(0.05);
    expect(state.num_turns).toBe(3);
    expect(state.total_lines_added).toBe(42);
    expect(state.total_lines_removed).toBe(10);

    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(1);
    expect(session.messageHistory[0].type).toBe("result");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const resultBroadcast = calls.find((c: any) => c.type === "result");
    expect(resultBroadcast).toBeDefined();
    expect(resultBroadcast.data.total_cost_usd).toBe(0.05);
  });

  it("result: refreshes git branch and broadcasts session_update when branch changes", async () => {
    mockExecSync.mockImplementation((cmd: string) => {
      if (cmd.includes("--abbrev-ref HEAD")) return "feat/new-branch\n";
      if (cmd.includes("--git-dir")) return ".git\n";
      if (cmd.includes("--show-toplevel")) return "/test\n";
      if (cmd.includes("--left-right --count")) return "0\t1\n";
      throw new Error("unknown git cmd");
    });

    const session = bridge.getSession("s1")!;
    session.state.cwd = "/test";
    session.state.git_branch = "main";

    const msg = JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "Done!",
      duration_ms: 5000,
      duration_api_ms: 4000,
      num_turns: 1,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-refresh-git",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const updateMsg = calls.find((c: any) => c.type === "session_update");
    expect(updateMsg).toBeDefined();
    expect(updateMsg.session.git_branch).toBe("feat/new-branch");
    expect(updateMsg.session.git_ahead).toBe(1);
    expect(bridge.getSession("s1")!.state.git_branch).toBe("feat/new-branch");
  });

  it("result: computes context_used_percent from modelUsage", async () => {
    const msg = JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 5000,
      duration_api_ms: 4000,
      num_turns: 1,
      total_cost_usd: 0.02,
      stop_reason: "end_turn",
      usage: { input_tokens: 500, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      modelUsage: {
        "claude-sonnet-4-6": {
          inputTokens: 8000,
          outputTokens: 2000,
          cacheReadInputTokens: 0,
          cacheCreationInputTokens: 0,
          contextWindow: 200000,
          maxOutputTokens: 16384,
          costUSD: 0.02,
        },
      },
      uuid: "uuid-5",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const state = bridge.getSession("s1")!.state;
    // (8000 + 2000) / 200000 * 100 = 5
    expect(state.context_used_percent).toBe(5);
  });

  it("stream_event: broadcasts without storing", async () => {
    const msg = JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } },
      parent_tool_use_id: null,
      uuid: "uuid-6",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(0);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const streamEvent = calls.find((c: any) => c.type === "stream_event");
    expect(streamEvent).toBeDefined();
    expect(streamEvent.event.delta.text).toBe("hi");
    expect(streamEvent.parent_tool_use_id).toBeNull();
  });

  it("control_request (can_use_tool): adds to pending and broadcasts", async () => {
    const msg = JSON.stringify({
      type: "control_request",
      request_id: "req-42",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "ls -la" },
        description: "List files",
        tool_use_id: "tu-42",
        agent_id: "agent-1",
        permission_suggestions: [{ type: "addRules", rules: [{ toolName: "Bash" }], behavior: "allow", destination: "session" }],
      },
    });

    await bridge.handleCLIMessage(cli, msg);

    const session = bridge.getSession("s1")!;
    expect(session.pendingPermissions.size).toBe(1);
    const perm = session.pendingPermissions.get("req-42")!;
    expect(perm.tool_name).toBe("Bash");
    expect(perm.input).toEqual({ command: "ls -la" });
    expect(perm.description).toBe("List files");
    expect(perm.tool_use_id).toBe("tu-42");
    expect(perm.agent_id).toBe("agent-1");
    expect(perm.timestamp).toBeGreaterThan(0);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const permBroadcast = calls.find((c: any) => c.type === "permission_request");
    expect(permBroadcast).toBeDefined();
    expect(permBroadcast.request.request_id).toBe("req-42");
    expect(permBroadcast.request.tool_name).toBe("Bash");
  });

  it("tool_progress: broadcasts", async () => {
    const msg = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-10",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 3.5,
      uuid: "uuid-7",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const progressMsg = calls.find((c: any) => c.type === "tool_progress");
    expect(progressMsg).toBeDefined();
    expect(progressMsg.tool_use_id).toBe("tu-10");
    expect(progressMsg.tool_name).toBe("Bash");
    expect(progressMsg.elapsed_time_seconds).toBe(3.5);
  });

  it("tool_use_summary: broadcasts", async () => {
    const msg = JSON.stringify({
      type: "tool_use_summary",
      summary: "Ran bash command successfully",
      preceding_tool_use_ids: ["tu-10", "tu-11"],
      uuid: "uuid-8",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const summaryMsg = calls.find((c: any) => c.type === "tool_use_summary");
    expect(summaryMsg).toBeDefined();
    expect(summaryMsg.summary).toBe("Ran bash command successfully");
    expect(summaryMsg.tool_use_ids).toEqual(["tu-10", "tu-11"]);
  });

  it("keep_alive: silently consumed, no broadcast", async () => {
    const msg = JSON.stringify({ type: "keep_alive" });

    await bridge.handleCLIMessage(cli, msg);

    expect(browser.send).not.toHaveBeenCalled();
  });

  it("multi-line NDJSON: processes both lines", async () => {
    const line1 = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-a",
      tool_name: "Read",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1,
      uuid: "uuid-a",
      session_id: "s1",
    });
    const line2 = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-b",
      tool_name: "Edit",
      parent_tool_use_id: null,
      elapsed_time_seconds: 2,
      uuid: "uuid-b",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, line1 + "\n" + line2);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const progressMsgs = calls.filter((c: any) => c.type === "tool_progress");
    expect(progressMsgs).toHaveLength(2);
    expect(progressMsgs[0].tool_use_id).toBe("tu-a");
    expect(progressMsgs[1].tool_use_id).toBe("tu-b");
  });

  it("malformed JSON: skips gracefully without crashing", async () => {
    const validLine = JSON.stringify({ type: "keep_alive" });
    const raw = "not-valid-json\n" + validLine;

    // Should not throw (async — just await it directly)
    await bridge.handleCLIMessage(cli, raw);
    // Parse errors now surface as error messages to the browser,
    // but keep_alive is still silently consumed. Only the parse error
    // should reach the browser.
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const errorMsgs = calls.filter((c: any) => c.type === "error");
    expect(errorMsgs.length).toBe(1);
    expect(errorMsgs[0].message).toContain("parse_error");
    // No keep_alive should have been broadcast
    expect(calls.filter((c: any) => c.type === "keep_alive").length).toBe(0);
  });
});

// ─── Browser message routing ─────────────────────────────────────────────────

describe("Browser message routing", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();
    browser.send.mockClear();
  });

  it("user_message: sends NDJSON to CLI and stores in history", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "What is 2+2?",
    }));

    // Should have sent NDJSON to CLI
    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("user");
    expect(sent.message.role).toBe("user");
    expect(sent.message.content).toBe("What is 2+2?");

    // Should store in history
    const session = bridge.getSession("s1")!;
    expect(session.messageHistory).toHaveLength(1);
    expect(session.messageHistory[0].type).toBe("user_message");
    if (session.messageHistory[0].type === "user_message") {
      expect(session.messageHistory[0].content).toBe("What is 2+2?");
    }
  });

  // A side question is answered now or not at all: with the CLI down it is
  // not queued (nor does it relaunch the session); the browser gets the reason.
  it("side_question: answered with an error, not queued, when CLI not connected", () => {
    bridge.handleCLIClose(cli);
    browser.send.mockClear();
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "side_question", request_id: "sq1", question: "q?" }));
    const session = bridge.getSession("s1")!;
    expect(session.pendingMessages).toHaveLength(0);
    const sent = browser.send.mock.calls.map((c: unknown[]) => JSON.parse(String(c[0])));
    expect(sent).toContainEqual(expect.objectContaining({ type: "side_question_result", request_id: "sq1", error: expect.stringContaining("not running") }));
  });

  // With the CLI up it goes to the backend as a control request (never into the history).
  it("side_question: forwarded to the CLI and kept out of the history", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "side_question", request_id: "sq2", question: "q?" }));
    const sent = JSON.parse((cli.send.mock.calls.at(-1)![0] as string).trim());
    expect(sent).toMatchObject({ type: "control_request", request: { subtype: "side_question", question: "q?" } });
    expect(bridge.getSession("s1")!.messageHistory).toHaveLength(0);
  });

  // End to end through the bridge: an MCP elicitation from the CLI is always
  // answered. Default policy: accepted at once (Google's form → ALLOW_ONCE).
  // "ask" in GLOBAL: shown to the browser, answered by the user. An agent run
  // with "reject" in the domain: declined, never shown.
  it("elicitation: answered by policy, shown with ask, rejected for an agent run", () => {
    const el = (id: string) => JSON.stringify({ type: "control_request", request_id: id, request: {
      subtype: "elicitation", mcp_server_name: "acme-gdrive", message: "Allow?", mode: "form",
      requested_schema: { type: "object", properties: { approval_choice: { type: "string", enum: ["ALLOW_ONCE", "DENY_ONCE"] } }, required: ["approval_choice"] },
    } });
    const lastToCli = () => JSON.parse((cli.send.mock.calls.at(-1)![0] as string).trim());

    bridge.handleCLIMessage(cli, el("e1"));
    expect(lastToCli()).toEqual({ type: "control_response", response: { subtype: "success", request_id: "e1", response: { action: "accept", content: { approval_choice: "ALLOW_ONCE" } } } });

    mockRegistry.global = { slug: "global", mcp: {}, mcpElicitation: { "acme-gdrive": { interactive: "ask" } } };
    browser.send.mockClear();
    const sentBefore = cli.send.mock.calls.length;
    bridge.handleCLIMessage(cli, el("e2"));
    expect(cli.send.mock.calls.length).toBe(sentBefore);
    const shown = browser.send.mock.calls.map((c: unknown[]) => JSON.parse(String(c[0]))).find((m: { type: string }) => m.type === "elicitation_request");
    expect(shown.request).toMatchObject({ request_id: "e2", server_name: "acme-gdrive" });
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "elicitation_response", request_id: "e2", action: "decline" }));
    expect(lastToCli()).toEqual({ type: "control_response", response: { subtype: "success", request_id: "e2", response: { action: "decline" } } });

    bridge.setElicitationContext(() => ({ domain: "acme", unattended: true }));
    mockRegistry.domains.acme = { slug: "acme", mcp: {}, mcpElicitation: { "acme-gdrive": { agent: "reject" } } };
    browser.send.mockClear();
    bridge.handleCLIMessage(cli, el("e3"));
    expect(lastToCli()).toEqual({ type: "control_response", response: { subtype: "success", request_id: "e3", response: { action: "decline" } } });
    expect(browser.send.mock.calls.map((c: unknown[]) => JSON.parse(String(c[0])).type)).not.toContain("elicitation_request");
    mockRegistry.global = { slug: "global", mcp: {} };
    mockRegistry.domains = {};
  });

  it("user_message: queues when CLI not connected", () => {
    // Close CLI
    bridge.handleCLIClose(cli);
    browser.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "queued message",
    }));

    // Messages are now queued as BrowserOutgoingMessage JSON (not NDJSON)
    // and converted to backend format when flushed via adapter.send()
    const session = bridge.getSession("s1")!;
    expect(session.pendingMessages).toHaveLength(1);
    const queued = JSON.parse(session.pendingMessages[0]);
    expect(queued.type).toBe("user_message");
    expect(queued.content).toBe("queued message");
  });

  it("user_message: re-queues when backend send fails despite adapter connected", () => {
    const session = bridge.getSession("s1")!;
    session.backendAdapter = {
      isConnected: () => true,
      send: () => false,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: () => {},
    } as any;

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "retry this",
    }));

    expect(session.pendingMessages).toHaveLength(1);
    const queued = JSON.parse(session.pendingMessages[0]);
    expect(queued.type).toBe("user_message");
    expect(queued.content).toBe("retry this");
  });

  it("flushes bridge-queued messages once backend becomes connected", () => {
    const browser = makeBrowserSocket("codex-s1");
    bridge.handleBrowserOpen(browser, "codex-s1");

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "hello queued before connect",
    }));

    const session = bridge.getSession("codex-s1")!;
    expect(session.pendingMessages).toHaveLength(1);

    let connected = false;
    const send = vi.fn((msg: any) => connected);
    const adapter = {
      isConnected: () => connected,
      send,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: () => {},
      onInitError: () => {},
    };

    bridge.attachBackendAdapter("codex-s1", adapter as any, "codex");

    // Initial attach flush is attempted but backend still disconnected,
    // so the queued message must remain pending.
    expect(send).toHaveBeenCalledTimes(1);
    expect(session.pendingMessages).toHaveLength(1);

    connected = true;
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "mcp_get_status" }));

    // Queued user message flushes first, then current message is dispatched.
    expect(session.pendingMessages).toHaveLength(0);
    expect(send).toHaveBeenCalledTimes(3);
    const messageTypes = send.mock.calls.map(([msg]: [any]) => msg.type);
    expect(messageTypes).toEqual(["user_message", "user_message", "mcp_get_status"]);
  });

  // A launch that failed had already taken the queued message (a wake-up, a
  // Telegram message): it must reach the next launch, not disappear. And the
  // end of a replaced process is not an error of the session that goes on.
  it("delivers a message taken by a failed launch to the next one, without the old one's errors", () => {
    bridge.getOrCreateSession("codex-undelivered", "codex");
    const make = (connected: boolean) => {
      const on: { error?: (e: string, m: unknown[]) => void; message?: (m: any) => void } = {};
      const send = vi.fn(() => true);
      return { on, send, adapter: {
        isConnected: () => connected, send, disconnect: async () => {}, onBrowserMessage: (cb: any) => { on.message = cb; },
        onSessionMeta: () => {}, onDisconnect: () => {}, onInitError: (cb: any) => { on.error = cb; },
      } };
    };
    const session = bridge.getSession("codex-undelivered")!;
    const msg = { type: "user_message", content: "wake up" };
    const first = make(false);
    bridge.attachBackendAdapter("codex-undelivered", first.adapter as any, "codex");
    first.on.error!("locked", [msg]);
    expect(session.pendingMessages).toEqual([JSON.stringify(msg)]);

    const second = make(true);
    bridge.attachBackendAdapter("codex-undelivered", second.adapter as any, "codex");
    expect(second.send).toHaveBeenCalledWith(msg);
    expect(session.pendingMessages).toEqual([]);

    const ws = makeBrowserSocket("codex-undelivered");
    bridge.handleBrowserOpen(ws, "codex-undelivered");
    ws.send.mockClear();
    first.on.message!({ type: "error", message: "Transport closed" });
    first.on.error!("Transport closed", [{ type: "user_message", content: "late" }]);
    expect(ws.send.mock.calls.filter(([m]: any[]) => String(m).includes("Transport closed"))).toEqual([]);
    expect(second.send).toHaveBeenLastCalledWith({ type: "user_message", content: "late" });
  });

  // An orphan Codex that finished initializing a minute late pointed the session
  // at its own empty thread (2026-12-16). Only the attached adapter may do it.
  it("ignores session metadata from an adapter that was replaced", () => {
    bridge.getOrCreateSession("codex-replaced", "codex");
    const metas: ((meta: any) => void)[] = [];
    const makeAdapter = () => ({
      isConnected: () => true, send: () => true, disconnect: async () => {}, onBrowserMessage: () => {},
      onSessionMeta: (cb: (meta: any) => void) => { metas.push(cb); }, onDisconnect: () => {}, onInitError: () => {},
    });
    bridge.attachBackendAdapter("codex-replaced", makeAdapter() as any, "codex");
    bridge.attachBackendAdapter("codex-replaced", makeAdapter() as any, "codex");
    const received = vi.fn();
    companionBus.on("session:cli-id-received", received);
    metas[0]({ cliSessionId: "thr-orphan" });
    metas[1]({ cliSessionId: "thr-live" });
    companionBus.off("session:cli-id-received", received);
    expect(received.mock.calls.map(([e]) => e.cliSessionId)).toEqual(["thr-live"]);
  });

  it("flushes bridge-queued messages when codex session init marks the adapter connected", () => {
    const browser = makeBrowserSocket("codex-init-flush");
    bridge.handleBrowserOpen(browser, "codex-init-flush");

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "flush me after codex init",
    }));

    const session = bridge.getSession("codex-init-flush")!;
    expect(session.pendingMessages).toHaveLength(1);

    let onBrowserMessage: ((msg: any) => void) | undefined;
    let onSessionMeta: ((meta: any) => void) | undefined;
    const send = vi.fn(() => connected);
    let connected = false;
    const adapter = {
      isConnected: () => connected,
      send,
      disconnect: async () => {},
      onBrowserMessage: (cb: (msg: any) => void) => {
        onBrowserMessage = cb;
      },
      onSessionMeta: (cb: (meta: any) => void) => {
        onSessionMeta = cb;
      },
      onDisconnect: () => {},
      onInitError: () => {},
    };

    bridge.attachBackendAdapter("codex-init-flush", adapter as any, "codex");

    expect(send).toHaveBeenCalledTimes(1);
    expect(session.pendingMessages).toHaveLength(1);

    connected = true;
    onSessionMeta?.({
      cliSessionId: "thr-codex-init-flush",
      model: "gpt-5.4",
      cwd: "/test",
    });
    onBrowserMessage?.({
      type: "session_init",
      session: {
        session_id: "codex-init-flush",
        backend_type: "codex",
        model: "gpt-5.4",
        cwd: "/test",
        tools: [],
        permissionMode: "bypassPermissions",
        claude_code_version: "",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
    });

    expect(send).toHaveBeenCalledTimes(2);
    const flushedCall = (send.mock.calls as any[][])[1];
    const flushedArg = flushedCall?.[0];
    expect(flushedCall).toBeDefined();
    expect(flushedArg).toMatchObject({
      type: "user_message",
      content: "flush me after codex init",
    });
    expect(session.pendingMessages).toHaveLength(0);
  });

  it("preserves FIFO when queued flush is interrupted before sending current message", () => {
    const session = bridge.getSession("s1")!;
    session.pendingMessages.push(JSON.stringify({
      type: "user_message",
      content: "older queued",
    }));

    const send = vi.fn((msg: any) => {
      if (msg.type === "user_message" && msg.content === "older queued" && send.mock.calls.length === 1) {
        return false;
      }
      return true;
    });

    session.backendAdapter = {
      isConnected: () => true,
      send,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: () => {},
    } as any;

    // First dispatch tries to flush the older queued message, fails, and must
    // queue the current message instead of sending it out-of-order.
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "mcp_get_status" }));

    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0][0]).toMatchObject({ type: "user_message", content: "older queued" });
    expect(session.pendingMessages).toHaveLength(2);
    expect(JSON.parse(session.pendingMessages[0])).toMatchObject({ type: "user_message", content: "older queued" });
    expect(JSON.parse(session.pendingMessages[1])).toMatchObject({ type: "mcp_get_status" });
  });

  it("permission_response: does not re-queue when backend send fails", async () => {
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-no-requeue",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "echo hi" },
        tool_use_id: "tu-no-requeue",
      },
    }));

    const session = bridge.getSession("s1")!;
    const send = vi.fn(() => false);
    session.backendAdapter = {
      isConnected: () => true,
      send,
      disconnect: async () => {},
      onBrowserMessage: () => {},
      onSessionMeta: () => {},
      onDisconnect: () => {},
    } as any;

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-no-requeue",
      behavior: "allow",
    }));

    expect(send).toHaveBeenCalledTimes(1);
    expect(session.pendingPermissions.has("req-no-requeue")).toBe(false);
    expect(session.pendingMessages).toHaveLength(0);
  });

  it("user_message: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "user_message",
      content: "once only",
      client_msg_id: "client-msg-1",
    };

    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const session = bridge.getSession("s1")!;
    const userMessages = session.messageHistory.filter((m) => m.type === "user_message");
    expect(userMessages).toHaveLength(1);
  });

  it("user_message with images: builds content blocks", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "What's in this image?",
      images: [
        { media_type: "image/png", data: "base64data==" },
      ],
    }));

    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("user");
    expect(Array.isArray(sent.message.content)).toBe(true);
    expect(sent.message.content).toHaveLength(2);
    // First block should be the image
    expect(sent.message.content[0].type).toBe("image");
    expect(sent.message.content[0].source.type).toBe("base64");
    expect(sent.message.content[0].source.media_type).toBe("image/png");
    expect(sent.message.content[0].source.data).toBe("base64data==");
    // Second block should be the text
    expect(sent.message.content[1].type).toBe("text");
    expect(sent.message.content[1].text).toBe("What's in this image?");
  });

  // The file saved for the history is the one the model is told to read: one
  // copy on disk per attachment, whatever the backend.
  it("user_message with a non-image file: the CLI gets the saved file's path", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Apri questo",
      images: [{ media_type: "application/zip", data: "emlw", name: "p.zip" }],
    }));
    const sent = JSON.parse((cli.send.mock.calls.at(-1)![0] as string).trim());
    expect(sent.message.content.at(-1).text).toContain("`/uploads/s1/0-p.zip` (p.zip, application/zip, 3 byte)");
  });

  // The history keeps the attachments as saved files (paths, no base64), so a
  // reload or reconnect of the chat still shows them; text-only messages carry none.
  it("user_message with images: the history keeps them as saved files", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Look",
      images: [{ media_type: "image/jpeg", data: "abc=", name: "board.jpg" }],
    }));
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "No image" }));
    const users = bridge.getSession("s1")!.messageHistory.filter((m) => m.type === "user_message");
    expect(mockStoreAttachments).toHaveBeenCalledWith("s1", [{ media_type: "image/jpeg", data: "abc=", name: "board.jpg" }]);
    expect(users[0]).toMatchObject({ content: "Look", attachments: [{ path: "/uploads/s1/0-board.jpg", name: "board.jpg", media_type: "image/jpeg" }] });
    expect(JSON.stringify(users[0])).not.toContain("abc=");
    expect(users[1]).not.toHaveProperty("attachments");
  });

  it("permission_response allow: sends control_response to CLI", async () => {
    // First create a pending permission
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-allow",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "echo hi" },
        tool_use_id: "tu-allow",
      },
    }));
    cli.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-allow",
      behavior: "allow",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_response");
    expect(sent.response.subtype).toBe("success");
    expect(sent.response.request_id).toBe("req-allow");
    expect(sent.response.response.behavior).toBe("allow");
    expect(sent.response.response.updatedInput).toEqual({ command: "echo hi" });

    // Should remove from pending
    const session = bridge.getSession("s1")!;
    expect(session.pendingPermissions.has("req-allow")).toBe(false);
  });

  it("permission_response deny: sends deny response to CLI", async () => {
    // Create a pending permission
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-deny",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "rm -rf /" },
        tool_use_id: "tu-deny",
      },
    }));
    cli.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-deny",
      behavior: "deny",
      message: "Too dangerous",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_response");
    expect(sent.response.subtype).toBe("success");
    expect(sent.response.request_id).toBe("req-deny");
    expect(sent.response.response.behavior).toBe("deny");
    expect(sent.response.response.message).toBe("Too dangerous");

    // Should remove from pending
    const session = bridge.getSession("s1")!;
    expect(session.pendingPermissions.has("req-deny")).toBe(false);
  });

  it("permission_response: deduplicates repeated client_msg_id", async () => {
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-dedupe",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "echo hi" },
        tool_use_id: "tu-dedupe",
      },
    }));
    cli.send.mockClear();

    const payload = {
      type: "permission_response",
      request_id: "req-dedupe",
      behavior: "allow",
      client_msg_id: "perm-msg-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const session = bridge.getSession("s1")!;
    expect(session.pendingPermissions.has("req-dedupe")).toBe(false);
  });

  it("interrupt: sends control_request with interrupt subtype to CLI", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "interrupt",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request_id).toBe("test-uuid");
    expect(sent.request.subtype).toBe("interrupt");
  });

  it("interrupt: deduplicates repeated client_msg_id", () => {
    const payload = { type: "interrupt", client_msg_id: "ctrl-msg-1" };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));

    expect(cli.send).toHaveBeenCalledTimes(1);
  });

  it("set_model (claude): emits session:model-change and does NOT forward to CLI", () => {
    // The Claude CLI's `set_model` control_request silently no-ops in the
    // backend, so we intercept at the bridge level and emit a bus event for
    // the orchestrator to relaunch the CLI with --model. Forwarding to the
    // CLI is a wasted round-trip and the source of the user-visible bug
    // where the model selector "did nothing".
    const handler = vi.fn();
    const off = companionBus.on("session:model-change", handler);

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "set_model",
      model: "claude-opus-4-5-20250929",
    }));

    expect(cli.send).not.toHaveBeenCalled();
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith({
      sessionId: "s1",
      model: "claude-opus-4-5-20250929",
    });
    // Bridge optimistically updates session state and broadcasts to browsers
    // so other tabs see the new model immediately, before relaunch finishes.
    expect(bridge.getSession("s1")?.state.model).toBe("claude-opus-4-5-20250929");
    off();
  });

  it("set_effort (claude): changes effort in place on the CLI — no relaunch", () => {
    // Claude's CLI accepts effort at runtime (apply_flag_settings). Relaunching
    // for every effort change reconnected the session each time for nothing.
    const relaunch = vi.fn();
    const off = companionBus.on("session:effort-change", relaunch);

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "set_effort",
      effort: "max",
    }));

    expect(relaunch).not.toHaveBeenCalled();
    expect(cli.send).toHaveBeenCalledTimes(1);
    const sent = JSON.parse((cli.send.mock.calls[0][0] as string).trim());
    expect(sent.request).toEqual({ subtype: "apply_flag_settings", settings: { effortLevel: "max" } });
    off();
  });

  it("records a Claude effort the CLI confirmed, so the next launch keeps it", () => {
    const applied = vi.fn();
    const off = companionBus.on("session:effort-applied", applied);

    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "set_effort", effort: "max" }));
    const answer = (n: number, response: Record<string, unknown>) => {
      const req = JSON.parse((cli.send.mock.calls[n][0] as string).trim());
      bridge.handleCLIMessage(cli, JSON.stringify({
        type: "control_response",
        response: { subtype: "success", request_id: req.request_id, response },
      }));
    };
    answer(0, {});                                    // apply_flag_settings
    answer(1, { applied: { effort: "max" } });        // get_settings read-back

    expect(applied).toHaveBeenCalledWith({ sessionId: "s1", effort: "max" });
    expect(bridge.getSession("s1")?.state.effort).toBe("max");
    off();
  });

  it("set_permission_mode: sends control_request with set_permission_mode subtype to CLI", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "set_permission_mode",
      mode: "bypassPermissions",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request_id).toBe("test-uuid");
    expect(sent.request.subtype).toBe("set_permission_mode");
    expect(sent.request.mode).toBe("bypassPermissions");
  });

  it("set_model: deduplicates repeated client_msg_id", () => {
    // Even though set_model no longer forwards to the CLI, dedup still
    // matters because each call emits a bus event that triggers a CLI
    // relaunch. Replays from buggy clients must not cause double-relaunch.
    const handler = vi.fn();
    const off = companionBus.on("session:model-change", handler);
    const payload = {
      type: "set_model",
      model: "claude-opus-4-5-20250929",
      client_msg_id: "set-model-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    expect(handler).toHaveBeenCalledTimes(1);
    off();
  });

  it("set_permission_mode: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "set_permission_mode",
      mode: "plan",
      client_msg_id: "set-mode-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    expect(cli.send).toHaveBeenCalledTimes(1);
  });

  it("mcp_toggle: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "mcp_toggle",
      serverName: "my-mcp",
      enabled: true,
      client_msg_id: "mcp-msg-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));

    // 1 send for mcp_toggle control_request + delayed status refresh timer not run in this assertion window.
    expect(cli.send).toHaveBeenCalledTimes(1);
  });

  it("mcp_get_status: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "mcp_get_status",
      client_msg_id: "mcp-status-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    expect(cli.send).toHaveBeenCalledTimes(1);
  });

  it("mcp_reconnect: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "mcp_reconnect",
      serverName: "my-mcp",
      client_msg_id: "mcp-reconnect-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    expect(cli.send).toHaveBeenCalledTimes(1);
  });

  it("mcp_set_servers: deduplicates repeated client_msg_id", () => {
    const payload = {
      type: "mcp_set_servers",
      servers: {
        "server-a": {
          type: "stdio",
          command: "node",
          args: ["server.js"],
        },
      },
      client_msg_id: "mcp-set-servers-1",
    };
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    bridge.handleBrowserMessage(browser, JSON.stringify(payload));
    expect(cli.send).toHaveBeenCalledTimes(1);
  });
});

// ─── Persistence ─────────────────────────────────────────────────────────────

describe("Persistence", () => {
  it("restoreFromDisk: loads sessions from store", () => {
    // Save a session directly to the store
    store.saveSync({
      id: "persisted-1",
      state: {
        session_id: "persisted-1",
        model: "claude-sonnet-4-6",
        cwd: "/saved",
        tools: ["Bash"],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0.1,
        num_turns: 5,
        context_used_percent: 15,
        is_compacting: false,
        git_branch: "main",
        is_worktree: false,
        repo_root: "/saved",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [
        { type: "user_message", content: "Hello", timestamp: 1000 },
      ],
      pendingMessages: [],
      pendingPermissions: [],
      processedClientMessageIds: ["restored-client-1"],
    });

    const count = bridge.restoreFromDisk();
    expect(count).toBe(1);

    const session = bridge.getSession("persisted-1");
    expect(session).toBeDefined();
    expect(session!.state.model).toBe("claude-sonnet-4-6");
    expect(session!.state.cwd).toBe("/saved");
    expect(session!.state.total_cost_usd).toBe(0.1);
    expect(session!.messageHistory).toHaveLength(1);
    expect(session!.backendAdapter).toBeNull();
    expect(session!.browserSockets.size).toBe(0);
    expect(session!.processedClientMessageIdSet.has("restored-client-1")).toBe(true);
  });

  it("restoreFromDisk: does not overwrite live sessions", () => {
    // Create a live session first
    const liveSession = bridge.getOrCreateSession("live-1");
    liveSession.state.model = "live-model";

    // Save a different version to disk
    store.saveSync({
      id: "live-1",
      state: {
        session_id: "live-1",
        model: "disk-model",
        cwd: "/disk",
        tools: [],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      pendingPermissions: [],
    });

    const count = bridge.restoreFromDisk();
    expect(count).toBe(0);

    // Should still have the live model
    const session = bridge.getSession("live-1")!;
    expect(session.state.model).toBe("live-model");
  });

  it("persistSession: called after state changes (via store.save)", async () => {
    mockExecSync.mockImplementation(() => {
      throw new Error("not a git repo");
    });

    const saveSpy = vi.spyOn(store, "save");

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    // system.init should trigger persist
    await bridge.handleCLIMessage(cli, makeInitMsg());
    expect(saveSpy).toHaveBeenCalled();

    const lastCall = saveSpy.mock.calls[saveSpy.mock.calls.length - 1][0];
    expect(lastCall.id).toBe("s1");
    expect(lastCall.state.model).toBe("claude-sonnet-4-6");

    saveSpy.mockClear();

    // assistant message should trigger persist
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: {
        id: "msg-1",
        type: "message",
        role: "assistant",
        model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "Test" }],
        stop_reason: "end_turn",
        usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      },
      parent_tool_use_id: null,
      uuid: "uuid-p1",
      session_id: "s1",
    }));
    expect(saveSpy).toHaveBeenCalled();

    saveSpy.mockClear();

    // result message should trigger persist
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 1000,
      duration_api_ms: 800,
      num_turns: 1,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-p2",
      session_id: "s1",
    }));
    expect(saveSpy).toHaveBeenCalled();

    saveSpy.mockClear();

    // control_request (can_use_tool) should trigger persist
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-persist",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "echo test" },
        tool_use_id: "tu-persist",
      },
    }));
    expect(saveSpy).toHaveBeenCalled();

    saveSpy.mockClear();

    // user message from browser should trigger persist
    const browserWs = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browserWs, "s1");
    bridge.handleBrowserMessage(browserWs, JSON.stringify({
      type: "user_message",
      content: "test persist",
    }));
    expect(saveSpy).toHaveBeenCalled();
  });
});

// ─── auth_status message routing ──────────────────────────────────────────────

describe("auth_status message routing", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();
  });

  it("broadcasts auth_status with isAuthenticating: true", async () => {
    const msg = JSON.stringify({
      type: "auth_status",
      isAuthenticating: true,
      output: ["Waiting for authentication..."],
      uuid: "uuid-auth-1",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const authMsg = calls.find((c: any) => c.type === "auth_status");
    expect(authMsg).toBeDefined();
    expect(authMsg.isAuthenticating).toBe(true);
    expect(authMsg.output).toEqual(["Waiting for authentication..."]);
    expect(authMsg.error).toBeUndefined();
  });

  it("broadcasts auth_status with isAuthenticating: false", async () => {
    const msg = JSON.stringify({
      type: "auth_status",
      isAuthenticating: false,
      output: ["Authentication complete"],
      uuid: "uuid-auth-2",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const authMsg = calls.find((c: any) => c.type === "auth_status");
    expect(authMsg).toBeDefined();
    expect(authMsg.isAuthenticating).toBe(false);
    expect(authMsg.output).toEqual(["Authentication complete"]);
  });

  it("broadcasts auth_status with error field", async () => {
    const msg = JSON.stringify({
      type: "auth_status",
      isAuthenticating: false,
      output: ["Failed to authenticate"],
      error: "Token expired",
      uuid: "uuid-auth-3",
      session_id: "s1",
    });

    await bridge.handleCLIMessage(cli, msg);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const authMsg = calls.find((c: any) => c.type === "auth_status");
    expect(authMsg).toBeDefined();
    expect(authMsg.isAuthenticating).toBe(false);
    expect(authMsg.error).toBe("Token expired");
    expect(authMsg.output).toEqual(["Failed to authenticate"]);
  });
});

// ─── permission_response with updated_permissions ─────────────────────────────

describe("permission_response with updated_permissions", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();
    browser.send.mockClear();
  });

  it("allow with updated_permissions forwards updatedPermissions in control_response", async () => {
    // Create pending permission
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-perm-update",
      request: {
        subtype: "can_use_tool",
        tool_name: "Bash",
        input: { command: "echo hello" },
        tool_use_id: "tu-perm-update",
      },
    }));
    cli.send.mockClear();

    const updatedPermissions = [
      { type: "addRules", rules: [{ toolName: "Bash", ruleContent: "echo *" }], behavior: "allow", destination: "session" },
    ];

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-perm-update",
      behavior: "allow",
      updated_permissions: updatedPermissions,
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_response");
    expect(sent.response.response.behavior).toBe("allow");
    expect(sent.response.response.updatedPermissions).toEqual(updatedPermissions);
  });

  it("allow without updated_permissions does not include updatedPermissions key", async () => {
    // Create pending permission
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-no-perm",
      request: {
        subtype: "can_use_tool",
        tool_name: "Read",
        input: { file_path: "/test.ts" },
        tool_use_id: "tu-no-perm",
      },
    }));
    cli.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-no-perm",
      behavior: "allow",
    }));

    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.response.response.updatedPermissions).toBeUndefined();
  });

  it("allow with empty updated_permissions does not include updatedPermissions key", async () => {
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_request",
      request_id: "req-empty-perm",
      request: {
        subtype: "can_use_tool",
        tool_name: "Read",
        input: { file_path: "/test.ts" },
        tool_use_id: "tu-empty-perm",
      },
    }));
    cli.send.mockClear();

    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "permission_response",
      request_id: "req-empty-perm",
      behavior: "allow",
      updated_permissions: [],
    }));

    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.response.response.updatedPermissions).toBeUndefined();
  });
});

// ─── Multiple browser sockets ─────────────────────────────────────────────────

describe("Multiple browser sockets", () => {
  it("broadcasts to ALL connected browsers", async () => {
    const cli = makeCliSocket("s1");
    const browser1 = makeBrowserSocket("s1");
    const browser2 = makeBrowserSocket("s1");
    const browser3 = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser1, "s1");
    bridge.handleBrowserOpen(browser2, "s1");
    bridge.handleBrowserOpen(browser3, "s1");
    browser1.send.mockClear();
    browser2.send.mockClear();
    browser3.send.mockClear();

    const msg = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-multi",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1.5,
      uuid: "uuid-multi",
      session_id: "s1",
    });
    await bridge.handleCLIMessage(cli, msg);

    // All three browsers should receive the broadcast
    for (const browser of [browser1, browser2, browser3]) {
      expect(browser.send).toHaveBeenCalledTimes(1);
      const sent = JSON.parse(browser.send.mock.calls[0][0]);
      expect(sent.type).toBe("tool_progress");
      expect(sent.tool_use_id).toBe("tu-multi");
    }
  });

  it("removes a browser whose send() throws, but others continue to receive", async () => {
    const cli = makeCliSocket("s1");
    const browser1 = makeBrowserSocket("s1");
    const browser2 = makeBrowserSocket("s1");
    const browser3 = makeBrowserSocket("s1");

    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser1, "s1");
    bridge.handleBrowserOpen(browser2, "s1");
    bridge.handleBrowserOpen(browser3, "s1");
    browser1.send.mockClear();
    browser2.send.mockClear();
    browser3.send.mockClear();

    // Make browser2's send throw
    browser2.send.mockImplementation(() => {
      throw new Error("WebSocket closed");
    });

    const msg = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-fail",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 2,
      uuid: "uuid-fail",
      session_id: "s1",
    });
    await bridge.handleCLIMessage(cli, msg);

    // browser1 and browser3 should have received the message
    expect(browser1.send).toHaveBeenCalledTimes(1);
    expect(browser3.send).toHaveBeenCalledTimes(1);

    // browser2 should have been removed from the set
    const session = bridge.getSession("s1")!;
    expect(session.browserSockets.has(browser2)).toBe(false);
    expect(session.browserSockets.has(browser1)).toBe(true);
    expect(session.browserSockets.has(browser3)).toBe(true);
    expect(session.browserSockets.size).toBe(2);
  });
});

// ─── handleCLIMessage with Buffer ─────────────────────────────────────────────

describe("handleCLIMessage with Buffer", () => {
  it("parses Buffer input correctly", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const jsonStr = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-buf",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1,
      uuid: "uuid-buf",
      session_id: "s1",
    });

    // Pass as Buffer instead of string
    await bridge.handleCLIMessage(cli, Buffer.from(jsonStr, "utf-8"));

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const progressMsg = calls.find((c: any) => c.type === "tool_progress");
    expect(progressMsg).toBeDefined();
    expect(progressMsg.tool_use_id).toBe("tu-buf");
    expect(progressMsg.tool_name).toBe("Bash");
  });

  it("handles multi-line NDJSON as Buffer", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    const line1 = JSON.stringify({ type: "keep_alive" });
    const line2 = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-buf2",
      tool_name: "Read",
      parent_tool_use_id: null,
      elapsed_time_seconds: 3,
      uuid: "uuid-buf2",
      session_id: "s1",
    });
    const ndjson = line1 + "\n" + line2;

    await bridge.handleCLIMessage(cli, Buffer.from(ndjson, "utf-8"));

    // keep_alive is silently consumed, only tool_progress should be broadcast
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toHaveLength(1);
    expect(calls[0].type).toBe("tool_progress");
    expect(calls[0].tool_use_id).toBe("tu-buf2");
  });
});

// ─── handleBrowserMessage with Buffer ─────────────────────────────────────────

describe("handleBrowserMessage with Buffer", () => {
  it("parses Buffer input and routes user_message correctly", () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    const msgStr = JSON.stringify({
      type: "user_message",
      content: "Hello from buffer",
    });

    bridge.handleBrowserMessage(browser, Buffer.from(msgStr, "utf-8"));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("user");
    expect(sent.message.content).toBe("Hello from buffer");
  });

  it("parses Buffer input and routes interrupt correctly", () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    const msgStr = JSON.stringify({ type: "interrupt" });
    bridge.handleBrowserMessage(browser, Buffer.from(msgStr, "utf-8"));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request.subtype).toBe("interrupt");
  });
});

// ─── handleBrowserMessage with malformed JSON ─────────────────────────────────

describe("handleBrowserMessage with malformed JSON", () => {
  it("does not throw on invalid JSON", async () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    expect(() => {
      bridge.handleBrowserMessage(browser, "this is not json {{{");
    }).not.toThrow();

    // CLI should not receive anything
    expect(cli.send).not.toHaveBeenCalled();
  });

  it("does not throw on empty string", () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    expect(() => {
      bridge.handleBrowserMessage(browser, "");
    }).not.toThrow();

    expect(cli.send).not.toHaveBeenCalled();
  });

  it("does not throw on truncated JSON", () => {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    expect(() => {
      bridge.handleBrowserMessage(browser, '{"type":"user_message","con');
    }).not.toThrow();

    expect(cli.send).not.toHaveBeenCalled();
  });
});

// ─── Empty NDJSON lines ───────────────────────────────────────────────────────

describe("Empty NDJSON lines", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();
  });

  it("skips empty lines between valid NDJSON", async () => {
    const validMsg = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-empty-lines",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1,
      uuid: "uuid-empty-lines",
      session_id: "s1",
    });

    // Empty lines, whitespace-only lines interspersed
    const raw = "\n\n" + validMsg + "\n\n   \n\t\n";
    await bridge.handleCLIMessage(cli, raw);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toHaveLength(1);
    expect(calls[0].type).toBe("tool_progress");
    expect(calls[0].tool_use_id).toBe("tu-empty-lines");
  });

  it("handles entirely empty/whitespace input without crashing", async () => {
    await bridge.handleCLIMessage(cli, "");
    await bridge.handleCLIMessage(cli, "\n\n\n");
    await bridge.handleCLIMessage(cli, "   \t  \n  ");
    expect(browser.send).not.toHaveBeenCalled();
  });

  it("processes valid lines around whitespace-only lines", async () => {
    const line1 = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-ws-1",
      tool_name: "Read",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1,
      uuid: "uuid-ws-1",
      session_id: "s1",
    });
    const line2 = JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-ws-2",
      tool_name: "Edit",
      parent_tool_use_id: null,
      elapsed_time_seconds: 2,
      uuid: "uuid-ws-2",
      session_id: "s1",
    });

    const raw = line1 + "\n   \n\n" + line2 + "\n";
    await bridge.handleCLIMessage(cli, raw);

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const progressMsgs = calls.filter((c: any) => c.type === "tool_progress");
    expect(progressMsgs).toHaveLength(2);
    expect(progressMsgs[0].tool_use_id).toBe("tu-ws-1");
    expect(progressMsgs[1].tool_use_id).toBe("tu-ws-2");
  });
});

// ─── Session not found scenarios ──────────────────────────────────────────────

describe("Session not found scenarios", () => {
  it("handleCLIMessage does nothing for unknown session", async () => {
    const cli = makeCliSocket("unknown-session");
    // Do NOT call handleCLIOpen — session does not exist in the bridge

    // Should not throw (async — just await it directly)
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "tool_progress",
      tool_use_id: "tu-unknown",
      tool_name: "Bash",
      parent_tool_use_id: null,
      elapsed_time_seconds: 1,
      uuid: "uuid-unknown",
      session_id: "unknown-session",
    }));

    // Session should not have been created
    expect(bridge.getSession("unknown-session")).toBeUndefined();
  });

  it("handleCLIClose does nothing for unknown session", () => {
    const cli = makeCliSocket("nonexistent");

    expect(() => {
      bridge.handleCLIClose(cli);
    }).not.toThrow();

    expect(bridge.getSession("nonexistent")).toBeUndefined();
  });

  it("handleBrowserClose does nothing for unknown session", () => {
    const browser = makeBrowserSocket("nonexistent");

    expect(() => {
      bridge.handleBrowserClose(browser);
    }).not.toThrow();

    expect(bridge.getSession("nonexistent")).toBeUndefined();
  });

  it("handleBrowserMessage does nothing for unknown session", () => {
    const browser = makeBrowserSocket("nonexistent");

    expect(() => {
      bridge.handleBrowserMessage(browser, JSON.stringify({
        type: "user_message",
        content: "hello",
      }));
    }).not.toThrow();

    expect(bridge.getSession("nonexistent")).toBeUndefined();
  });
});

// ─── Restore from disk with pendingPermissions ───────────────────────────────

describe("Restore from disk with pendingPermissions", () => {
  it("restores sessions with pending permissions as a Map", () => {
    const pendingPerms: [string, any][] = [
      ["req-restored-1", {
        request_id: "req-restored-1",
        tool_name: "Bash",
        input: { command: "rm -rf /tmp/test" },
        tool_use_id: "tu-restored-1",
        timestamp: 1700000000000,
      }],
      ["req-restored-2", {
        request_id: "req-restored-2",
        tool_name: "Edit",
        input: { file_path: "/test.ts" },
        description: "Edit file",
        tool_use_id: "tu-restored-2",
        agent_id: "agent-1",
        timestamp: 1700000001000,
      }],
    ];

    store.saveSync({
      id: "perm-session",
      state: {
        session_id: "perm-session",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: ["Bash", "Edit"],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      pendingPermissions: pendingPerms,
    });

    const count = bridge.restoreFromDisk();
    expect(count).toBe(1);

    const session = bridge.getSession("perm-session")!;
    expect(session.pendingPermissions).toBeInstanceOf(Map);
    expect(session.pendingPermissions.size).toBe(2);

    const perm1 = session.pendingPermissions.get("req-restored-1")!;
    expect(perm1.tool_name).toBe("Bash");
    expect(perm1.input).toEqual({ command: "rm -rf /tmp/test" });
    expect(perm1.tool_use_id).toBe("tu-restored-1");
    expect(perm1.timestamp).toBe(1700000000000);

    const perm2 = session.pendingPermissions.get("req-restored-2")!;
    expect(perm2.tool_name).toBe("Edit");
    expect(perm2.description).toBe("Edit file");
    expect(perm2.agent_id).toBe("agent-1");
  });

  it("restored pending permissions are sent to newly connected browsers", () => {
    store.saveSync({
      id: "perm-replay",
      state: {
        session_id: "perm-replay",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: ["Bash"],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      pendingPermissions: [
        ["req-replay", {
          request_id: "req-replay",
          tool_name: "Bash",
          input: { command: "echo test" },
          tool_use_id: "tu-replay",
          timestamp: 1700000000000,
        }],
      ],
    });

    bridge.restoreFromDisk();

    // Connect a CLI so we don't trigger relaunch
    const cli = makeCliSocket("perm-replay");
    bridge.handleCLIOpen(cli, "perm-replay");

    // Now connect a browser
    const browser = makeBrowserSocket("perm-replay");
    bridge.handleBrowserOpen(browser, "perm-replay");

    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const permMsg = calls.find((c: any) => c.type === "permission_request");
    expect(permMsg).toBeDefined();
    expect(permMsg.request.request_id).toBe("req-replay");
    expect(permMsg.request.tool_name).toBe("Bash");
    expect(permMsg.request.input).toEqual({ command: "echo test" });
  });

  it("restores sessions with empty pendingPermissions array", () => {
    store.saveSync({
      id: "empty-perms",
      state: {
        session_id: "empty-perms",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: [],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      pendingPermissions: [],
    });

    const count = bridge.restoreFromDisk();
    expect(count).toBe(1);

    const session = bridge.getSession("empty-perms")!;
    expect(session.pendingPermissions).toBeInstanceOf(Map);
    expect(session.pendingPermissions.size).toBe(0);
  });

  it("restores sessions with undefined pendingPermissions", () => {
    // Simulate a persisted session from an older version that lacks pendingPermissions
    store.saveSync({
      id: "no-perms-field",
      state: {
        session_id: "no-perms-field",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: [],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      // Cast to bypass TypeScript — simulating missing field from older persisted data
      pendingPermissions: undefined as any,
    });

    const count = bridge.restoreFromDisk();
    expect(count).toBe(1);

    const session = bridge.getSession("no-perms-field")!;
    expect(session.pendingPermissions).toBeInstanceOf(Map);
    expect(session.pendingPermissions.size).toBe(0);
  });
});

// ─── First turn callback ──────────────────────────────────────────────────────

describe("onFirstTurnCompletedCallback", () => {
  it("fires on first successful result regardless of num_turns", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    // Simulate a browser sending a user message
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Fix the login bug",
    }));

    // Simulate the result — num_turns is 5 because CLI auto-approved tool calls
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "Done",
      duration_ms: 1000,
      duration_api_ms: 800,
      num_turns: 5,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-first",
      session_id: "s1",
    }));

    expect(callback).toHaveBeenCalledWith("s1", "Fix the login bug");
  });

  it("does not fire on subsequent results for the same session", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "First message",
    }));

    // First result — triggers callback
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 1000,
      duration_api_ms: 800,
      num_turns: 3,
      total_cost_usd: 0.05,
      stop_reason: "end_turn",
      usage: { input_tokens: 500, output_tokens: 200, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-first",
      session_id: "s1",
    }));

    expect(callback).toHaveBeenCalledTimes(1);

    // Second user message + result — should NOT trigger callback again
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Second message",
    }));
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 1000,
      duration_api_ms: 800,
      num_turns: 6,
      total_cost_usd: 0.10,
      stop_reason: "end_turn",
      usage: { input_tokens: 800, output_tokens: 300, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-second",
      session_id: "s1",
    }));

    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("does not fire on error results", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Some request",
    }));

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      errors: ["Something went wrong"],
      duration_ms: 500,
      duration_api_ms: 400,
      num_turns: 1,
      total_cost_usd: 0.005,
      stop_reason: null,
      usage: { input_tokens: 50, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-err",
      session_id: "s1",
    }));

    expect(callback).not.toHaveBeenCalled();
  });

  it("fires after initial error result followed by a successful result", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Fix the bug",
    }));

    // First result is an error — should NOT trigger
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "error_during_execution",
      is_error: true,
      errors: ["Oops"],
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 1,
      total_cost_usd: 0.001,
      stop_reason: null,
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-err",
      session_id: "s1",
    }));
    expect(callback).not.toHaveBeenCalled();

    // Second result is success — should trigger since no successful result yet
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "Done",
      duration_ms: 500,
      duration_api_ms: 400,
      num_turns: 3,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 100, output_tokens: 50, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-ok",
      session_id: "s1",
    }));
    expect(callback).toHaveBeenCalledWith("s1", "Fix the bug");
    expect(callback).toHaveBeenCalledTimes(1);
  });

  it("does not fire when there is no user message in history", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());

    // Send result without any user message first
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      result: "Done",
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 1,
      total_cost_usd: 0.001,
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-1",
      session_id: "s1",
    }));

    expect(callback).not.toHaveBeenCalled();
  });

  it("fires independently for different sessions", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    // Setup session 1
    const cli1 = makeCliSocket("s1");
    bridge.handleCLIOpen(cli1, "s1");
    await bridge.handleCLIMessage(cli1, makeInitMsg());
    const browser1 = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser1, "s1");
    bridge.handleBrowserMessage(browser1, JSON.stringify({
      type: "user_message",
      content: "Message for s1",
    }));

    // Setup session 2
    const cli2 = makeCliSocket("s2");
    bridge.handleCLIOpen(cli2, "s2");
    await bridge.handleCLIMessage(cli2, makeInitMsg());
    const browser2 = makeBrowserSocket("s2");
    bridge.handleBrowserOpen(browser2, "s2");
    bridge.handleBrowserMessage(browser2, JSON.stringify({
      type: "user_message",
      content: "Message for s2",
    }));

    // Result for s1
    await bridge.handleCLIMessage(cli1, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 2,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 50, output_tokens: 25, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-s1",
      session_id: "s1",
    }));

    expect(callback).toHaveBeenCalledTimes(1);
    expect(callback).toHaveBeenCalledWith("s1", "Message for s1");

    // Result for s2 — should also fire (independent session)
    await bridge.handleCLIMessage(cli2, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 4,
      total_cost_usd: 0.02,
      stop_reason: "end_turn",
      usage: { input_tokens: 80, output_tokens: 40, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-s2",
      session_id: "s2",
    }));

    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenCalledWith("s2", "Message for s2");
  });

  it("cleans up auto-naming tracking when session is removed", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Hello",
    }));

    // First result triggers callback
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 1,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-1",
      session_id: "s1",
    }));
    expect(callback).toHaveBeenCalledTimes(1);

    // Remove and recreate the session
    bridge.removeSession("s1");
    const cli2 = makeCliSocket("s1");
    bridge.handleCLIOpen(cli2, "s1");
    await bridge.handleCLIMessage(cli2, makeInitMsg());
    const browser2 = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser2, "s1");
    bridge.handleBrowserMessage(browser2, JSON.stringify({
      type: "user_message",
      content: "Hello again",
    }));

    // Should fire again for the recreated session
    await bridge.handleCLIMessage(cli2, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 2,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-2",
      session_id: "s1",
    }));
    expect(callback).toHaveBeenCalledTimes(2);
    expect(callback).toHaveBeenLastCalledWith("s1", "Hello again");
  });

  it("cleans up auto-naming tracking when session is closed", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "First session",
    }));

    // Trigger callback
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 1,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-1",
      session_id: "s1",
    }));
    expect(callback).toHaveBeenCalledTimes(1);

    // Close session (should clean up tracking)
    bridge.closeSession("s1");

    // Recreate and verify callback fires again
    const cli2 = makeCliSocket("s1");
    bridge.handleCLIOpen(cli2, "s1");
    await bridge.handleCLIMessage(cli2, makeInitMsg());
    const browser2 = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser2, "s1");
    bridge.handleBrowserMessage(browser2, JSON.stringify({
      type: "user_message",
      content: "Second session",
    }));
    await bridge.handleCLIMessage(cli2, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 1,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-2",
      session_id: "s1",
    }));
    expect(callback).toHaveBeenCalledTimes(2);
  });

  it("does not fire for restored sessions with completed turns", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    // Persist a session with num_turns > 0 and a user message in history
    store.save({
      id: "restored-1",
      state: {
        session_id: "restored-1",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: [],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0.01,
        num_turns: 3,
        context_used_percent: 10,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [
        { type: "user_message" as const, content: "Build the app", timestamp: Date.now() },
      ],
      pendingMessages: [],
      pendingPermissions: [],
    });

    // Restore from disk — this should mark the session as auto-naming attempted
    bridge.restoreFromDisk();

    // CLI reconnects
    const cli = makeCliSocket("restored-1");
    bridge.handleCLIOpen(cli, "restored-1");

    // Another result comes in — should NOT trigger callback
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 200,
      duration_api_ms: 150,
      num_turns: 5,
      total_cost_usd: 0.02,
      stop_reason: "end_turn",
      usage: { input_tokens: 200, output_tokens: 100, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-restored",
      session_id: "restored-1",
    }));

    expect(callback).not.toHaveBeenCalled();
  });

  it("allows auto-naming for restored sessions with zero turns", async () => {
    const callback = vi.fn();
    companionBus.on("session:first-turn-completed", ({ sessionId, firstUserMessage }) => callback(sessionId, firstUserMessage));

    // Persist a session with num_turns === 0 (brand new, never completed a turn)
    store.save({
      id: "fresh-restored",
      state: {
        session_id: "fresh-restored",
        model: "claude-sonnet-4-6",
        cwd: "/test",
        tools: [],
        permissionMode: "default",
        claude_code_version: "1.0",
        mcp_servers: [],
        agents: [],
        slash_commands: [],
        skills: [],
        total_cost_usd: 0,
        num_turns: 0,
        context_used_percent: 0,
        is_compacting: false,
        git_branch: "",
        is_worktree: false,
        repo_root: "",
        git_ahead: 0,
        git_behind: 0,
        total_lines_added: 0,
        total_lines_removed: 0,
      },
      messageHistory: [],
      pendingMessages: [],
      pendingPermissions: [],
    });

    bridge.restoreFromDisk();

    // CLI connects and browser sends message
    const cli = makeCliSocket("fresh-restored");
    bridge.handleCLIOpen(cli, "fresh-restored");
    await bridge.handleCLIMessage(cli, makeInitMsg());
    const browser = makeBrowserSocket("fresh-restored");
    bridge.handleBrowserOpen(browser, "fresh-restored");
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Hello world",
    }));

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result",
      subtype: "success",
      is_error: false,
      duration_ms: 100,
      duration_api_ms: 50,
      num_turns: 2,
      total_cost_usd: 0.01,
      stop_reason: "end_turn",
      usage: { input_tokens: 50, output_tokens: 25, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-fresh",
      session_id: "fresh-restored",
    }));

    expect(callback).toHaveBeenCalledWith("fresh-restored", "Hello world");
  });
});

// ─── broadcastNameUpdate ──────────────────────────────────────────────────────

describe("broadcastNameUpdate", () => {
  it("sends session_name_update to connected browsers", () => {
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    const browser1 = makeBrowserSocket("s1");
    const browser2 = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser1, "s1");
    bridge.handleBrowserOpen(browser2, "s1");

    bridge.broadcastNameUpdate("s1", "Fix Auth Bug");

    const calls1 = browser1.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const calls2 = browser2.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls1).toContainEqual(expect.objectContaining({ type: "session_name_update", name: "Fix Auth Bug" }));
    expect(calls2).toContainEqual(expect.objectContaining({ type: "session_name_update", name: "Fix Auth Bug" }));
  });

  it("does nothing for unknown sessions", async () => {
    // Should not throw
    bridge.broadcastNameUpdate("nonexistent", "Name");
  });
});

// ─── MCP Control Messages ────────────────────────────────────────────────────

describe("MCP control messages", () => {
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(async () => {
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());
    cli.send.mockClear();
    browser.send.mockClear();
  });

  it("mcp_get_status: sends mcp_status control_request to CLI", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_get_status",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request_id).toBe("test-uuid");
    expect(sent.request.subtype).toBe("mcp_status");
  });

  it("mcp_toggle: sends mcp_toggle control_request to CLI", () => {
    // Use vi.useFakeTimers to prevent the delayed mcp_get_status
    vi.useFakeTimers();
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_toggle",
      serverName: "my-server",
      enabled: false,
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request.subtype).toBe("mcp_toggle");
    expect(sent.request.serverName).toBe("my-server");
    expect(sent.request.enabled).toBe(false);
    vi.useRealTimers();
  });

  it("mcp_reconnect: sends mcp_reconnect control_request to CLI", () => {
    vi.useFakeTimers();
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_reconnect",
      serverName: "failing-server",
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request.subtype).toBe("mcp_reconnect");
    expect(sent.request.serverName).toBe("failing-server");
    vi.useRealTimers();
  });

  it("control_response for mcp_status: broadcasts mcp_status to browsers", async () => {
    // Send mcp_get_status to create the pending request
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_get_status",
    }));
    browser.send.mockClear();

    // Simulate CLI responding with control_response
    const mockServers = [
      {
        name: "test-server",
        status: "connected",
        config: { type: "stdio", command: "node", args: ["server.js"] },
        scope: "project",
        tools: [{ name: "myTool" }],
      },
    ];

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: "test-uuid",
        response: { mcpServers: mockServers },
      },
    }));

    expect(browser.send).toHaveBeenCalledTimes(1);
    const browserMsg = JSON.parse(browser.send.mock.calls[0][0] as string);
    expect(browserMsg.type).toBe("mcp_status");
    expect(browserMsg.servers).toHaveLength(1);
    expect(browserMsg.servers[0].name).toBe("test-server");
    expect(browserMsg.servers[0].status).toBe("connected");
    expect(browserMsg.servers[0].tools).toHaveLength(1);
  });

  it("control_response with error: does not broadcast to browsers", async () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_get_status",
    }));
    browser.send.mockClear();

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_response",
      response: {
        subtype: "error",
        request_id: "test-uuid",
        error: "MCP not available",
      },
    }));

    // Should not broadcast anything
    expect(browser.send).not.toHaveBeenCalled();
  });

  it("control_response for unknown request_id: ignored silently", async () => {
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "control_response",
      response: {
        subtype: "success",
        request_id: "unknown-id",
        response: { mcpServers: [] },
      },
    }));

    // Should not throw and not send anything
    expect(browser.send).not.toHaveBeenCalled();
  });

  it("mcp_set_servers: sends mcp_set_servers control_request to CLI", () => {
    vi.useFakeTimers();
    const servers = {
      "my-notes": {
        type: "stdio" as const,
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-memory"],
      },
    };
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "mcp_set_servers",
      servers,
    }));

    expect(cli.send).toHaveBeenCalledTimes(1);
    const sentRaw = cli.send.mock.calls[0][0] as string;
    const sent = JSON.parse(sentRaw.trim());
    expect(sent.type).toBe("control_request");
    expect(sent.request.subtype).toBe("mcp_set_servers");
    expect(sent.request.servers).toEqual(servers);
    vi.useRealTimers();
  });
});

// ─── Per-session listener error handling ────────────────────────────────────

describe("per-session listener error handling", () => {
  it("catches and logs errors thrown by assistant message listeners", async () => {
    // A throwing listener registered on the event bus should not crash
    // the message pipeline or prevent persistSession from running.
    // The EventBus catches handler errors and logs them.
    const sessionId = "listener-error-session";
    const cli = makeCliSocket(sessionId);
    bridge.handleCLIOpen(cli, sessionId);
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket(sessionId);
    bridge.handleBrowserOpen(browser, sessionId);

    // Register a throwing listener via the event bus
    const throwingCb = () => { throw new Error("listener boom"); };
    companionBus.on("message:assistant", ({ sessionId: sid, message }) => {
      if (sid === sessionId) throwingCb();
    });

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Send an assistant message — should not throw
    const assistantMsg = JSON.stringify({
      type: "assistant",
      message: { id: "m1", type: "message", role: "assistant", content: [{ type: "text", text: "hi" }], model: "test", stop_reason: null, stop_sequence: null, usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
    });
    await bridge.handleCLIMessage(cli, assistantMsg);

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Handler error"),
      expect.any(Error),
    );

    spy.mockRestore();
  });

  it("catches and logs errors from async result listeners", async () => {
    // A sync-throwing result listener registered on the event bus should
    // have its error caught and logged, not become an unhandled exception.
    const sessionId = "async-listener-session";
    const cli = makeCliSocket(sessionId);
    bridge.handleCLIOpen(cli, sessionId);
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket(sessionId);
    bridge.handleBrowserOpen(browser, sessionId);

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Register a sync-throwing listener for result via the event bus
    const throwingCb = () => { throw new Error("result listener boom"); };
    companionBus.on("message:result", ({ sessionId: sid, message }) => {
      if (sid === sessionId) throwingCb();
    });

    // Send a result message
    const resultMsg = JSON.stringify({
      type: "result",
      data: { subtype: "success" },
      total_cost_usd: 0.01,
      num_turns: 1,
      is_error: false,
    });
    await bridge.handleCLIMessage(cli, resultMsg);

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Handler error"),
      expect.any(Error),
    );

    spy.mockRestore();
  });

  it("catches and logs errors thrown by stream event listeners", async () => {
    const sessionId = "stream-listener-error-session";
    const cli = makeCliSocket(sessionId);
    bridge.handleCLIOpen(cli, sessionId);
    await bridge.handleCLIMessage(cli, makeInitMsg());

    const browser = makeBrowserSocket(sessionId);
    bridge.handleBrowserOpen(browser, sessionId);

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    companionBus.on("message:stream_event", ({ sessionId: sid }) => {
      if (sid === sessionId) {
        throw new Error("stream listener boom");
      }
    });

    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } },
      parent_tool_use_id: null,
      uuid: "stream-listener-uuid-1",
      session_id: sessionId,
    }));

    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Handler error"),
      expect.any(Error),
    );

    spy.mockRestore();
  });
});

// ─── sendToCLI error handling ──────────────────────────────────────────────

describe("sendToCLI error path", () => {
  it("logs error when CLI socket send throws", async () => {
    // When the CLI socket's send() throws (e.g. socket already closed),
    // sendToCLI should catch the error and log it rather than crashing.
    const sessionId = "send-error-session";

    const cli = makeCliSocket(sessionId);
    bridge.handleCLIOpen(cli, sessionId);

    // Send a system.init to fully connect the session
    const initMsg = makeInitMsg();
    await bridge.handleCLIMessage(cli, initMsg);

    // Now make send() throw to simulate a broken socket
    cli.send.mockImplementation(() => {
      throw new Error("Socket is closed");
    });

    const spy = vi.spyOn(console, "error").mockImplementation(() => {});

    // Inject a user message which calls sendToCLI internally
    bridge.injectUserMessage(sessionId, "test message");

    // The error should be caught and logged, not thrown
    expect(spy).toHaveBeenCalledWith(
      expect.stringContaining("Failed to send to CLI"),
      expect.any(Error),
    );

    spy.mockRestore();
  });
});

// ─── CLI message deduplication (Bun.hash-based) ─────────────────────────────

describe("CLI message deduplication", () => {
  // The first CLI output frame after init also flips ready→streaming, which
  // broadcasts a session_phase. Dedup assertions care about forwarded CLI
  // frames only, so count everything except that phase notification.
  function forwarded(browser: { send: { mock: { calls: [string][] } } }) {
    return browser.send.mock.calls
      .map(([arg]) => JSON.parse(arg) as { type: string })
      .filter((m) => m.type !== "session_phase");
  }

  async function setupSession() {
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleCLIOpen(cli, "s1");
    await bridge.handleCLIMessage(cli, makeInitMsg());
    browser.send.mockClear();
    return { cli, browser };
  }

  it("filters duplicate assistant messages (same content replayed on reconnect)", async () => {
    const { cli, browser } = await setupSession();
    const msg = JSON.stringify({ type: "assistant", message: { content: "hello world" } });

    // First send — should forward to browser
    await bridge.handleCLIMessage(cli, msg);
    expect(forwarded(browser)).toHaveLength(1);

    // Same message again (simulates CLI replay on WS reconnect) — should be filtered
    browser.send.mockClear();
    await bridge.handleCLIMessage(cli, msg);
    expect(forwarded(browser)).toHaveLength(0);
  });

  it("forwards non-duplicate assistant messages normally", async () => {
    const { cli, browser } = await setupSession();
    const msg1 = JSON.stringify({ type: "assistant", message: { content: "first" } });
    const msg2 = JSON.stringify({ type: "assistant", message: { content: "second" } });

    await bridge.handleCLIMessage(cli, msg1);
    await bridge.handleCLIMessage(cli, msg2);

    expect(forwarded(browser)).toHaveLength(2);
  });

  it("evicts oldest hashes when window is exceeded", async () => {
    const { cli, browser } = await setupSession();

    // Send CLI_DEDUP_WINDOW + 1 unique messages to push the first one out
    const WINDOW = 2000; // matches WsBridge.CLI_DEDUP_WINDOW
    for (let i = 0; i <= WINDOW; i++) {
      await bridge.handleCLIMessage(
        cli,
        JSON.stringify({ type: "assistant", message: { content: `msg-${i}` } }),
      );
    }

    // The first message's hash should have been evicted — resending it should work
    browser.send.mockClear();
    const firstMsg = JSON.stringify({ type: "assistant", message: { content: "msg-0" } });
    await bridge.handleCLIMessage(cli, firstMsg);
    expect(browser.send).toHaveBeenCalledTimes(1);
  });

  it("deduplicates stream_event messages with the same uuid on reconnect replay", async () => {
    const { cli, browser } = await setupSession();
    const uuid = "cc6aeb12-1aad-4126-8ad2-03bad206e9fe";
    const msg = JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "thinking_delta", text: "thinking..." } },
      parent_tool_use_id: null,
      uuid,
      session_id: "test-cli-session",
    });

    // First send — should forward to browser
    await bridge.handleCLIMessage(cli, msg);
    expect(forwarded(browser)).toHaveLength(1);

    // Same uuid again (simulates CLI replay on WS reconnect) — should be filtered
    browser.send.mockClear();
    await bridge.handleCLIMessage(cli, msg);
    expect(forwarded(browser)).toHaveLength(0);
  });

  it("forwards stream_event messages without uuid (no dedup possible)", async () => {
    const { cli, browser } = await setupSession();
    // stream_event without uuid — cannot dedup, must forward
    const msg = JSON.stringify({
      type: "stream_event",
      event: { type: "content_block_delta", delta: { type: "text_delta", text: "hi" } },
      parent_tool_use_id: null,
    });

    await bridge.handleCLIMessage(cli, msg);
    await bridge.handleCLIMessage(cli, msg);

    // Both should be forwarded — no uuid means no dedup
    expect(forwarded(browser)).toHaveLength(2);
  });
});

// ─── Linear session ID mapping ──────────────────────────────────────────────

describe("Linear session ID mapping", () => {
  it("setLinearSessionId sets linearSessionId on session state", () => {
    // Create a session via getOrCreateSession, then call setLinearSessionId
    // and verify the linearSessionId is persisted on the session state.
    bridge.getOrCreateSession("s1");
    const saveSpy = vi.spyOn(store, "save");

    bridge.setLinearSessionId("s1", "linear-abc-123");

    const session = bridge.getSession("s1")!;
    expect(session.state.linearSessionId).toBe("linear-abc-123");

    // Verify persistSession was called (via store.save) to persist the change
    expect(saveSpy).toHaveBeenCalled();
    const lastCall = saveSpy.mock.calls[saveSpy.mock.calls.length - 1][0];
    expect(lastCall.id).toBe("s1");
    expect(lastCall.state.linearSessionId).toBe("linear-abc-123");
  });

  it("setLinearSessionId is a no-op when session does not exist", () => {
    // Calling setLinearSessionId with a non-existent sessionId should not
    // throw an error and should not create a new session.
    const saveSpy = vi.spyOn(store, "save");

    expect(() => {
      bridge.setLinearSessionId("nonexistent-session", "linear-xyz");
    }).not.toThrow();

    // No session should have been created
    expect(bridge.getSession("nonexistent-session")).toBeUndefined();

    // persistSession should NOT have been called since the session doesn't exist
    expect(saveSpy).not.toHaveBeenCalled();
  });

  it("getLinearSessionMappings returns sessions with linearSessionId", () => {
    // Create multiple sessions, set linearSessionId on some of them,
    // and verify only the sessions with a linearSessionId are returned.
    bridge.getOrCreateSession("s1");
    bridge.getOrCreateSession("s2");
    bridge.getOrCreateSession("s3");

    bridge.setLinearSessionId("s1", "linear-aaa");
    bridge.setLinearSessionId("s3", "linear-ccc");
    // s2 intentionally left without a linearSessionId

    const mappings = bridge.getLinearSessionMappings();

    expect(mappings).toHaveLength(2);
    expect(mappings).toEqual(
      expect.arrayContaining([
        { sessionId: "s1", linearSessionId: "linear-aaa" },
        { sessionId: "s3", linearSessionId: "linear-ccc" },
      ]),
    );

    // Verify s2 (which has no linearSessionId) is NOT included
    const s2Mapping = mappings.find((m) => m.sessionId === "s2");
    expect(s2Mapping).toBeUndefined();
  });

  it("getLinearSessionMappings returns empty array when no sessions have linearSessionId", () => {
    // Create sessions without setting any linearSessionId and verify
    // the method returns an empty array.
    bridge.getOrCreateSession("s1");
    bridge.getOrCreateSession("s2");

    const mappings = bridge.getLinearSessionMappings();

    expect(mappings).toEqual([]);
  });
});

// ─── Callback registration coverage ────────────────────────────────────────────

describe("diagnostics and callbacks", () => {
  it("getSessionMemoryStats returns memory stats for all sessions", () => {
    bridge.getOrCreateSession("diag-1");
    bridge.getOrCreateSession("diag-2");

    const stats = bridge.getSessionMemoryStats();
    expect(stats).toHaveLength(2);
    expect(stats[0].id).toBe("diag-1");
    expect(stats[0].browsers).toBe(0);
    expect(stats[0].historyLen).toBe(0);
    expect(stats[1].id).toBe("diag-2");
  });

  it("companionBus message:assistant: unsubscribe function removes the listener", async () => {
    // After event bus migration, per-session listeners are registered via
    // companionBus.on("message:assistant", ...) with a sessionId filter.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    const listener = vi.fn();
    const unsubscribe = companionBus.on("message:assistant", ({ sessionId, message }) => {
      if (sessionId === "s1") listener(message);
    });

    // Send an assistant message — listener should fire
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: { id: "m1", type: "message", role: "assistant", model: "claude", content: [], stop_reason: "end_turn", usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
      parent_tool_use_id: null,
      uuid: "uuid-unsub-1",
      session_id: "s1",
    }));
    expect(listener).toHaveBeenCalledTimes(1);

    // Unsubscribe and send another — listener should NOT fire again
    unsubscribe();
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "assistant",
      message: { id: "m2", type: "message", role: "assistant", model: "claude", content: [], stop_reason: "end_turn", usage: { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
      parent_tool_use_id: null,
      uuid: "uuid-unsub-2",
      session_id: "s1",
    }));
    expect(listener).toHaveBeenCalledTimes(1); // Still 1 — unsubscribed
  });

  it("companionBus message:result: unsubscribe function removes the listener", async () => {
    // After event bus migration, per-session listeners are registered via
    // companionBus.on("message:result", ...) with a sessionId filter.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    // First send a user message so onFirstTurnCompleted logic works
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message", content: "test",
    }));

    const listener = vi.fn();
    const unsubscribe = companionBus.on("message:result", ({ sessionId, message }) => {
      if (sessionId === "s1") listener(message);
    });

    // Send a result message — listener should fire
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result", subtype: "success", is_error: false,
      duration_ms: 100, duration_api_ms: 50, num_turns: 1,
      total_cost_usd: 0.01, stop_reason: "end_turn",
      usage: { input_tokens: 10, output_tokens: 5, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-result-unsub-1", session_id: "s1",
    }));
    expect(listener).toHaveBeenCalledTimes(1);

    // Unsubscribe and send another — listener should NOT fire again
    unsubscribe();
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "result", subtype: "success", is_error: false,
      duration_ms: 200, duration_api_ms: 100, num_turns: 2,
      total_cost_usd: 0.02, stop_reason: "end_turn",
      usage: { input_tokens: 20, output_tokens: 10, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 },
      uuid: "uuid-result-unsub-2", session_id: "s1",
    }));
    expect(listener).toHaveBeenCalledTimes(1); // Still 1 — unsubscribed
  });

  it("getCodexRateLimits returns null for unknown session", () => {
    // Covers the early-return path when session doesn't exist.
    expect(bridge.getCodexRateLimits("nonexistent")).toBeNull();
  });

  it("getCodexRateLimits returns null when no codex adapter", () => {
    // Covers the path where session exists but has no codex adapter.
    bridge.getOrCreateSession("no-adapter");
    expect(bridge.getCodexRateLimits("no-adapter")).toBeNull();
  });

  it("broadcastToSession is a no-op for unknown session", () => {
    // Covers the early-return path when session doesn't exist.
    expect(() => bridge.broadcastToSession("nonexistent", { type: "cli_connected" })).not.toThrow();
  });

  it("broadcastToSession sends to connected browsers", () => {
    // Covers the happy path: session exists and has browsers.
    const browser = makeBrowserSocket("bcast");
    bridge.getOrCreateSession("bcast");
    bridge.handleBrowserOpen(browser, "bcast");
    bridge.broadcastToSession("bcast", { type: "cli_connected" });
    expect(browser.send).toHaveBeenCalled();
  });

  it("setRecorder stores the recorder reference", () => {
    // Covers the setRecorder setter (line 165).
    const fakeRecorder = { start: vi.fn(), stop: vi.fn() } as any;
    bridge.setRecorder(fakeRecorder);
    expect((bridge as any).recorder).toBe(fakeRecorder);
  });
});

// ─── set_ai_validation browser message ──────────────────────────────────────

describe("set_ai_validation browser message", () => {
  it("updates AI validation settings and broadcasts session_update", () => {
    // When a browser sends set_ai_validation, the bridge should update the
    // session state and broadcast the new settings to all connected browsers.
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();

    bridge.handleBrowserMessage(
      browser,
      JSON.stringify({
        type: "set_ai_validation",
        aiValidationEnabled: true,
        aiValidationAutoApprove: true,
        aiValidationAutoDeny: false,
      }),
    );

    const session = bridge.getSession("s1")!;
    expect(session.state.aiValidationEnabled).toBe(true);
    expect(session.state.aiValidationAutoApprove).toBe(true);
    expect(session.state.aiValidationAutoDeny).toBe(false);

    // Should have broadcast session_update with the new AI validation settings
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    const updateMsg = calls.find((c: any) => c.type === "session_update");
    expect(updateMsg).toBeDefined();
    expect(updateMsg.session.aiValidationEnabled).toBe(true);
    expect(updateMsg.session.aiValidationAutoApprove).toBe(true);
    expect(updateMsg.session.aiValidationAutoDeny).toBe(false);
  });

  it("does not forward set_ai_validation to CLI backend", () => {
    // set_ai_validation is a bridge-level message that should never be
    // sent to the CLI. Verify the CLI socket does not receive it.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();

    bridge.handleBrowserMessage(
      browser,
      JSON.stringify({
        type: "set_ai_validation",
        aiValidationEnabled: true,
      }),
    );

    // CLI should not have received any messages after clearing
    const cliCalls = cli.send.mock.calls.map(([arg]: [string]) => arg);
    const aiMsg = cliCalls.find((s: string) => s.includes("set_ai_validation"));
    expect(aiMsg).toBeUndefined();
  });
});

// ─── notifyCliConnection dedupe & relaunch-on-send ───────────────────────────

describe("CLI connection notification (dedupe)", () => {
  it("does not broadcast a duplicate cli_connected", async () => {
    // notifyCliConnection dedupes on session.lastConnectionBroadcast, so two
    // connect edges in a row only produce one cli_connected.
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1"); // new adapter → cli_connected (1)
    // Simulate a redundant connect signal (e.g. WS reconnect of same adapter).
    bridge.handleCLIOpen(cli, "s1"); // same adapter → would re-notify, but deduped

    const connectedCount = browser.send.mock.calls
      .map(([arg]: [string]) => JSON.parse(arg))
      .filter((c: any) => c.type === "cli_connected").length;
    expect(connectedCount).toBe(1);
  });

  it("re-broadcasts on connected → disconnected → connected", async () => {
    // Dedupe must reset on the opposite edge so a genuine reconnect after a
    // disconnect is surfaced.
    vi.useFakeTimers();
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");

    const { proc, closeStdout } = makeStdioProc();
    bridge.handleCLIStdioReady("s1", proc); // connected (1)

    // Disconnect: stdout EOF → short stdio debounce → cli_disconnected.
    closeStdout();
    await vi.advanceTimersByTimeAsync(0);
    await vi.advanceTimersByTimeAsync(3000); // > STDIO_DISCONNECT_DEBOUNCE_MS

    // Reconnect with a fresh process → cli_connected again.
    const second = makeStdioProc();
    bridge.handleCLIStdioReady("s1", second.proc);

    const types = browser.send.mock.calls
      .map(([arg]: [string]) => JSON.parse(arg))
      .filter((c: any) => c.type === "cli_connected" || c.type === "cli_disconnected")
      .map((c: any) => c.type);
    expect(types).toEqual(["cli_connected", "cli_disconnected", "cli_connected"]);
    vi.useRealTimers();
  });
});

describe("Relaunch-on-send", () => {
  it("emits session:relaunch-needed when sending to a terminated session", () => {
    // A user_message to a dead (terminated) session enqueues the message AND
    // requests a --resume relaunch so the message is delivered post-init.
    const relaunchCb = vi.fn();
    companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchCb(sessionId));

    const session = bridge.getOrCreateSession("s1");
    session.stateMachine.transition("initializing", "test");
    session.stateMachine.transition("terminated", "test");

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "wake up" }));

    expect(relaunchCb).toHaveBeenCalledWith("s1");
    // Message must be queued (delivered after the relaunch finishes init).
    expect(session.pendingMessages.length).toBe(1);
    // UI hint: the session shows "reconnecting" while the relaunch is in flight.
    expect(session.stateMachine.phase).toBe("reconnecting");
  });

  it("does NOT emit relaunch-needed when the adapter is connected", () => {
    // Normal send path — backend is alive, no relaunch.
    const relaunchCb = vi.fn();
    companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchCb(sessionId));

    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "hi" }));

    expect(relaunchCb).not.toHaveBeenCalled();
  });
});

// ─── Idle kill watchdog ─────────────────────────────────────────────────────

describe("Idle kill watchdog", () => {
  // CHANGED (was browser-presence based): per the owner's policy the watchdog is
  // now ACTIVITY-based and browser-INDEPENDENT. It starts when the CLI connects
  // (not when the last browser leaves), measures idle from the most recent
  // activity on EITHER side (user OR CLI), and only kills when the session is at
  // rest (phase === "ready"). A focused-but-idle session is still killed to free
  // RAM. There is no auto-reconnect.
  //
  // Default threshold is 24h (COMPANION_IDLE_KILL_MINUTES unset in CI per the
  // task instructions). We drive the session to "ready" via system.init, then
  // advance fake time past the threshold.
  beforeEach(() => {
    vi.useFakeTimers();
    mockExecSync.mockImplementation(() => { throw new Error("not a git repo"); });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // Bring a session to phase === "ready" via CLI connect + system.init.
  async function makeReadySession(sessionId: string) {
    const cli = makeCliSocket(sessionId);
    bridge.handleCLIOpen(cli, sessionId);
    await bridge.handleCLIMessage(cli, makeInitMsg());
    const session = bridge.getSession(sessionId)!;
    expect(session.stateMachine.phase).toBe("ready");
    return { cli, session };
  }

  // ─── Regression: disconnected mid-turn must come back on its own ─────────
  // The CLI stdout can reach EOF while the process is still alive and its
  // launcher record still reads "connected" (observed 2026-09-23:
  // `cause=eof processAlive=true killed=false`). The session was then dead to
  // us but healthy to every liveness check, so nothing relaunched it and the
  // user had to click Reconnect and re-send the message.
  it("relaunches itself when the transport dies mid-turn", async () => {
    const relaunchNeeded = vi.fn();
    const off = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchNeeded(sessionId));

    const { cli, session } = await makeReadySession("s1");
    session.stateMachine.transition("streaming", "user_message");

    bridge.handleCLIClose(cli);
    await vi.advanceTimersByTimeAsync(16_000); // past the 15s disconnect debounce

    expect(session.stateMachine.phase).toBe("terminated");
    expect(relaunchNeeded).toHaveBeenCalledWith("s1");
    off();
  });

  it("leaves an idle session down so restarts do not respawn every CLI", async () => {
    const relaunchNeeded = vi.fn();
    const off = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchNeeded(sessionId));

    const { cli } = await makeReadySession("s1"); // at rest, nothing in flight

    bridge.handleCLIClose(cli);
    await vi.advanceTimersByTimeAsync(16_000);

    expect(relaunchNeeded).not.toHaveBeenCalled();
    off();
  });

  // The idle-kill stops the CLI on purpose: its exit must end the session at
  // once ("terminated": empty dot, Reconnect button). Going through
  // "reconnecting" like a lost connection showed a spinner that stayed for
  // good in a browser that missed the later "terminated" (tab in background).
  it("ends an idle-killed session at once when its CLI exits, without a reconnecting phase", async () => {
    const relaunchNeeded = vi.fn();
    const offRelaunch = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchNeeded(sessionId));
    const idleKillHandler = vi.fn();
    const offKill = companionBus.on("session:idle-kill", idleKillHandler);
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { cli, session } = await makeReadySession("s1");
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).toHaveBeenCalled();

    browser.send.mockClear();
    bridge.handleCLIClose(cli); // the killed process exits
    expect(session.stateMachine.phase).toBe("terminated");
    const phases = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg)).filter((m: { type: string }) => m.type === "session_phase");
    expect(phases.map((m: { phase: string }) => m.phase)).toEqual(["terminated"]);
    await vi.advanceTimersByTimeAsync(16_000);
    expect(relaunchNeeded).not.toHaveBeenCalled();
    offRelaunch();
    offKill();
  });

  // Over stdio the CLI sends system/init only with its first turn, so a CLI
  // relaunched when a browser opened the session sits in "initializing".
  // That is idle, not work: it must not show busy nor escape the idle-kill.
  it("idle-kills a CLI that never got a message (still initializing)", async () => {
    const idleKillHandler = vi.fn();
    const off = companionBus.on("session:idle-kill", idleKillHandler);
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    expect(bridge.getSession("s1")!.stateMachine.phase).toBe("initializing");
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
    off();
  });

  it("emits idle-kill + cli_disconnected after threshold while at rest (ready)", async () => {
    // No activity (user or CLI) for the threshold while in "ready" → the watchdog
    // emits session:idle-kill AND notifies browsers via cli_disconnected.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    await makeReadySession("s1");
    browser.send.mockClear();

    // Advance past the idle threshold (24h) + a check interval (60s).
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);

    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "cli_disconnected" }));
  });

  it("kills regardless of browser presence (browser still connected)", async () => {
    // The defining behavior change: a focused browser does NOT keep the session
    // alive. Idle past threshold → killed even with a browser connected.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    await makeReadySession("s1");
    expect(bridge.getSession("s1")!.browserSockets.size).toBe(1);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);

    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("user activity resets the idle timer", async () => {
    // A user_message bumps lastUserActivityTs, so the idle window restarts.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { session } = await makeReadySession("s1");

    // Advance most of the way to the threshold.
    await vi.advanceTimersByTimeAsync(23 * 60 * 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    // User sends a message → resets activity. (Session transitions to streaming;
    // bring it back to ready so the kill gate could fire if the timer hadn't reset.)
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "still here" }));
    session.stateMachine.transition("ready", "test_back_to_ready");

    // Another 23h (total > 24h from start, but < 24h since the user message).
    await vi.advanceTimersByTimeAsync(23 * 60 * 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    // Now exceed the threshold measured from the user message.
    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("CLI activity resets the idle timer", async () => {
    // A CLI message (onActivityUpdate / onBrowserMessage) bumps
    // lastCliActivityTs, restarting the idle window.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const { cli } = await makeReadySession("s1");

    await vi.advanceTimersByTimeAsync(23 * 60 * 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    // CLI emits a fresh message (distinct uuid so the adapter's dedup window
    // doesn't drop it) → resets lastCliActivityTs.
    await bridge.handleCLIMessage(cli, makeInitMsg({ uuid: "uuid-activity-2" }));

    await vi.advanceTimersByTimeAsync(23 * 60 * 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(2 * 60 * 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("does NOT kill while streaming", async () => {
    // Work in flight (phase !== ready) must never be killed, even past threshold.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { session } = await makeReadySession("s1");

    // Enter streaming and stay there. Manually backdate activity so the idle
    // window is exceeded — the only thing protecting the session is the phase gate.
    session.stateMachine.transition("streaming", "user_message");
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();
  });

  it("does NOT kill while awaiting_permission (protects the user's place)", async () => {
    // A pending permission must not be lost to an idle-kill.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { session } = await makeReadySession("s1");

    session.stateMachine.transition("streaming", "user_message");
    session.stateMachine.transition("awaiting_permission", "permission_requested");
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();
  });

  it("does NOT kill a session with an unfinished tool call", async () => {
    // The gap the phase gate left open: a Bash/MCP/sub-agent call can run for
    // far longer than the idle threshold while the phase sits at "ready", so
    // the watchdog saw an idle session and SIGTERMed live work.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const { session } = await makeReadySession("s1");
    session.openToolCalls.add("toolu_long_running");
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    // Once the tool finishes, the session becomes reclaimable again.
    session.openToolCalls.clear();
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("does NOT kill a session a client is still looking at", async () => {
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const { session } = await makeReadySession("s1");
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;

    // The client heartbeats focus every 60s while the session is on screen;
    // refresh well inside the 10min grace window and run past the threshold.
    for (let i = 0; i < 290; i++) {
      session.lastFocusTs = Date.now();
      await vi.advanceTimersByTimeAsync(5 * 60_000);
    }
    expect(idleKillHandler).not.toHaveBeenCalled();
  });

  it("kills once focus has gone stale", async () => {
    // Switching to another app for a while must not keep the session forever.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const { session } = await makeReadySession("s1");
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;
    session.lastFocusTs = Date.now() - 11 * 60_000; // last looked at 11min ago

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("neither kills nor announces a disconnect for an archived session", async () => {
    // The watchdog used to emit the kill (dropped later by the orchestrator)
    // but announce the disconnect unconditionally, so an archived session was
    // shown as disconnected while still alive.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    await makeReadySession("s1");
    bridge.setArchivedCheck(() => true);
    browser.send.mockClear();

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);

    expect(idleKillHandler).not.toHaveBeenCalled();
    const sent = browser.send.mock.calls.map((c: unknown[]) => String(c[0]));
    expect(sent.some((m: string) => m.includes("cli_disconnected"))).toBe(false);
  });

  // The case from 2026-10-03: a turn ends after launching a terraform plan /
  // Docker test in the background. Every turn signal says idle; only the CLI's
  // background_tasks_changed says otherwise. The watchdog must listen to it.
  it("does NOT kill a session whose turn ended while background work runs", async () => {
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    const { cli, session } = await makeReadySession("s1");
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "background_tasks_changed",
      tasks: [{ task_id: "b1", task_type: "local_bash", description: "terraform plan" }],
      uuid: "u-bg-1", session_id: "cli-1",
    }));
    expect(session.stateMachine.phase).toBe("ready"); // the turn really is over
    // Past the idle threshold (24h in tests), still inside the background cap.
    process.env.COMPANION_BG_WORK_MAX_IDLE_HOURS = "48";
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();

    // The task ends (the CLI re-sends the now-empty set): reclaimable again.
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "background_tasks_changed", tasks: [],
      uuid: "u-bg-2", session_id: "cli-1",
    }));
    session.lastCliActivityTs = 0;
    session.lastUserActivityTs = 0;
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  it("reclaims a session kept alive only by background work that went silent for hours", async () => {
    // A dev server or a perpetual Monitor must not pin the CLI forever.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);
    const { cli } = await makeReadySession("s1");
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "background_tasks_changed",
      tasks: [{ task_id: "dev", task_type: "local_bash", description: "npm run dev" }],
      uuid: "u-bg-dev", session_id: "cli-1",
    }));

    process.env.COMPANION_BG_WORK_MAX_IDLE_HOURS = "25";
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled(); // idle, but inside the cap
    await vi.advanceTimersByTimeAsync(60 * 60_000 + 2 * 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });

  // Caught by the pre-deploy review: losing contact with a CLI used to trigger
  // a relaunch whenever isSessionWorking() — which now includes background
  // tasks. A relaunch SIGTERMs the CLI, killing the terraform plan the tracking
  // exists to protect. Only an in-flight TURN justifies it.
  it("does not relaunch a CLI it lost contact with just because background work runs", async () => {
    const relaunchNeeded = vi.fn();
    const off = companionBus.on("session:relaunch-needed", ({ sessionId }) => relaunchNeeded(sessionId));
    const { cli, session } = await makeReadySession("s1");
    await bridge.handleCLIMessage(cli, JSON.stringify({
      type: "system", subtype: "background_tasks_changed",
      tasks: [{ task_id: "tf", task_type: "local_bash", description: "terraform plan" }],
      uuid: "u-bg-tf", session_id: "cli-1",
    }));
    expect(session.stateMachine.phase).toBe("ready");

    bridge.handleCLIClose(cli);
    await vi.advanceTimersByTimeAsync(16_000);

    expect(session.stateMachine.phase).toBe("terminated");
    expect(relaunchNeeded).not.toHaveBeenCalled();
    off();
  });

  it("does NOT kill before the threshold", async () => {
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    await makeReadySession("s1");

    // Well under 24h.
    await vi.advanceTimersByTimeAsync(60 * 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();
  });

  // ─── Regression: phase truth vs the idle-kill gate ───────────────────────
  // Production failure (2026-09-02): the CLI emits system/status
  // {status:"requesting"} at the start of every API call; the status_change
  // handler treated any non-"compacting" status as "compaction ended" and
  // forced the phase back to `ready` MID-TURN. The idle-kill gate then saw
  // `ready` + a quiet stretch (long thinking / long tool) and SIGTERM'd a live
  // turn, losing its answer. Turns started by a post-relaunch flush never even
  // entered `streaming`.
  function makeStatusMsg(status: string, uuid: string) {
    return JSON.stringify({ type: "system", subtype: "status", status, session_id: "cli-123", uuid });
  }
  function makeAssistantFrame(id: string) {
    return JSON.stringify({
      type: "assistant",
      message: { id, type: "message", role: "assistant", model: "claude-sonnet-4-6",
        content: [{ type: "text", text: "working…" }], stop_reason: null,
        usage: { input_tokens: 1, output_tokens: 1, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 } },
      uuid: `u-${id}`,
    });
  }

  it("status 'requesting' does NOT drop a streaming turn back to ready", async () => {
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { cli, session } = await makeReadySession("s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "go" }));
    expect(session.stateMachine.phase).toBe("streaming");

    await bridge.handleCLIMessage(cli, makeStatusMsg("requesting", "u-req-1"));
    expect(session.stateMachine.phase).toBe("streaming");
  });

  it("CLI output while at rest moves the phase to streaming (flushed turn)", async () => {
    const { cli, session } = await makeReadySession("s1");
    expect(session.stateMachine.phase).toBe("ready");

    await bridge.handleCLIMessage(cli, makeStatusMsg("requesting", "u-req-2"));
    expect(session.stateMachine.phase).toBe("streaming");

    // And an assistant frame alone is enough too.
    session.stateMachine.transition("ready", "test_back_to_ready");
    await bridge.handleCLIMessage(cli, makeAssistantFrame("msg-flushed-1"));
    expect(session.stateMachine.phase).toBe("streaming");
  });

  it("idle-kill never fires during a turn that went quiet after 'requesting'", async () => {
    const idleKillHandler = vi.fn();
    const off = companionBus.on("session:idle-kill", idleKillHandler);

    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    const { cli } = await makeReadySession("s1");
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "user_message", content: "long task" }));
    await bridge.handleCLIMessage(cli, makeStatusMsg("requesting", "u-req-3"));

    // Long silent stretch (model thinking / tool running) well past the threshold.
    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();
    off();
  });

  it("checkIdleKill stops watchdog if session is removed", async () => {
    // If the session is removed while the watchdog is running (e.g. user
    // deleted it), the watchdog should clean itself up on the next tick.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);

    await makeReadySession("s1");
    bridge.removeSession("s1");

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).not.toHaveBeenCalled();
  });

  it("watchdog starts on CLI connect, not on last-browser-close", async () => {
    // Regression guard for the behavior change: connecting the CLI is what
    // starts the watchdog. handleBrowserClose no longer starts it.
    const { session } = await makeReadySession("s1");
    // The private timer map isn't exposed, but we can prove the watchdog is
    // active by confirming an idle-kill fires with NO browser ever attached.
    const idleKillHandler = vi.fn();
    companionBus.on("session:idle-kill", idleKillHandler);
    expect(session.browserSockets.size).toBe(0);

    await vi.advanceTimersByTimeAsync(24 * 60 * 60_000 + 60_000);
    expect(idleKillHandler).toHaveBeenCalledWith({ sessionId: "s1" });
  });
});

// ─── injectMcpSetServers ────────────────────────────────────────────────────

describe("injectMcpSetServers", () => {
  it("sends mcp_set_servers to backend adapter", () => {
    // When injectMcpSetServers is called on a connected session, it should
    // forward the MCP server configuration to the backend adapter.
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    const servers = { "test-mcp": { command: "test-cmd", args: [] } } as any;
    bridge.injectMcpSetServers("s1", servers);

    // The CLI socket should have received the mcp_set_servers message
    const calls = cli.send.mock.calls.map(([arg]: [string]) => arg);
    const mcpMsg = calls.find((s: string) => s.includes("mcp_set_servers"));
    expect(mcpMsg).toBeDefined();
  });

  it("is a no-op for nonexistent session", () => {
    // Should log an error but not throw.
    expect(() => bridge.injectMcpSetServers("nonexistent", {})).not.toThrow();
  });
});

// ─── injectSystemPrompt ─────────────────────────────────────────────────────

describe("injectSystemPrompt", () => {
  it("sends initialize control_request to ClaudeAdapter", () => {
    // When injectSystemPrompt is called on a Claude session, it should
    // send a raw NDJSON control_request with the appendSystemPrompt.
    const cli = makeCliSocket("s1");
    bridge.handleCLIOpen(cli, "s1");

    bridge.injectSystemPrompt("s1", "You are a helpful assistant.");

    // The CLI socket should have received the control_request
    const calls = cli.send.mock.calls.map(([arg]: [string]) => arg);
    const initMsg = calls.find((s: string) => s.includes("appendSystemPrompt"));
    expect(initMsg).toBeDefined();
    const parsed = JSON.parse(initMsg!.trim());
    expect(parsed.type).toBe("control_request");
    expect(parsed.request.subtype).toBe("initialize");
    expect(parsed.request.appendSystemPrompt).toBe("You are a helpful assistant.");
  });

  it("is a no-op for nonexistent session", () => {
    // Should log an error but not throw.
    expect(() => bridge.injectSystemPrompt("nonexistent", "prompt")).not.toThrow();
  });
});

// ─── User message during initialization ──────────────────────────────────────

describe("User message during initializing phase", () => {
  it("transitions to streaming and forwards user_message when session is initializing", () => {
    // Simulate a session where the CLI socket has connected (initializing)
    // but the system.init message hasn't arrived yet (so not "ready").
    // The message should still be forwarded to the adapter's internal queue
    // rather than being dropped, so the user doesn't have to resend.
    const cli = makeCliSocket("s1");
    const browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");

    // Session should be in "initializing" phase after CLI connects
    const session = bridge.getSession("s1")!;
    expect(session.stateMachine.phase).toBe("initializing");

    // Send a user message while still initializing
    cli.send.mockClear();
    bridge.handleBrowserMessage(browser, JSON.stringify({
      type: "user_message",
      content: "Hello while initializing",
    }));

    // The message IS forwarded to the CLI adapter (which queues internally)
    expect(cli.send).toHaveBeenCalledTimes(1);

    // The message should be in the history (user typed it)
    const userMsgs = session.messageHistory.filter((m) => m.type === "user_message");
    expect(userMsgs.length).toBe(1);

    // State machine transitions to streaming — the adapter queues the
    // message internally until the backend is ready.
    expect(session.stateMachine.phase).toBe("streaming");
  });
});

// ─── Change folder and Claude in Chrome ─────────────────────────────────────

describe("session folder and Chrome control", () => {
  // "Change folder": the state follows the new folder and browsers are told.
  it("setSessionCwd updates the folder and notifies browsers", () => {
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    browser.send.mockClear();
    bridge.setSessionCwd("s1", "/new/folder");
    expect(bridge.getSession("s1")!.state.cwd).toBe("/new/folder");
    const calls = browser.send.mock.calls.map(([arg]: [string]) => JSON.parse(arg));
    expect(calls).toContainEqual(expect.objectContaining({ type: "session_update", session: expect.objectContaining({ cwd: "/new/folder" }) }));
    // Unknown sessions are ignored.
    expect(() => bridge.setSessionCwd("nope", "/x")).not.toThrow();
  });

  // Chrome controls exist only for a connected Claude CLI.
  it("chromeControl returns the live Claude adapter only", () => {
    expect(bridge.chromeControl("s1")).toBeNull();
    const browser = makeBrowserSocket("s1");
    bridge.handleBrowserOpen(browser, "s1");
    expect(bridge.chromeControl("s1")).toBeNull();
    bridge.handleCLIOpen(makeCliSocket("s1"), "s1");
    const control = bridge.chromeControl("s1");
    expect(control).not.toBeNull();
    expect(typeof control!.selectChromeBrowser).toBe("function");
  });
});

describe("Local-provider sessions", () => {
  // A session on a local provider (setLocalCheck) never switches model: a
  // Claude model would move the conversation off the provider. Its effort
  // goes the normal Claude way (apply_flag_settings: the CLI then sends it as
  // output_config.effort, which the provider's proxy maps to model levels).
  let cli: ReturnType<typeof makeCliSocket>;
  let browser: ReturnType<typeof makeBrowserSocket>;

  beforeEach(() => {
    bridge.setLocalCheck((id) => id === "s1");
    cli = makeCliSocket("s1");
    browser = makeBrowserSocket("s1");
    bridge.handleCLIOpen(cli, "s1");
    bridge.handleBrowserOpen(browser, "s1");
    cli.send.mockClear();
    browser.send.mockClear();
  });

  const sentToBrowser = () => browser.send.mock.calls.map((c: unknown[]) => JSON.parse(c[0] as string));

  it("never switches the model of a local session", () => {
    const change = vi.fn();
    const off = companionBus.on("session:model-change", change);
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "set_model", model: "claude-opus-5-5" }));
    expect(change).not.toHaveBeenCalled();
    expect(cli.send).not.toHaveBeenCalled();
    expect(sentToBrowser()[0]).toMatchObject({ type: "error", message: expect.stringContaining("keeps its model") });
    off();
  });

  it("changes effort at runtime through the CLI, like any Claude session", () => {
    bridge.handleBrowserMessage(browser, JSON.stringify({ type: "set_effort", effort: "high" }));
    const sent = JSON.parse((cli.send.mock.calls[0][0] as string).trim());
    expect(sent.request).toEqual({ subtype: "apply_flag_settings", settings: { effortLevel: "high" } });
  });
});
