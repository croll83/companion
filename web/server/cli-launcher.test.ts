import { vi } from "vitest";
import { mkdtempSync, rmSync, readFileSync as realReadFileSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

// ─── Hoisted mocks ──────────────────────────────────────────────────────────

// Mock randomUUID so session IDs are deterministic
vi.mock("node:crypto", () => ({ randomUUID: () => "test-session-id" }));

// Mock path-resolver for binary resolution
const mockResolveBinary = vi.hoisted(() => vi.fn((_name: string): string | null => "/usr/bin/claude"));
const mockGetEnrichedPath = vi.hoisted(() => vi.fn(() => "/usr/bin:/usr/local/bin"));
vi.mock("./path-resolver.js", () => ({ resolveBinary: mockResolveBinary, getEnrichedPath: mockGetEnrichedPath }));

// Mock settings-manager so cliBridgeMode can be flipped per-test. By default
// we return the safe "loopback" mode so existing tests are unaffected.
// cliBridgeMode is optional so the launcher's "nothing stored" fallback can be
// exercised (see "cliBridgeMode fallback" below).
type MockBridgeMode = "loopback" | "jsonHandoff" | "tlsLoopback";
const mockGetSettings = vi.hoisted(() =>
  vi.fn((): { cliBridgeMode?: MockBridgeMode; promptSuggestionsEnabled?: boolean } => ({ cliBridgeMode: "loopback" })),
);
vi.mock("./settings-manager.js", () => ({
  DEFAULT_ANTHROPIC_MODEL: "claude-sonnet-4-6",
  getSettings: mockGetSettings,
}));

// The shared bridge-mode default, overridable per test through a getter so the
// launcher's fallback can be proven to read DEFAULT_CLI_BRIDGE_MODE (live
// binding) rather than a hard-coded "loopback". Reset to the real value in
// beforeEach so every other test sees the production default.
const mockBridgeDefault = vi.hoisted(() => ({ value: undefined as string | undefined }));
vi.mock("./cli-bridge-mode.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./cli-bridge-mode.js")>();
  return {
    ...actual,
    get DEFAULT_CLI_BRIDGE_MODE() {
      return mockBridgeDefault.value ?? actual.DEFAULT_CLI_BRIDGE_MODE;
    },
  };
});

// Mock fs operations for worktree guardrails (CLAUDE.md in .claude dirs)
const mockMkdirSync = vi.hoisted(() => vi.fn());
const mockExistsSync = vi.hoisted(() => vi.fn((..._args: any[]) => false));
const mockReadFileSync = vi.hoisted(() => vi.fn((..._args: any[]) => ""));
const mockWriteFileSync = vi.hoisted(() => vi.fn());
const isMockedPath = vi.hoisted(() => (path: string): boolean => {
  return path.includes(".claude") || path.startsWith("/tmp/worktrees/") || path.startsWith("/tmp/main-repo");
});

// Env profiles are resolved at every spawn. Keep the real ~/.companion/envs
// out of these tests: profile resolution has its own tests
// (env-manager.test.ts, session-env.test.ts, cli-launcher-env.test.ts).
vi.mock("./env-manager.js", () => ({
  resolveEnvProfiles: vi.fn(() => ({ profiles: [], variables: {}, missingExplicit: false })),
}));

const mockTranscriptExists = vi.hoisted(() => vi.fn(() => true));
vi.mock("./claude-session-history.js", () => ({ claudeTranscriptExists: mockTranscriptExists }));
// The Codex catalogue's default model, for sessions launched without one.
const mockDefaultCodexModel = vi.hoisted(() => vi.fn<() => string | undefined>(() => undefined));
// Which levels a Codex model takes comes from the user's catalogue: fixed here
// (none by default, as on a machine where Codex never ran).
const mockIsValidCodexEffort = vi.hoisted(() => vi.fn<(model?: string | null, effort?: string | null) => boolean>(() => false));
vi.mock("./codex-models.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./codex-models.js")>()),
  defaultCodexModel: mockDefaultCodexModel,
  isValidCodexEffort: mockIsValidCodexEffort,
}));

vi.mock("node:fs", async (importOriginal) => {
  const actual = (await importOriginal()) as any;
  return {
    ...actual,
    mkdirSync: (...args: any[]) => {
      if (typeof args[0] === "string" && isMockedPath(args[0])) {
        return mockMkdirSync(...args);
      }
      return actual.mkdirSync(...args);
    },
    existsSync: (...args: any[]) => {
      if (typeof args[0] === "string" && isMockedPath(args[0])) {
        return mockExistsSync(...args);
      }
      return actual.existsSync(...args);
    },
    readFileSync: (...args: any[]) => {
      if (typeof args[0] === "string" && isMockedPath(args[0])) {
        return mockReadFileSync(...args);
      }
      return actual.readFileSync(...args);
    },
    writeFileSync: (...args: any[]) => {
      if (typeof args[0] === "string" && isMockedPath(args[0])) {
        return mockWriteFileSync(...args);
      }
      return actual.writeFileSync(...args);
    },
  };
});

// ─── Imports (after mocks) ───────────────────────────────────────────────────

import { SessionStore } from "./session-store.js";
import { CliLauncher, codexExitReason, codexQuestionArgs } from "./cli-launcher.js";
import { companionBus } from "./event-bus.js";

// ─── Bun.spawn mock ─────────────────────────────────────────────────────────

let exitResolve: (code: number) => void;

function createMockProc(pid = 12345) {
  let resolve: (code: number) => void;
  const exitedPromise = new Promise<number>((r) => {
    resolve = r;
  });
  exitResolve = resolve!;
  return {
    pid,
    // Like a real process: SIGTERM may be ignored, SIGKILL always ends it.
    kill: vi.fn((sig?: string) => { if (sig === "SIGKILL") resolve!(137); }),
    exited: exitedPromise,
    stdout: null,
    stderr: null,
  };
}

function createMockCodexProc(pid = 12345) {
  let resolve: (code: number) => void;
  const exitedPromise = new Promise<number>((r) => {
    resolve = r;
  });
  exitResolve = resolve!;
  return {
    pid,
    kill: vi.fn((sig?: string) => { if (sig === "SIGKILL") resolve!(137); }),
    exited: exitedPromise,
    stdin: new WritableStream<Uint8Array>(),
    stdout: new ReadableStream<Uint8Array>(),
    stderr: new ReadableStream<Uint8Array>(),
  };
}

function createPendingCodexWsProxyProc(pid = 12345) {
  let resolve: (code: number) => void;
  const exitedPromise = new Promise<number>((r) => {
    resolve = r;
  });

  // Keep stdout open so CodexAdapter can wait for JSON-RPC responses without
  // immediately failing initialization in tests that only care about launcher lifecycle.
  const stdout = new ReadableStream<Uint8Array>({ start() {} });
  const stderr = new ReadableStream<Uint8Array>({ start() {} });

  return {
    proc: {
      pid,
      kill: vi.fn(),
      exited: exitedPromise,
      stdin: new WritableStream<Uint8Array>(),
      stdout,
      stderr,
    },
    resolveExit: resolve!,
  };
}

const mockSpawn = vi.fn();
const mockListen = vi.hoisted(() => vi.fn(() => ({ stop: vi.fn() })));
vi.stubGlobal("Bun", { spawn: mockSpawn, listen: mockListen });

// ─── Test setup ──────────────────────────────────────────────────────────────

let tempDir: string;
let store: SessionStore;
let launcher: CliLauncher;

beforeEach(() => {
  vi.clearAllMocks();
  companionBus.clear();
  // Default to stdio for most tests; WS launcher behavior is covered explicitly below.
  process.env.COMPANION_CODEX_TRANSPORT = "stdio";
  // relaunch() waits a real grace period for the old process; keep it tiny here.
  process.env.COMPANION_RELAUNCH_GRACE_MS = "50";
  tempDir = mkdtempSync(join(tmpdir(), "launcher-test-"));
  store = new SessionStore(tempDir);
  launcher = new CliLauncher(3456);
  launcher.setStore(store);
  mockSpawn.mockReturnValue(createMockProc());
  mockListen.mockImplementation(() => ({ stop: vi.fn() }));
  mockResolveBinary.mockReturnValue("/usr/bin/claude");
  mockGetSettings.mockReturnValue({ cliBridgeMode: "loopback" });
  mockBridgeDefault.value = undefined;
});

afterEach(() => {
  delete process.env.COMPANION_CODEX_TRANSPORT;
  delete process.env.COMPANION_RELAUNCH_GRACE_MS;
  delete process.env.COMPANION_CODEX_WS_CONNECT_TIMEOUT_MS;
  delete process.env.COMPANION_CODEX_PONG_TIMEOUT_MS;
  rmSync(tempDir, { recursive: true, force: true });
});

// ─── launch ──────────────────────────────────────────────────────────────────

describe("launch", () => {
  it("creates a session with a UUID and starting state", () => {
    const info = launcher.launch({ cwd: "/tmp/project" });

    expect(info.sessionId).toBe("test-session-id");
    expect(info.state).toBe("starting");
    expect(info.cwd).toBe("/tmp/project");
    expect(info.createdAt).toBeGreaterThan(0);
  });

  it("spawns CLI with correct --sdk-url and flags", () => {
    launcher.launch({ cwd: "/tmp/project" });

    expect(mockSpawn).toHaveBeenCalledOnce();
    const [cmdAndArgs, options] = mockSpawn.mock.calls[0];

    // Binary should be resolved via execSync
    expect(cmdAndArgs[0]).toBe("/usr/bin/claude");

    // Core required flags
    expect(cmdAndArgs).toContain("--sdk-url");
    expect(cmdAndArgs).toContain("ws://127.0.0.1:3456/ws/cli/test-session-id");
    expect(cmdAndArgs).toContain("--print");
    expect(cmdAndArgs).toContain("--output-format");
    expect(cmdAndArgs).toContain("stream-json");
    expect(cmdAndArgs).toContain("--input-format");
    expect(cmdAndArgs).toContain("--include-partial-messages");
    expect(cmdAndArgs).toContain("--verbose");

    // Headless prompt
    expect(cmdAndArgs).toContain("-p");
    expect(cmdAndArgs).toContain("");

    // Spawn options
    expect(options.cwd).toBe("/tmp/project");
    expect(options.stdout).toBe("pipe");
    expect(options.stderr).toBe("pipe");
  });

  it("passes --model when provided", () => {
    launcher.launch({ model: "claude-opus-4-20250514", cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const modelIdx = cmdAndArgs.indexOf("--model");
    expect(modelIdx).toBeGreaterThan(-1);
    expect(cmdAndArgs[modelIdx + 1]).toBe("claude-opus-4-20250514");
  });

  it("passes --effort when the model supports it", () => {
    launcher.launch({ model: "claude-fable-5", effort: "xhigh", cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const idx = cmdAndArgs.indexOf("--effort");
    expect(idx).toBeGreaterThan(-1);
    expect(cmdAndArgs[idx + 1]).toBe("xhigh");
  });

  // The CLI never persists ultracode, and Companion relaunches often; the
  // flag has to be re-passed at every spawn or a relaunch silently drops it.
  it("asks the CLI to report its own turn state", () => {
    // session_state_changed is off by default in the CLI; Companion reads it to
    // know whether a turn is really over (see session-work.ts).
    launcher.launch({ model: "claude-opus-5-5", cwd: "/tmp" });
    const [, opts] = mockSpawn.mock.calls[0];
    expect(opts.env.CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS).toBe("1");
  });

  it("passes ultracode via --settings on a model that can run it", () => {
    launcher.launch({ model: "claude-opus-5-5", ultracode: true, cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const idx = cmdAndArgs.indexOf("--settings");
    expect(idx).toBeGreaterThan(-1);
    expect(JSON.parse(cmdAndArgs[idx + 1])).toEqual({ ultracode: true });
  });

  it("omits ultracode on a model without xhigh, and when it is off", () => {
    launcher.launch({ model: "claude-sonnet-4-6", ultracode: true, cwd: "/tmp" });
    launcher.launch({ model: "claude-opus-5-5", ultracode: false, cwd: "/tmp" });

    for (const [cmdAndArgs] of mockSpawn.mock.calls) {
      expect(cmdAndArgs).not.toContain("--settings");
    }
  });

  it("omits --effort for a model that does not support it", () => {
    // Sonnet has no effort control — passing --effort would be rejected.
    launcher.launch({ model: "claude-sonnet-4-6", effort: "high", cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs).not.toContain("--effort");
  });

  it("omits --effort for an unsupported level on a supporting model", () => {
    // Opus 4.6 supports effort but NOT xhigh — guard against an API 400.
    launcher.launch({ model: "claude-opus-4-6", effort: "xhigh", cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs).not.toContain("--effort");
  });

  it("passes --permission-mode when provided", () => {
    // Allow bypassPermissions through even when tests run as root
    process.env.COMPANION_FORCE_BYPASS_AS_ROOT = "1";
    try {
      launcher.launch({ permissionMode: "bypassPermissions", cwd: "/tmp" });

      const [cmdAndArgs] = mockSpawn.mock.calls[0];
      const modeIdx = cmdAndArgs.indexOf("--permission-mode");
      expect(modeIdx).toBeGreaterThan(-1);
      expect(cmdAndArgs[modeIdx + 1]).toBe("bypassPermissions");
    } finally {
      delete process.env.COMPANION_FORCE_BYPASS_AS_ROOT;
    }
  });

  // Without --permission-prompt-tool the CLI drops AskUserQuestion and plan
  // mode and denies approvals by itself (CLI 2.1.303): interactive sessions
  // must say Companion answers. Agent runs must not: nobody would answer.
  it("tells the CLI that Companion answers its prompts, except for agent runs", () => {
    launcher.launch({ cwd: "/tmp" });
    const [interactive] = mockSpawn.mock.calls[0];
    const i = interactive.indexOf("--permission-prompt-tool");
    expect(interactive[i + 1]).toBe("stdio");
    const run = launcher.launch({ cwd: "/tmp", agentId: "agent-1", agentName: "Nightly" });
    expect(run).toMatchObject({ agentId: "agent-1", agentName: "Nightly" });
    const [agent] = mockSpawn.mock.calls[1];
    expect(agent).not.toContain("--permission-prompt-tool");
  });

  // Prompt suggestions need --prompt-suggestions AND the env override (the
  // CLI's own remote switch is off for many accounts; probed on 2.1.326).
  // Never for agent runs, and not when switched off in Settings.
  it("asks for prompt suggestions in interactive sessions when the setting is on", () => {
    // An inherited value (a parent session started with suggestions on) must not leak into runs that should not have them.
    process.env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION = "true";
    launcher.launch({ cwd: "/tmp" });
    const [args, opts] = mockSpawn.mock.calls[0];
    expect(args).toContain("--prompt-suggestions");
    expect(opts.env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION).toBe("true");
    launcher.launch({ cwd: "/tmp", agentId: "agent-1", agentName: "Nightly" });
    const [agentArgs, agentOpts] = mockSpawn.mock.calls[1];
    expect(agentArgs).not.toContain("--prompt-suggestions");
    expect(agentOpts.env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION).toBeUndefined();
    mockGetSettings.mockReturnValue({ cliBridgeMode: "loopback", promptSuggestionsEnabled: false });
    launcher.launch({ cwd: "/tmp" });
    const [offArgs, offOpts] = mockSpawn.mock.calls[2];
    expect(offArgs).not.toContain("--prompt-suggestions");
    expect(offOpts.env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION).toBeUndefined();
    delete process.env.CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION;
  });

  it("asks Codex for blocking questions in default mode, except for agent runs", () => {
    expect(codexQuestionArgs({})).toEqual(["-c", "features.default_mode_request_user_input=true"]);
    expect(codexQuestionArgs({ agentId: "agent-1" })).toEqual([]);
  });

  it("downgrades bypassPermissions to acceptEdits when host launcher runs as root", () => {
    const originalGetuid = process.getuid;
    Object.defineProperty(process, "getuid", {
      value: () => 0,
      configurable: true,
    });

    try {
      launcher.launch({
        cwd: "/tmp/project",
        permissionMode: "bypassPermissions",
      });

      const [cmdAndArgs] = mockSpawn.mock.calls[0];
      const modeIdx = cmdAndArgs.indexOf("--permission-mode");
      expect(modeIdx).toBeGreaterThan(-1);
      expect(cmdAndArgs[modeIdx + 1]).toBe("acceptEdits");
    } finally {
      Object.defineProperty(process, "getuid", {
        value: originalGetuid,
        configurable: true,
      });
    }
  });

  it("passes --allowedTools for each tool", () => {
    launcher.launch({
      allowedTools: ["Read", "Write", "Bash"],
      cwd: "/tmp",
    });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    // Each tool gets its own --allowedTools flag
    const toolFlags = cmdAndArgs.reduce(
      (acc: string[], arg: string, i: number) => {
        if (arg === "--allowedTools") acc.push(cmdAndArgs[i + 1]);
        return acc;
      },
      [],
    );
    expect(toolFlags).toEqual(["Read", "Write", "Bash"]);
  });

  it("passes --tools (the restricting flag) for Claude and keeps it on relaunch", async () => {
    // Agents' allowedTools must really limit the tool set: `--allowedTools`
    // only pre-approves (a no-op under bypassPermissions), `--tools` removes
    // the rest. It is stored on the session so a relaunch keeps it.
    let resolveFirst: (code: number) => void;
    mockSpawn.mockReturnValueOnce({
      pid: 12345,
      kill: vi.fn(() => { resolveFirst(0); }),
      exited: new Promise<number>((r) => { resolveFirst = r; }),
      stdout: null,
      stderr: null,
    });
    const info = launcher.launch({ cwd: "/tmp", tools: ["Read", "Grep"] });
    expect(info.tools).toEqual(["Read", "Grep"]);
    const [firstArgs] = mockSpawn.mock.calls[0];
    expect(firstArgs[firstArgs.indexOf("--tools") + 1]).toBe("Read,Grep");

    launcher.setCLISessionId(info.sessionId, "cli-resume-id");
    mockSpawn.mockReturnValueOnce(createMockProc(54321));
    await launcher.relaunch(info.sessionId);
    const [relaunchArgs] = mockSpawn.mock.calls[1];
    expect(relaunchArgs[relaunchArgs.indexOf("--tools") + 1]).toBe("Read,Grep");
  });

  it("does not pass --tools when the list is empty or for Codex", () => {
    launcher.launch({ cwd: "/tmp", tools: [] });
    expect(mockSpawn.mock.calls[0][0]).not.toContain("--tools");
    mockSpawn.mockReturnValueOnce(createMockCodexProc());
    const codex = launcher.launch({ cwd: "/tmp", backendType: "codex", tools: ["Read"] });
    expect(codex.tools).toBeUndefined();
  });

  it("passes branching flags when resumeSessionAt/forkSession are provided", () => {
    // These flags enable starting a new branch of work from a prior session point.
    launcher.launch({
      cwd: "/tmp",
      resumeSessionAt: "prior-session-123",
      forkSession: true,
    });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const resumeAtIdx = cmdAndArgs.indexOf("--resume-session-at");
    expect(resumeAtIdx).toBeGreaterThan(-1);
    expect(cmdAndArgs[resumeAtIdx + 1]).toBe("prior-session-123");
    expect(cmdAndArgs).toContain("--fork-session");
  });

  it("resolves binary path via resolveBinary when not absolute", () => {
    mockResolveBinary.mockReturnValue("/usr/local/bin/claude-dev");
    launcher.launch({ claudeBinary: "claude-dev", cwd: "/tmp" });

    expect(mockResolveBinary).toHaveBeenCalledWith("claude-dev");
    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs[0]).toBe("/usr/local/bin/claude-dev");
  });

  it("passes absolute binary path directly to resolveBinary", () => {
    mockResolveBinary.mockReturnValue("/opt/bin/claude");
    launcher.launch({
      claudeBinary: "/opt/bin/claude",
      cwd: "/tmp",
    });

    expect(mockResolveBinary).toHaveBeenCalledWith("/opt/bin/claude");
    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs[0]).toBe("/opt/bin/claude");
  });

  it("sets state=exited and exitCode=127 when claude binary not found", () => {
    mockResolveBinary.mockReturnValue(null);

    const info = launcher.launch({ cwd: "/tmp" });

    expect(info.state).toBe("exited");
    expect(info.exitCode).toBe(127);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("sets session pid from spawned process", () => {
    mockSpawn.mockReturnValue(createMockProc(99999));
    const info = launcher.launch({ cwd: "/tmp" });
    expect(info.pid).toBe(99999);
  });

  it("unsets CLAUDECODE to avoid CLI nesting guard", () => {
    launcher.launch({ cwd: "/tmp" });

    const [, options] = mockSpawn.mock.calls[0];
    expect(options.env.CLAUDECODE).toBeUndefined();
  });

  it("merges custom env variables", () => {
    launcher.launch({
      cwd: "/tmp",
      env: { MY_VAR: "hello" },
    });

    const [, options] = mockSpawn.mock.calls[0];
    expect(options.env.MY_VAR).toBe("hello");
    expect(options.env.CLAUDECODE).toBeUndefined();
  });

  // An agent saved without a model launched a Codex session with none, and
  // codex app-server refused the thread ("No models are available. Set
  // `model` explicitly"): the run then hung. The catalogue's default fills in.
  it("gives a Codex session without a model the catalogue's default model", () => {
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    mockDefaultCodexModel.mockReturnValue("gpt-test-sol");
    mockSpawn.mockReturnValueOnce(createMockCodexProc());
    const info = launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    expect(info.model).toBe("gpt-test-sol");

    // A chosen model is kept, and Claude sessions never get a Codex model.
    mockSpawn.mockReturnValueOnce(createMockCodexProc());
    expect(launcher.launch({ backendType: "codex", cwd: "/tmp/project", model: "gpt-chosen" }).model).toBe("gpt-chosen");
    mockSpawn.mockReturnValueOnce(createMockProc());
    expect(launcher.launch({ backendType: "claude", cwd: "/tmp/project" }).model).toBeUndefined();

    // No catalogue yet: no model, Codex picks its own.
    mockDefaultCodexModel.mockReturnValue(undefined);
    mockSpawn.mockReturnValueOnce(createMockCodexProc());
    expect(launcher.launch({ backendType: "codex", cwd: "/tmp/project" }).model).toBeUndefined();
  });

  // Codex takes effort only at spawn. Validates: a level the model takes is
  // passed as -c model_reasoning_effort and given to the adapter (which reports
  // it in session_init, so the session shows it), one it lacks is not, and a
  // relaunch passes it again: it used to drop it, so a toolbar effort change
  // relaunched Codex on the model's default while showing the chosen level.
  it("passes a Codex session's effort at spawn, to its adapter, and again on relaunch", async () => {
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    mockIsValidCodexEffort.mockImplementation((_m, e) => e === "high");
    const adapters: unknown[] = [];
    companionBus.on("backend:codex-adapter-created", ({ adapter }) => { adapters.push(adapter); });
    mockSpawn.mockReturnValueOnce(createMockCodexProc());
    const info = launcher.launch({ backendType: "codex", cwd: "/tmp/project", model: "gpt-6.1-sol", effort: "high" });
    expect(mockSpawn.mock.calls[0][0]).toContain("model_reasoning_effort=high");
    expect((adapters[0] as { options: { effort?: string } }).options.effort).toBe("high");

    mockSpawn.mockReturnValueOnce(createMockCodexProc(54321));
    await launcher.relaunch(info.sessionId);
    expect(mockSpawn.mock.calls[1][0]).toContain("model_reasoning_effort=high");
    expect((adapters[1] as { options: { effort?: string } }).options.effort).toBe("high");

    // A level the model does not take is neither passed nor reported.
    mockSpawn.mockReturnValueOnce(createMockCodexProc(777));
    launcher.launch({ backendType: "codex", cwd: "/tmp/project", model: "gpt-6.1-sol", effort: "ultra" });
    expect(mockSpawn.mock.calls[2][0].join(" ")).not.toContain("model_reasoning_effort");
    expect((adapters[2] as { options: { effort?: string } }).options.effort).toBeUndefined();
  });

  it("enables Codex web search when codexInternetAccess=true", () => {
    // Use a fake path where no sibling `node` exists, so the spawn uses
    // the codex binary directly (the explicit-node path is tested separately).
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    mockSpawn.mockReturnValueOnce(createMockCodexProc());

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexInternetAccess: true,
      codexSandbox: "danger-full-access",
    });

    const [cmdAndArgs, options] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs[0]).toBe("/opt/fake/codex");
    expect(cmdAndArgs).toContain("app-server");
    expect(cmdAndArgs).toContain("--enable");
    expect(cmdAndArgs).toContain("multi_agent");
    expect(cmdAndArgs).toContain("-c");
    expect(cmdAndArgs).toContain("web_search=live");
    // Not a Codex key: since 0.178 the CLI exits at launch on it.
    expect(cmdAndArgs.join(" ")).not.toContain("tools.webSearch");
    expect(options.cwd).toBe("/tmp/project");
  });

  it("disables Codex web search when codexInternetAccess=false", () => {
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    mockSpawn.mockReturnValueOnce(createMockCodexProc());

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexInternetAccess: false,
      codexSandbox: "workspace-write",
    });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs).toContain("app-server");
    expect(cmdAndArgs).toContain("--enable");
    expect(cmdAndArgs).toContain("multi_agent");
    expect(cmdAndArgs).toContain("-c");
    expect(cmdAndArgs).toContain("web_search=disabled");
  });

  it("spawns codex via sibling node binary to bypass shebang issues", () => {
    // When a `node` binary exists next to the resolved `codex`, the launcher
    // should invoke `node <codex-script>` directly instead of relying on
    // the #!/usr/bin/env node shebang (which may resolve to system Node v12).
    // Create a temp dir with both `codex` and `node` files to simulate nvm layout.
    const tmpBinDir = mkdtempSync(join(tmpdir(), "codex-test-"));
    const fakeCodex = join(tmpBinDir, "codex");
    const fakeNode = join(tmpBinDir, "node");
    const { writeFileSync: realWriteFileSync } = require("node:fs");
    realWriteFileSync(fakeCodex, "#!/usr/bin/env node\n");
    realWriteFileSync(fakeNode, "#!/bin/sh\n");

    mockResolveBinary.mockReturnValue(fakeCodex);
    mockSpawn.mockReturnValueOnce(createMockCodexProc());

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    // Sibling node exists, so it should use explicit node invocation
    expect(cmdAndArgs[0]).toBe(fakeNode);
    // The codex script path should be arg 1
    expect(cmdAndArgs[1]).toContain("codex");
    expect(cmdAndArgs).toContain("app-server");
    expect(cmdAndArgs).toContain("--enable");
    expect(cmdAndArgs).toContain("multi_agent");

    // Cleanup
    rmSync(tmpBinDir, { recursive: true, force: true });
  });

  it("sets state=exited and exitCode=127 when codex binary not found", () => {
    mockResolveBinary.mockReturnValue(null);

    const info = launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    expect(info.state).toBe("exited");
    expect(info.exitCode).toBe(127);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

});

// ─── state management ────────────────────────────────────────────────────────

describe("state management", () => {
  describe("markConnected", () => {
    it("sets state to connected", () => {
      launcher.launch({ cwd: "/tmp" });
      launcher.markConnected("test-session-id");

      const session = launcher.getSession("test-session-id");
      expect(session?.state).toBe("connected");
    });

    it("does nothing for unknown session", () => {
      // Should not throw
      launcher.markConnected("nonexistent");
    });
  });

  describe("setCLISessionId", () => {
    it("stores the CLI session ID", () => {
      launcher.launch({ cwd: "/tmp" });
      launcher.setCLISessionId("test-session-id", "cli-internal-abc");

      const session = launcher.getSession("test-session-id");
      expect(session?.cliSessionId).toBe("cli-internal-abc");
    });

    it("does nothing for unknown session", () => {
      // Should not throw
      launcher.setCLISessionId("nonexistent", "cli-id");
    });
  });

  describe("isAlive", () => {
    it("returns true for non-exited session", () => {
      launcher.launch({ cwd: "/tmp" });
      expect(launcher.isAlive("test-session-id")).toBe(true);
    });

    it("returns false for exited session", async () => {
      launcher.launch({ cwd: "/tmp" });

      // Simulate process exit
      exitResolve(0);
      // Allow the .then callback in spawnCLI to run
      await new Promise((r) => setTimeout(r, 10));

      expect(launcher.isAlive("test-session-id")).toBe(false);
    });

    it("returns false for unknown session", () => {
      expect(launcher.isAlive("nonexistent")).toBe(false);
    });
  });

  describe("listSessions", () => {
    it("returns all sessions", () => {
      // Because randomUUID is mocked to always return the same value,
      // we need to test with a single launch. But we can verify the list.
      launcher.launch({ cwd: "/tmp" });
      const sessions = launcher.listSessions();

      expect(sessions).toHaveLength(1);
      expect(sessions[0].sessionId).toBe("test-session-id");
    });

    it("returns empty array when no sessions exist", () => {
      expect(launcher.listSessions()).toEqual([]);
    });
  });

  describe("getSession", () => {
    it("returns a specific session", () => {
      launcher.launch({ cwd: "/tmp/myproject" });

      const session = launcher.getSession("test-session-id");
      expect(session).toBeDefined();
      expect(session?.cwd).toBe("/tmp/myproject");
    });

    it("returns undefined for unknown session", () => {
      expect(launcher.getSession("nonexistent")).toBeUndefined();
    });
  });

  describe("pruneExited", () => {
    it("removes exited sessions and returns count", async () => {
      launcher.launch({ cwd: "/tmp" });

      // Simulate process exit
      exitResolve(0);
      await new Promise((r) => setTimeout(r, 10));

      expect(launcher.getSession("test-session-id")?.state).toBe("exited");

      const pruned = launcher.pruneExited();
      expect(pruned).toBe(1);
      expect(launcher.listSessions()).toHaveLength(0);
    });

    it("returns 0 when no sessions are exited", () => {
      launcher.launch({ cwd: "/tmp" });
      const pruned = launcher.pruneExited();
      expect(pruned).toBe(0);
      expect(launcher.listSessions()).toHaveLength(1);
    });
  });

  describe("setArchived", () => {
    it("sets the archived flag on a session", () => {
      launcher.launch({ cwd: "/tmp" });
      launcher.setArchived("test-session-id", true);

      const session = launcher.getSession("test-session-id");
      expect(session?.archived).toBe(true);
    });

    it("can unset the archived flag", () => {
      launcher.launch({ cwd: "/tmp" });
      launcher.setArchived("test-session-id", true);
      launcher.setArchived("test-session-id", false);

      const session = launcher.getSession("test-session-id");
      expect(session?.archived).toBe(false);
    });

    it("does nothing for unknown session", () => {
      // Should not throw
      launcher.setArchived("nonexistent", true);
    });
  });

  describe("removeSession", () => {
    it("deletes session from internal maps", () => {
      launcher.launch({ cwd: "/tmp" });
      expect(launcher.getSession("test-session-id")).toBeDefined();

      launcher.removeSession("test-session-id");
      expect(launcher.getSession("test-session-id")).toBeUndefined();
      expect(launcher.listSessions()).toHaveLength(0);
    });

    it("does nothing for unknown session", () => {
      // Should not throw
      launcher.removeSession("nonexistent");
    });
  });
});

// ─── kill ────────────────────────────────────────────────────────────────────

describe("kill", () => {
  it("sends SIGTERM via proc.kill", async () => {
    launcher.launch({ cwd: "/tmp" });

    // Grab the mock proc
    const mockProc = mockSpawn.mock.results[0].value;

    // Resolve the exit promise so kill() doesn't wait on the timeout
    setTimeout(() => exitResolve(0), 5);

    const result = await launcher.kill("test-session-id");

    expect(result).toBe(true);
    expect(mockProc.kill).toHaveBeenCalledWith("SIGTERM");
  });

  it("marks session as exited", async () => {
    launcher.launch({ cwd: "/tmp" });

    setTimeout(() => exitResolve(0), 5);
    await launcher.kill("test-session-id");

    const session = launcher.getSession("test-session-id");
    expect(session?.state).toBe("exited");
    expect(session?.exitCode).toBe(-1);
  });

  it("returns false for unknown session", async () => {
    const result = await launcher.kill("nonexistent");
    expect(result).toBe(false);
  });
});

// ─── relaunch ────────────────────────────────────────────────────────────────

describe("relaunch", () => {
  it("re-applies ultracode on relaunch, where the CLI alone would drop it", async () => {
    // Ultracode is toggled at runtime (no relaunch), so its only record across a
    // respawn is the launcher's. Model change / recovery relaunches must keep it.
    let resolveFirst: (code: number) => void;
    const firstProc = {
      pid: 12345,
      kill: vi.fn(() => { resolveFirst(0); }),
      exited: new Promise<number>((r) => { resolveFirst = r; }),
      stdout: null,
      stderr: null,
    };
    mockSpawn.mockReturnValueOnce(firstProc);
    launcher.launch({ cwd: "/tmp/project", model: "claude-opus-5-5" });
    launcher.setCLISessionId("test-session-id", "cli-resume-id");
    expect(mockSpawn.mock.calls[0][0]).not.toContain("--settings");

    launcher.setUltracode("test-session-id", true); // confirmed by the CLI at runtime
    mockSpawn.mockReturnValueOnce(createMockProc(54321));
    await launcher.relaunch("test-session-id");

    const relaunchArgs = mockSpawn.mock.calls[1][0];
    const idx = relaunchArgs.indexOf("--settings");
    expect(idx).toBeGreaterThan(-1);
    expect(JSON.parse(relaunchArgs[idx + 1])).toEqual({ ultracode: true });
  });

  it("kills old process and spawns new one with --resume", async () => {
    // Create first proc whose exit resolves immediately when killed
    let resolveFirst: (code: number) => void;
    const firstProc = {
      pid: 12345,
      kill: vi.fn(() => { resolveFirst(0); }),
      exited: new Promise<number>((r) => { resolveFirst = r; }),
      stdout: null,
      stderr: null,
    };
    mockSpawn.mockReturnValueOnce(firstProc);

    launcher.launch({ cwd: "/tmp/project", model: "claude-sonnet-4-6" });
    launcher.setCLISessionId("test-session-id", "cli-resume-id");

    // Second proc for the relaunch — never exits during test
    const secondProc = createMockProc(54321);
    mockSpawn.mockReturnValueOnce(secondProc);

    const result = await launcher.relaunch("test-session-id");
    expect(result).toEqual({ ok: true });

    // Old process should have been killed
    expect(firstProc.kill).toHaveBeenCalledWith("SIGTERM");

    // New process should be spawned with --resume
    expect(mockSpawn).toHaveBeenCalledTimes(2);
    const [cmdAndArgs] = mockSpawn.mock.calls[1];
    expect(cmdAndArgs).toContain("--resume");
    expect(cmdAndArgs).toContain("cli-resume-id");

    // Session state should be reset to starting (set by relaunch before spawnCLI)
    // Allow microtask queue to flush
    await new Promise((r) => setTimeout(r, 10));
    const session = launcher.getSession("test-session-id");
    expect(session?.state).toBe("starting");
  });

  it("reuses launch env variables during relaunch", async () => {
    let resolveFirst: (code: number) => void;
    const firstProc = {
      pid: 12345,
      kill: vi.fn(() => { resolveFirst(0); }),
      exited: new Promise<number>((r) => { resolveFirst = r; }),
      stdout: null,
      stderr: null,
    };
    mockSpawn.mockReturnValueOnce(firstProc);

    launcher.launch({
      cwd: "/tmp/project",
      env: { CLAUDE_CODE_OAUTH_TOKEN: "tok-test" },
    });

    const secondProc = createMockProc(54321);
    mockSpawn.mockReturnValueOnce(secondProc);

    const result = await launcher.relaunch("test-session-id");
    expect(result).toEqual({ ok: true });

    const [, relaunchOptions] = mockSpawn.mock.calls[1];
    expect(relaunchOptions.env.CLAUDE_CODE_OAUTH_TOKEN).toBe("tok-test");
  });

  it("returns error for unknown session", async () => {
    const result = await launcher.relaunch("nonexistent");
    expect(result.ok).toBe(false);
    expect(result.error).toContain("Session not found");
  });

});

// ─── codex websocket launcher ────────────────────────────────────────────────

describe("codex websocket launcher", () => {
  // nvm-style installs ship `node` next to the `codex` launcher; Codex must be
  // started through that node so its shebang never resolves another runtime.
  it("starts Codex through the node binary that sits next to the codex launcher", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/tmp/main-repo/bin/codex");
    mockExistsSync.mockImplementation((p: string) => p === "/tmp/main-repo/bin/node");
    mockSpawn
      .mockReturnValueOnce(createMockProc(2201))
      .mockReturnValueOnce(createPendingCodexWsProxyProc(2202).proc);

    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));

    const [codexCmd, codexOpts] = mockSpawn.mock.calls[0];
    expect(codexCmd.slice(0, 2)).toEqual(["/tmp/main-repo/bin/node", "/tmp/main-repo/bin/codex"]);
    expect(codexOpts.env.PATH.split(":")[0]).toBe("/tmp/main-repo/bin");
    expect(codexOpts.cwd).toBe("/tmp/project");
    // The ws proxy reuses the same sibling node.
    expect(mockSpawn.mock.calls[1][0][0]).toBe("/tmp/main-repo/bin/node");
    mockExistsSync.mockImplementation(() => false);
  });

  it("marks the session exited (127) when the codex binary is missing", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue(null);

    const info = launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));

    expect(info.state).toBe("exited");
    expect(info.exitCode).toBe(127);
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("marks the session exited when no ws port is free", async () => {
    // Every port in the 4500-4600 range refuses to bind.
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    mockListen.mockImplementation(() => { throw new Error("EADDRINUSE"); });

    const info = launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));

    expect(info.state).toBe("exited");
    expect(info.exitCode).toBe(1);
    expect(info.codexWsPort).toBeUndefined();
    expect(mockSpawn).not.toHaveBeenCalled();
  });

  it("spawns codex app-server and a node ws proxy, then attaches a CodexAdapter", async () => {
    // Verify the WS transport path launches two subprocesses:
    // 1) codex app-server --listen ...
    // 2) a Node sidecar proxy that bridges stdio <-> WebSocket
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");

    const codexProc = createMockProc(2001);
    const { proc: proxyProc } = createPendingCodexWsProxyProc(2002);
    mockSpawn.mockReturnValueOnce(codexProc).mockReturnValueOnce(proxyProc);

    const onAdapter = vi.fn();
    companionBus.on("backend:codex-adapter-created", ({ sessionId, adapter }) => onAdapter(sessionId, adapter));

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    await new Promise((r) => setTimeout(r, 0));

    expect(mockListen).toHaveBeenCalled();
    expect(mockSpawn).toHaveBeenCalledTimes(2);

    const [codexCmd] = mockSpawn.mock.calls[0];
    expect(codexCmd[0]).toBe("/opt/fake/codex");
    expect(codexCmd).toContain("app-server");
    expect(codexCmd).toContain("--enable");
    expect(codexCmd).toContain("multi_agent");
    // Questions (request_user_input) in default mode too, blocking like Claude's.
    expect(codexCmd).toContain("features.default_mode_request_user_input=true");
    // Web search by its real key (tools.webSearch stopped 0.178 at launch).
    expect(codexCmd).toContain("web_search=live");
    expect(codexCmd).toContain("--listen");
    expect(codexCmd).toContain("ws://127.0.0.1:4500");

    const [proxyCmd, proxyOpts] = mockSpawn.mock.calls[1];
    expect(proxyCmd[0]).toBe("node");
    expect(proxyCmd[1]).toContain("codex-ws-proxy.cjs");
    expect(proxyCmd[2]).toBe("ws://127.0.0.1:4500");
    // Default connect timeout (30s) and pong timeout (30s) passed to proxy
    expect(proxyCmd[3]).toBe("30000");
    expect(proxyCmd[4]).toBe("30000");
    expect(proxyOpts.stdin).toBe("pipe");
    expect(proxyOpts.stdout).toBe("pipe");
    expect(proxyOpts.stderr).toBe("pipe");

    expect(onAdapter).toHaveBeenCalledTimes(1);
    expect(onAdapter.mock.calls[0][0]).toBe("test-session-id");
    // The adapter gets the sandbox and its network access, so every turn
    // keeps the session in its sandbox (turn/start sandboxPolicy).
    expect((onAdapter.mock.calls[0][1] as { options: unknown }).options).toMatchObject({
      sandbox: "workspace-write",
      networkAccess: true,
    });
  });

  // A CLI that exits at launch (0.178 refused an unknown -c key) says nothing
  // about the conversation. Clearing cliSessionId there made the next launch
  // start an empty thread: the session lost its context to a bad flag.
  it.each(["ws", "stdio"])("keeps the conversation when Codex exits before initializing (%s)", async (transport) => {
    process.env.COMPANION_CODEX_TRANSPORT = transport;
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const failed = vi.fn();
    companionBus.on("session:init-failed", failed);
    // The adapter reads JSON-RPC from the proxy in ws mode, from Codex itself in
    // stdio mode. That stdout ends with the process: the "Transport closed" error.
    const codex = createPendingCodexWsProxyProc(2301);
    const proxy = createPendingCodexWsProxyProc(2302);
    let endStdout!: () => void;
    const rpc = transport === "ws" ? proxy : codex;
    rpc.proc.stdout = new ReadableStream<Uint8Array>({
      start(controller) { endStdout = () => controller.close(); },
    });
    mockSpawn.mockReturnValueOnce(codex.proc);
    if (transport === "ws") mockSpawn.mockReturnValueOnce(proxy.proc);

    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    launcher.setCLISessionId("test-session-id", "thread-keep-me");
    await new Promise((r) => setTimeout(r, 0));
    codex.resolveExit(1);
    endStdout();

    await vi.waitFor(() => expect(failed).toHaveBeenCalled());
    const session = launcher.getSession("test-session-id")!;
    expect(session.state).toBe("exited");
    expect(session.cliSessionId).toBe("thread-keep-me");
  });

  it("skips already-claimed ws ports when selecting Codex host listen port", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    (launcher as any).claimedCodexWsPorts.add(4500);

    const codexProc = createMockProc(2101);
    const { proc: proxyProc } = createPendingCodexWsProxyProc(2102);
    mockSpawn.mockReturnValueOnce(codexProc).mockReturnValueOnce(proxyProc);

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    await new Promise((r) => setTimeout(r, 0));

    const [codexCmd] = mockSpawn.mock.calls[0];
    expect(codexCmd).toContain("ws://127.0.0.1:4501");
  });

  it("passes custom connect and pong timeouts from env vars to the ws proxy", async () => {
    // When COMPANION_CODEX_WS_CONNECT_TIMEOUT_MS and COMPANION_CODEX_PONG_TIMEOUT_MS
    // are set, those values should be forwarded as argv[3] and argv[4] to the proxy.
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    process.env.COMPANION_CODEX_WS_CONNECT_TIMEOUT_MS = "60000";
    process.env.COMPANION_CODEX_PONG_TIMEOUT_MS = "45000";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");

    const codexProc = createMockProc(5001);
    const { proc: proxyProc } = createPendingCodexWsProxyProc(5002);
    mockSpawn.mockReturnValueOnce(codexProc).mockReturnValueOnce(proxyProc);

    companionBus.on("backend:codex-adapter-created", vi.fn());
    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    await new Promise((r) => setTimeout(r, 0));

    const [proxyCmd] = mockSpawn.mock.calls[1];
    expect(proxyCmd[3]).toBe("60000");
    expect(proxyCmd[4]).toBe("45000");
  });

  it("relaunch kills the old codex process and ws proxy before spawning replacements", async () => {
    // Verify the WS sidecar is treated as part of session lifecycle during relaunch.
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");

    let resolveCodex1!: (code: number) => void;
    const codexProc1 = {
      pid: 3001,
      kill: vi.fn(() => resolveCodex1(0)),
      exited: new Promise<number>((r) => { resolveCodex1 = r; }),
      stdout: null,
      stderr: null,
    };
    const proxy1 = createPendingCodexWsProxyProc(3002);
    proxy1.proc.kill.mockImplementation(() => proxy1.resolveExit(0));

    const codexProc2 = createMockProc(3003);
    const proxy2 = createPendingCodexWsProxyProc(3004);

    mockSpawn
      .mockReturnValueOnce(codexProc1 as any)
      .mockReturnValueOnce(proxy1.proc as any)
      .mockReturnValueOnce(codexProc2 as any)
      .mockReturnValueOnce(proxy2.proc as any);

    launcher.launch({
      backendType: "codex",
      cwd: "/tmp/project",
      codexSandbox: "workspace-write",
    });

    await new Promise((r) => setTimeout(r, 0));

    const result = await launcher.relaunch("test-session-id");
    expect(result).toEqual({ ok: true });
    expect(codexProc1.kill).toHaveBeenCalledWith("SIGTERM");
    expect(proxy1.proc.kill).toHaveBeenCalledWith("SIGTERM");
    expect(mockSpawn).toHaveBeenCalledTimes(4);
  });

  it("relaunch escalates to SIGKILL and waits when the old codex process ignores SIGTERM", async () => {
    // A Codex app-server that outlives the grace period keeps the thread-writer
    // lock; spawning the replacement while it is alive makes thread/resume fail
    // with "already has an active writer" and the adapter starts a FRESH thread
    // (context lost — 2026-09-11). relaunch must not spawn until the old one is gone.
    vi.useFakeTimers();
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");

    let resolveCodex1!: (code: number) => void;
    const codexProc1 = {
      pid: 3101,
      // Ignores SIGTERM (still flushing / holding the lock); only SIGKILL ends it.
      kill: vi.fn((sig?: string) => { if (sig === "SIGKILL") resolveCodex1(137); }),
      exited: new Promise<number>((r) => { resolveCodex1 = r; }),
      stdout: null,
      stderr: null,
    };
    const proxy1 = createPendingCodexWsProxyProc(3102);
    proxy1.proc.kill.mockImplementation(() => proxy1.resolveExit(0));
    const codexProc2 = createMockProc(3103);
    const proxy2 = createPendingCodexWsProxyProc(3104);
    mockSpawn
      .mockReturnValueOnce(codexProc1 as any)
      .mockReturnValueOnce(proxy1.proc as any)
      .mockReturnValueOnce(codexProc2 as any)
      .mockReturnValueOnce(proxy2.proc as any);

    launcher.launch({ backendType: "codex", cwd: "/tmp/project", codexSandbox: "workspace-write" });
    await vi.advanceTimersByTimeAsync(0);
    expect(mockSpawn).toHaveBeenCalledTimes(2);

    const relaunching = launcher.relaunch("test-session-id");
    // Inside the grace window: SIGTERM sent, no SIGKILL yet, and NO new spawn.
    await vi.advanceTimersByTimeAsync(CliLauncher.RELAUNCH_GRACE_MS - 1);
    expect(codexProc1.kill).toHaveBeenCalledWith("SIGTERM");
    expect(codexProc1.kill).not.toHaveBeenCalledWith("SIGKILL");
    expect(mockSpawn).toHaveBeenCalledTimes(2);

    // Grace expired → SIGKILL → the old proc exits → only now the replacement spawns.
    await vi.advanceTimersByTimeAsync(10);
    expect(codexProc1.kill).toHaveBeenCalledWith("SIGKILL");
    await vi.advanceTimersByTimeAsync(50);
    const result = await relaunching;
    expect(result).toEqual({ ok: true });
    expect(mockSpawn).toHaveBeenCalledTimes(4);
    vi.useRealTimers();
  });

  it("relaunch does not SIGKILL an old codex process that exits promptly on SIGTERM", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    let resolveCodex1!: (code: number) => void;
    const codexProc1 = {
      pid: 3201,
      kill: vi.fn(() => resolveCodex1(0)),
      exited: new Promise<number>((r) => { resolveCodex1 = r; }),
      stdout: null,
      stderr: null,
    };
    const proxy1 = createPendingCodexWsProxyProc(3202);
    proxy1.proc.kill.mockImplementation(() => proxy1.resolveExit(0));
    mockSpawn
      .mockReturnValueOnce(codexProc1 as any)
      .mockReturnValueOnce(proxy1.proc as any)
      .mockReturnValueOnce(createMockProc(3203) as any)
      .mockReturnValueOnce(createPendingCodexWsProxyProc(3204).proc as any);

    launcher.launch({ backendType: "codex", cwd: "/tmp/project", codexSandbox: "workspace-write" });
    await new Promise((r) => setTimeout(r, 0));
    await launcher.relaunch("test-session-id");
    expect(codexProc1.kill).toHaveBeenCalledWith("SIGTERM");
    expect(codexProc1.kill).not.toHaveBeenCalledWith("SIGKILL");
  });

  /** A Codex + proxy pair whose Codex takes `stopMs` to go after SIGTERM, like one flushing its thread. */
  function slowCodex(pid: number, stopMs: number) {
    let resolveCodex!: (code: number) => void;
    const state = { alive: true };
    const codex = {
      pid,
      kill: vi.fn(() => { setTimeout(() => { state.alive = false; resolveCodex(0); }, stopMs); }),
      exited: new Promise<number>((r) => { resolveCodex = r; }),
      stdout: null,
      stderr: null,
    };
    const proxy = createPendingCodexWsProxyProc(pid + 1);
    proxy.proc.kill.mockImplementation(() => proxy.resolveExit(0));
    return { codex, proxy, state };
  }

  // 2026-12-16: a message queued while Codex was starting armed an automatic
  // relaunch, the user changed the effort meanwhile, and both relaunches ran.
  // Two Codex on one thread: the loser moved the session to an empty thread.
  it("starts one Codex, with the latest settings, when two relaunches overlap", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    process.env.COMPANION_RELAUNCH_GRACE_MS = "1000";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const old = slowCodex(3301, 60);
    mockSpawn
      .mockReturnValueOnce(old.codex as any)
      .mockReturnValueOnce(old.proxy.proc as any)
      .mockImplementationOnce(() => { expect(old.state.alive).toBe(false); return createMockProc(3303) as any; })
      .mockReturnValueOnce(createPendingCodexWsProxyProc(3304).proc as any);
    launcher.launch({ backendType: "codex", cwd: "/tmp/project", codexInternetAccess: true });
    await new Promise((r) => setTimeout(r, 0));

    const first = launcher.relaunch("test-session-id");
    await new Promise((r) => setTimeout(r, 20)); // the proxy is gone, Codex is not
    launcher.getSession("test-session-id")!.codexInternetAccess = false;
    const second = launcher.relaunch("test-session-id");
    expect(await Promise.all([first, second])).toEqual([{ ok: true }, { ok: true }]);

    expect(mockSpawn).toHaveBeenCalledTimes(4);
    expect(mockSpawn.mock.calls[2][0]).toContain("web_search=disabled");
    expect(launcher.getSession("test-session-id")!.state).toBe("connected");
  });

  it("a relaunch after the first one is done replaces it again", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    for (const pid of [3401, 3411, 3421]) {
      const { codex, proxy } = slowCodex(pid, 0);
      mockSpawn.mockReturnValueOnce(codex as any).mockReturnValueOnce(proxy.proc as any);
    }
    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));
    await launcher.relaunch("test-session-id");
    await launcher.relaunch("test-session-id");
    expect(mockSpawn).toHaveBeenCalledTimes(6);
  });

  // Same lock, other way in: coming back to a session whose idle-kill is still
  // waiting for Codex to go. The new one must wait, and the end of the kill
  // must not mark the new process as exited or forget it.
  it("a relaunch during kill() waits for the old Codex and keeps the new one", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const old = slowCodex(3501, 60);
    const fresh = slowCodex(3511, 0);
    mockSpawn
      .mockReturnValueOnce(old.codex as any)
      .mockReturnValueOnce(old.proxy.proc as any)
      .mockImplementationOnce(() => { expect(old.state.alive).toBe(false); return fresh.codex as any; })
      .mockReturnValueOnce(fresh.proxy.proc as any);
    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));

    const killed = launcher.kill("test-session-id");
    await new Promise((r) => setTimeout(r, 10));
    await launcher.relaunch("test-session-id");
    expect(await killed).toBe(true);
    await new Promise((r) => setTimeout(r, 10));

    expect(mockSpawn).toHaveBeenCalledTimes(4);
    const session = launcher.getSession("test-session-id")!;
    expect(session).toMatchObject({ state: "connected", pid: 3511 });
    // Still known: a later kill reaches it.
    await launcher.kill("test-session-id");
    expect(fresh.codex.kill).toHaveBeenCalled();
  });

  // The new process would have no session: nothing would ever stop it, and it
  // would keep the conversation locked.
  it.each(["ws", "stdio"])("starts nothing when the session is closed while it relaunches (%s)", async (transport) => {
    process.env.COMPANION_CODEX_TRANSPORT = transport;
    process.env.COMPANION_RELAUNCH_GRACE_MS = "1000";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const spawnsPerLaunch = transport === "ws" ? 2 : 1;
    for (const close of ["kill", "delete", "archive"]) {
      mockSpawn.mockClear();
      const { codex, proxy } = slowCodex(3701, 40);
      if (transport === "stdio") Object.assign(codex, { stdin: new WritableStream(), stdout: new ReadableStream() });
      mockSpawn.mockReturnValueOnce(codex as any);
      if (transport === "ws") mockSpawn.mockReturnValueOnce(proxy.proc as any);
      launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
      await new Promise((r) => setTimeout(r, 0));
      const info = launcher.getSession("test-session-id")!;

      const relaunched = launcher.relaunch("test-session-id");
      await new Promise((r) => setTimeout(r, 10));
      expect(await launcher.kill("test-session-id")).toBe(true);
      if (close === "delete") launcher.removeSession("test-session-id");
      if (close === "archive") launcher.setArchived("test-session-id", true);
      expect(await relaunched, close).toEqual({ ok: false });
      expect(info.state).toBe("exited");
      expect(mockSpawn, close).toHaveBeenCalledTimes(spawnsPerLaunch);
    }
  });

  it("starts nothing when a relaunch arrives while the session is being archived", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const { codex, proxy } = slowCodex(3801, 40);
    mockSpawn.mockReturnValueOnce(codex as any).mockReturnValueOnce(proxy.proc as any);
    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    await new Promise((r) => setTimeout(r, 0));
    const archived = launcher.kill("test-session-id").then(() => launcher.setArchived("test-session-id", true));
    await new Promise((r) => setTimeout(r, 10));
    expect(await launcher.relaunch("test-session-id")).toEqual({ ok: false });
    await archived;
    expect(mockSpawn).toHaveBeenCalledTimes(2);
  });

  it("stops a stdio Codex whose initialization failed, so its exit ends the session", async () => {
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const created = vi.fn();
    companionBus.on("backend:codex-adapter-created", created);
    const exited = vi.fn();
    companionBus.on("session:exited", exited);
    const codex = createPendingCodexWsProxyProc(3901);
    codex.proc.kill.mockImplementation(() => codex.resolveExit(143));
    mockSpawn.mockReturnValueOnce(codex.proc);
    launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
    for (const cb of created.mock.lastCall![0].adapter.initErrorCbs) cb("locked");
    await vi.waitFor(() => expect(exited).toHaveBeenCalledWith({ sessionId: "test-session-id", exitCode: 143 }));
  });

  it("tells the adapter why Codex exited by itself, and nothing when it was stopped", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    mockResolveBinary.mockReturnValue("/opt/fake/codex");
    const created = vi.fn();
    companionBus.on("backend:codex-adapter-created", created);
    const reasonFor = async (code: number, stderr: string) => {
      const codex = createPendingCodexWsProxyProc(3601);
      codex.proc.stderr = new Response(stderr).body as ReadableStream<Uint8Array<ArrayBuffer>>;
      codex.resolveExit(code);
      mockSpawn.mockReturnValueOnce(codex.proc).mockReturnValueOnce(createPendingCodexWsProxyProc(3602).proc);
      launcher.launch({ backendType: "codex", cwd: "/tmp/project" });
      await new Promise((r) => setTimeout(r, 0));
      return created.mock.lastCall![0].adapter.options.exitReason();
    };
    expect(await reasonFor(1, "\u001b[31mError:\u001b[0m unknown configuration field `x`\n")).toBe("unknown configuration field `x`");
    expect(await reasonFor(101, "codex app-server (WebSockets)\n")).toBe("codex exited with code 101");
    expect(await reasonFor(143, "Error: whatever\n")).toBeNull();
  });

  it("finds the error in what Codex printed", () => {
    expect(codexExitReason("banner\nerror: unexpected argument '--x' found\n\nUsage: codex app-server\n\nFor more information\n")).toBe("unexpected argument '--x' found");
    expect(codexExitReason("thread 'main' panicked at src/main.rs:1:\nboom\n")).toContain("boom");
    expect(codexExitReason("2026-12-16T00:00:00Z ERROR codex_core: noise\n")).toBeNull();
  });

  it("kill() returns true and kills the proxy when only a ws proxy remains", async () => {
    // Exercise the proxy-only branch introduced for WS cleanup robustness.
    launcher.launch({ cwd: "/tmp/project" });
    const proxyOnly = createPendingCodexWsProxyProc(4001);

    (launcher as any).processes.delete("test-session-id");
    (launcher as any).codexWsProxies.set("test-session-id", proxyOnly.proc);

    const result = await launcher.kill("test-session-id");
    expect(result).toBe(true);
    expect(proxyOnly.proc.kill).toHaveBeenCalledWith("SIGTERM");
  });

});

// ─── persistence ─────────────────────────────────────────────────────────────

describe("persistence", () => {
  describe("restoreFromDisk", () => {
    it("loads sessions saved with the removed cronJobId/cronJobName fields", () => {
      // The legacy "Scheduled Runs" system tagged its sessions with these
      // fields; launcher.json files from older servers still carry them.
      store.saveLauncher([
        {
          sessionId: "cron-era",
          state: "exited",
          cwd: "/tmp/project",
          createdAt: Date.now(),
          cronJobId: "nightly",
          cronJobName: "Nightly",
        } as never,
      ]);
      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);

      expect(() => newLauncher.restoreFromDisk()).not.toThrow();
      expect(newLauncher.getSession("cron-era")?.cwd).toBe("/tmp/project");
    });

    it("recovers sessions from the store", () => {
      // Manually write launcher data to disk to simulate a previous run
      const savedSessions = [
        {
          sessionId: "restored-1",
          pid: 99999,
          state: "connected" as const,
          cwd: "/tmp/project",
          createdAt: Date.now(),
          cliSessionId: "cli-abc",
        },
      ];
      store.saveLauncher(savedSessions);

      // Mock process.kill(pid, 0) to succeed (process is alive)
      const origKill = process.kill;
      const killSpy = vi.spyOn(process, "kill").mockImplementation(((
        pid: number,
        signal?: string | number,
      ) => {
        if (signal === 0) return true;
        return origKill.call(process, pid, signal as any);
      }) as any);

      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);
      const recovered = newLauncher.restoreFromDisk();

      expect(recovered).toBe(1);

      const session = newLauncher.getSession("restored-1");
      expect(session).toBeDefined();
      // Live PIDs get state reset to "starting" awaiting WS reconnect
      expect(session?.state).toBe("starting");
      expect(session?.cliSessionId).toBe("cli-abc");

      killSpy.mockRestore();
    });

    // Container sessions were removed. launcher.json files written by older
    // servers can still carry containerId/containerName/codexWsPort; loading
    // them must not crash and must treat them like any other session (PID
    // liveness decides), so a dead `docker exec` wrapper PID ends up exited.
    it("loads legacy sessions that still carry container fields", () => {
      store.saveLauncher([
        {
          sessionId: "legacy-container",
          pid: 33333,
          state: "connected" as const,
          cwd: "/tmp/project",
          createdAt: Date.now(),
          backendType: "codex",
          containerId: "abc123",
          containerName: "companion-old",
          codexWsPort: 4555,
        },
      ]);
      const killSpy = vi.spyOn(process, "kill").mockImplementation(((
        _pid: number,
        signal?: string | number,
      ) => {
        if (signal === 0) throw new Error("ESRCH");
        return true;
      }) as any);

      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);
      expect(newLauncher.restoreFromDisk()).toBe(0);

      const session = newLauncher.getSession("legacy-container");
      expect(session?.state).toBe("exited");
      expect(session?.exitCode).toBe(-1);

      killSpy.mockRestore();
    });

    it("marks dead PIDs as exited", () => {
      const savedSessions = [
        {
          sessionId: "dead-1",
          pid: 11111,
          state: "connected" as const,
          cwd: "/tmp/project",
          createdAt: Date.now(),
        },
      ];
      store.saveLauncher(savedSessions);

      // Mock process.kill(pid, 0) to throw (process is dead)
      const killSpy = vi.spyOn(process, "kill").mockImplementation(((
        _pid: number,
        signal?: string | number,
      ) => {
        if (signal === 0) throw new Error("ESRCH");
        return true;
      }) as any);

      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);
      const recovered = newLauncher.restoreFromDisk();

      // Dead sessions don't count as recovered
      expect(recovered).toBe(0);

      const session = newLauncher.getSession("dead-1");
      expect(session).toBeDefined();
      expect(session?.state).toBe("exited");
      expect(session?.exitCode).toBe(-1);

      killSpy.mockRestore();
    });

    it("returns 0 when no store is set", () => {
      const newLauncher = new CliLauncher(3456);
      // No setStore call
      expect(newLauncher.restoreFromDisk()).toBe(0);
    });

    it("returns 0 when store has no launcher data", () => {
      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);
      // Store is empty, no launcher.json file
      expect(newLauncher.restoreFromDisk()).toBe(0);
    });

    it("preserves already-exited sessions from disk", () => {
      const savedSessions = [
        {
          sessionId: "already-exited",
          pid: 22222,
          state: "exited" as const,
          exitCode: 0,
          cwd: "/tmp/project",
          createdAt: Date.now(),
        },
      ];
      store.saveLauncher(savedSessions);

      const newLauncher = new CliLauncher(3456);
      newLauncher.setStore(store);
      const recovered = newLauncher.restoreFromDisk();

      // Already-exited sessions are loaded but not "recovered"
      expect(recovered).toBe(0);
      const session = newLauncher.getSession("already-exited");
      expect(session).toBeDefined();
      expect(session?.state).toBe("exited");
    });
  });
});

// ─── getStartingSessions ─────────────────────────────────────────────────────

describe("getStartingSessions", () => {
  it("returns only sessions in starting state", () => {
    launcher.launch({ cwd: "/tmp" });

    const starting = launcher.getStartingSessions();
    expect(starting).toHaveLength(1);
    expect(starting[0].state).toBe("starting");
  });

  it("excludes sessions that have been connected", () => {
    launcher.launch({ cwd: "/tmp" });
    launcher.markConnected("test-session-id");

    const starting = launcher.getStartingSessions();
    expect(starting).toHaveLength(0);
  });

  it("returns empty array when no sessions exist", () => {
    expect(launcher.getStartingSessions()).toEqual([]);
  });
});

// ─── isCmdScript platform guard ───────────────────────────────────────────────

describe("isCmdScript platform guard", () => {
  const originalPlatform = process.platform;

  afterEach(() => {
    Object.defineProperty(process, "platform", { value: originalPlatform, configurable: true });
  });

  it("wraps .cmd binary with cmd.exe /c on win32", () => {
    Object.defineProperty(process, "platform", { value: "win32", configurable: true });
    mockResolveBinary.mockReturnValue("C:\\Users\\me\\AppData\\Roaming\\npm\\claude.cmd");

    launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    // On Windows, .cmd files should be spawned via cmd.exe /c
    expect(cmdAndArgs[0]).toBe("cmd.exe");
    expect(cmdAndArgs[1]).toBe("/c");
    expect(cmdAndArgs[2]).toBe("C:\\Users\\me\\AppData\\Roaming\\npm\\claude.cmd");
  });

  it("does not wrap .cmd binary with cmd.exe on non-Windows", () => {
    Object.defineProperty(process, "platform", { value: "linux", configurable: true });
    mockResolveBinary.mockReturnValue("/usr/local/bin/claude.cmd");

    launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    // On non-Windows, .cmd files should be spawned directly (no cmd.exe wrapping)
    expect(cmdAndArgs[0]).toBe("/usr/local/bin/claude.cmd");
    expect(cmdAndArgs[0]).not.toBe("cmd.exe");
  });
});

// ─── cliBridgeMode fallback ─────────────────────────────────────────────────

describe("cliBridgeMode fallback", () => {
  // With no bridge mode stored, the launcher uses the production default
  // (loopback): a plain ws://127.0.0.1 --sdk-url.
  it("uses the shared default (loopback) when no bridge mode is stored", () => {
    mockGetSettings.mockReturnValue({});

    launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const sdkUrl = cmdAndArgs[cmdAndArgs.indexOf("--sdk-url") + 1];
    expect(sdkUrl).toMatch(/^ws:\/\/127\.0\.0\.1:3456\/ws\/cli\//);
  });

  // Regression guard for a second source of truth: the fallback must follow
  // DEFAULT_CLI_BRIDGE_MODE. With the shared default switched to tlsLoopback,
  // a hard-coded `?? "loopback"` would still produce ws://127.0.0.1.
  it("follows DEFAULT_CLI_BRIDGE_MODE when no bridge mode is stored", () => {
    mockGetSettings.mockReturnValue({});
    mockBridgeDefault.value = "tlsLoopback";

    launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    const sdkUrl = cmdAndArgs[cmdAndArgs.indexOf("--sdk-url") + 1];
    expect(sdkUrl).toMatch(/^wss:\/\/beacon\.claude-ai\.staging\.ant\.dev:8443\/ws\/cli\//);
  });
});

// ─── tlsLoopback bridge mode ────────────────────────────────────────────────

// jsonHandoff passes the bridge URL in a temp descriptor (CLAUDE_BRIDGE_CONFIG)
// instead of --sdk-url on argv.
describe("cliBridgeMode=jsonHandoff", () => {
  it("writes a one-shot bridge descriptor and omits --sdk-url", () => {
    mockGetSettings.mockReturnValue({ cliBridgeMode: "jsonHandoff" });
    const info = launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs, options] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs).not.toContain("--sdk-url");
    const descriptorPath = options.env.CLAUDE_BRIDGE_CONFIG as string;
    expect(descriptorPath).toBe(info.bridgeConfigPath);
    const descriptor = JSON.parse(realReadFileSync(descriptorPath, "utf-8"));
    expect(descriptor).toMatchObject({
      version: 1,
      transport: "ws",
      url: "ws://127.0.0.1:3456/ws/cli/test-session-id",
      sessionId: "test-session-id",
      token: info.bridgeToken,
    });
    rmSync(descriptorPath, { force: true });
  });
});

describe("cliBridgeMode=tlsLoopback", () => {
  // When tlsLoopback is selected, the --sdk-url argv value must use the
  // wss:// scheme and target the allowlisted Anthropic hostname instead of
  // 127.0.0.1. Claude Code v2.1.142+ rejects any other host outright.
  it("spawns CLI with wss:// targeting the allowlisted Anthropic hostname", () => {
    mockGetSettings.mockReturnValue({ cliBridgeMode: "tlsLoopback" });

    launcher.launch({ cwd: "/tmp" });

    const [cmdAndArgs] = mockSpawn.mock.calls[0];
    expect(cmdAndArgs).toContain("--sdk-url");
    const sdkUrlIdx = cmdAndArgs.indexOf("--sdk-url");
    const sdkUrl = cmdAndArgs[sdkUrlIdx + 1];
    expect(sdkUrl).toMatch(/^wss:\/\/beacon\.claude-ai\.staging\.ant\.dev:8443\/ws\/cli\//);
  });

  // NODE_EXTRA_CA_CERTS is the standard Node TLS knob for trusting an extra
  // CA. Without it, the spawned CLI will reject our self-signed certificate
  // and the WebSocket handshake will fail before any --sdk-url protocol
  // negotiation can happen.
  it("propagates NODE_EXTRA_CA_CERTS to the spawned process env", () => {
    mockGetSettings.mockReturnValue({ cliBridgeMode: "tlsLoopback" });
    launcher.setTlsCaPath("/tmp/companion/tls/ca.crt");

    launcher.launch({ cwd: "/tmp" });

    const [, options] = mockSpawn.mock.calls[0];
    expect(options.env.NODE_EXTRA_CA_CERTS).toBe("/tmp/companion/tls/ca.crt");
  });

  // When the CA path has not been registered (e.g. cert generation failed
  // at startup), we should NOT inject an empty NODE_EXTRA_CA_CERTS — that
  // would override any pre-existing system trust the user has configured.
  it("does NOT inject NODE_EXTRA_CA_CERTS when no CA path is registered", () => {
    mockGetSettings.mockReturnValue({ cliBridgeMode: "tlsLoopback" });
    launcher.setTlsCaPath(null);

    launcher.launch({ cwd: "/tmp" });

    const [, options] = mockSpawn.mock.calls[0];
    expect(options.env.NODE_EXTRA_CA_CERTS).toBeUndefined();
  });

  // COMPANION_SDK_BRIDGE_HOST/PORT environment overrides allow ops teams to
  // pin alternate allowlisted hosts/ports without redeploying.
  it("honors COMPANION_SDK_BRIDGE_HOST/PORT env overrides", () => {
    mockGetSettings.mockReturnValue({ cliBridgeMode: "tlsLoopback" });
    process.env.COMPANION_SDK_BRIDGE_HOST = "claude.fedstart.com";
    process.env.COMPANION_SDK_BRIDGE_PORT = "9443";

    try {
      launcher.launch({ cwd: "/tmp" });
      const [cmdAndArgs] = mockSpawn.mock.calls[0];
      const sdkUrl = cmdAndArgs[cmdAndArgs.indexOf("--sdk-url") + 1];
      expect(sdkUrl).toMatch(/^wss:\/\/claude\.fedstart\.com:9443\/ws\/cli\//);
    } finally {
      delete process.env.COMPANION_SDK_BRIDGE_HOST;
      delete process.env.COMPANION_SDK_BRIDGE_PORT;
    }
  });
});
// ─── --resume quick-exit: clearing cliSessionId must be non-destructive ──────
// A quick exit right after --resume used to discard cliSessionId on the spot.
// That conflated "transcript is gone" with "the launch failed for an unrelated
// reason" (network down during a relaunch discarded an intact 13.7 MB
// transcript on 2026-09-08). Now the id is only cleared when the transcript is
// genuinely missing, or after repeated consecutive failures.
describe("--resume quick exit", () => {
  const SID = "test-session-id";

  /** launch → give it a cliSessionId → relaunch (which passes --resume) → quick exit. */
  async function relaunchAndQuickExit(exitCode = 1): Promise<void> {
    const resolveOld = exitResolve;             // proc from launch()
    mockSpawn.mockReturnValue(createMockProc(222)); // relaunch spawns this one; exitResolve → proc 222
    const relaunching = launcher.relaunch(SID);
    resolveOld(0);                               // let relaunch's kill/await of the old proc finish
    await relaunching;
    const [cmdAndArgs] = mockSpawn.mock.calls[mockSpawn.mock.calls.length - 1];
    expect(cmdAndArgs).toContain("--resume");
    exitResolve(exitCode);                       // proc 222 dies immediately after --resume
    await new Promise((r) => setTimeout(r, 20));
  }

  beforeEach(() => {
    mockTranscriptExists.mockReturnValue(true);
    launcher.launch({ cwd: "/tmp" });
    launcher.setCLISessionId(SID, "cli-keep-me");
  });

  it("keeps cliSessionId after ONE quick exit when the transcript is on disk", async () => {
    await relaunchAndQuickExit();
    const info = launcher.getSession(SID)!;
    expect(info.cliSessionId).toBe("cli-keep-me");
    expect(info.resumeFailures).toBe(1);
  });

  it("clears cliSessionId immediately when the transcript is missing on disk", async () => {
    mockTranscriptExists.mockReturnValue(false);
    await relaunchAndQuickExit();
    expect(launcher.getSession(SID)!.cliSessionId).toBeUndefined();
  });

  it("clears cliSessionId only after RESUME_MAX_FAILURES consecutive quick exits", async () => {
    for (let i = 1; i < CliLauncher.RESUME_MAX_FAILURES; i++) {
      await relaunchAndQuickExit();
      expect(launcher.getSession(SID)!.cliSessionId).toBe("cli-keep-me");
      expect(launcher.getSession(SID)!.resumeFailures).toBe(i);
    }
    await relaunchAndQuickExit();
    expect(launcher.getSession(SID)!.cliSessionId).toBeUndefined();
  });

  it("does not touch cliSessionId on a quick exit that was NOT a --resume launch", async () => {
    // A fresh launch (no --resume) that dies fast is a different problem
    // (bad binary, bad flags) and must not be mistaken for a bad transcript.
    launcher.setCLISessionId(SID, undefined as unknown as string);
    mockSpawn.mockReturnValue(createMockProc(333));
    launcher.launch({ cwd: "/tmp" });
    exitResolve(1);
    await new Promise((r) => setTimeout(r, 20));
    expect(launcher.getSession(SID)!.resumeFailures ?? 0).toBe(0);
  });
});
