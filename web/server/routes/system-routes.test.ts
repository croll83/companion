import { vi, describe, it, expect, beforeEach } from "vitest";

vi.mock("../session-names.js", () => ({ getName: (id: string) => id === "named" ? "My title" : undefined }));

// ─── Mock usage-limits ─────────────────────────────────────────────────────
vi.mock("../usage-limits.js", () => ({
  getUsageLimits: vi.fn(async () => ({
    five_hour: null,
    seven_day: null,
    extra_usage: null,
  })),
}));

// ─── Mock update-checker ───────────────────────────────────────────────────
vi.mock("../update-checker.js", () => ({
  getUpdateState: vi.fn(() => ({
    currentVersion: "1.0.0",
    latestVersion: null,
    lastChecked: 0,
    isServiceMode: false,
    checking: false,
    updateInProgress: false,
    channel: "stable",
  })),
  checkForUpdate: vi.fn(async () => {}),
  isUpdateAvailable: vi.fn(() => false),
  setUpdateInProgress: vi.fn(),
  // Constant — system-routes.ts only reads it inside the update flow.
  FORK_REPO: "croll83/companion",
}));

// ─── Mock service ──────────────────────────────────────────────────────────
vi.mock("../service.js", () => ({
  refreshServiceDefinition: vi.fn(),
}));

// ─── Mock hosts-check ──────────────────────────────────────────────────────
// Drives the /api/system/hosts-check endpoint without touching the real
// /etc/hosts on the test machine.
const mockCheckHostsEntry = vi.hoisted(() => vi.fn());
vi.mock("../hosts-check.js", () => ({
  checkHostsEntry: mockCheckHostsEntry,
}));

// ─── Mock bun-runtime-check ────────────────────────────────────────────────
// Drives /api/system/bun-runtime-check without depending on the Bun version
// of the machine running the tests (vitest runs on Node anyway).
const mockCheckBunRuntime = vi.hoisted(() => vi.fn());
vi.mock("../bun-runtime-check.js", () => ({
  checkBunRuntime: mockCheckBunRuntime,
}));

// The Codex CLI updater is replaced by a fake service (its logic is tested in
// codex-cli-updater.test.ts); here only the routes' wiring and errors.
const mockCodexCli = vi.hoisted(() => ({
  service: undefined as undefined | {
    view: ReturnType<typeof vi.fn>; setAutoUpdate: ReturnType<typeof vi.fn>; check: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>;
  },
}));
vi.mock("../codex-cli-updater.js", () => ({ getCodexCliUpdater: () => mockCodexCli.service }));

// ─── Mock tls-manager (constant only) ──────────────────────────────────────
vi.mock("../tls-manager.js", () => ({
  TLS_BRIDGE_HOSTNAME: "beacon.claude-ai.staging.ant.dev",
  ensureTlsCerts: vi.fn(async () => ({
    ok: false,
    caPath: "",
    certPath: "",
    keyPath: "",
    pemPath: "",
    reason: "test",
  })),
}));

// ─── Mock node:fs ──────────────────────────────────────────────────────────
// The update flow reads/writes the global install dir. We mock every fs call
// it uses so the test never touches the real filesystem.
const mockMkdtempSync = vi.hoisted(() => vi.fn(() => "/tmp/companion-update-mock"));
const mockMkdirSync = vi.hoisted(() => vi.fn());
const mockWriteFileSync = vi.hoisted(() => vi.fn());
const mockRmSync = vi.hoisted(() => vi.fn());
const mockCpSync = vi.hoisted(() => vi.fn());
const mockCopyFileSync = vi.hoisted(() => vi.fn());
const mockExistsSync = vi.hoisted(() => vi.fn(() => true));
vi.mock("node:fs", async () => {
  const actual = await vi.importActual<typeof import("node:fs")>("node:fs");
  return {
    ...actual,
    mkdtempSync: mockMkdtempSync,
    mkdirSync: mockMkdirSync,
    writeFileSync: mockWriteFileSync,
    rmSync: mockRmSync,
    cpSync: mockCpSync,
    copyFileSync: mockCopyFileSync,
    existsSync: mockExistsSync,
  };
});

import { Hono } from "hono";
import { getUsageLimits } from "../usage-limits.js";
import {
  getUpdateState,
  checkForUpdate,
  isUpdateAvailable,
  setUpdateInProgress,
} from "../update-checker.js";
import { registerSystemRoutes } from "./system-routes.js";
import { companionBus } from "../event-bus.js";

// ─── Helpers ───────────────────────────────────────────────────────────────

/** Build a mock CliLauncher with vi.fn() stubs for the methods used by system routes. */
function createMockLauncher() {
  return {
    getSession: vi.fn(() => undefined as any),
    isAlive: vi.fn(() => false),
  };
}

/** Build a mock WsBridge with vi.fn() stubs for the methods used by system routes. */
function createMockWsBridge() {
  return {
    getSession: vi.fn(() => undefined as any),
    getCodexRateLimits: vi.fn(() => null),
    injectUserMessage: vi.fn(),
    getOrCreateSession: vi.fn(),
  };
}

/** Build a mock TerminalManager with vi.fn() stubs for the methods used by system routes. */
function createMockTerminalManager() {
  return {
    getInfo: vi.fn(() => null as { id: string; cwd: string } | null),
    spawn: vi.fn(() => "terminal-123"),
    kill: vi.fn(),
  };
}

// ─── Test setup ────────────────────────────────────────────────────────────

let app: Hono;
let launcher: ReturnType<typeof createMockLauncher>;
let wsBridge: ReturnType<typeof createMockWsBridge>;
let terminalManager: ReturnType<typeof createMockTerminalManager>;
let resetRelaunchBudget: ReturnType<typeof vi.fn<(sessionId: string) => void>>;

beforeEach(() => {
  vi.clearAllMocks();
  // Reset fs mocks back to their default permissive behaviour so individual
  // tests can opt into a specific scenario.
  mockExistsSync.mockReturnValue(true);
  mockMkdtempSync.mockReturnValue("/tmp/companion-update-mock");

  launcher = createMockLauncher();
  wsBridge = createMockWsBridge();
  terminalManager = createMockTerminalManager();

  app = new Hono();
  const api = new Hono();
  registerSystemRoutes(api, {
    launcher: launcher as any,
    wsBridge: wsBridge as any,
    terminalManager: terminalManager as any,
    updateCheckStaleMs: 60_000,
    resetRelaunchBudget: (resetRelaunchBudget = vi.fn<(sessionId: string) => void>()),
  });
  app.route("/api", api);
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/usage-limits
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/usage-limits", () => {
  it("returns usage limits from the global getter", async () => {
    const limits = {
      five_hour: { utilization: 0.5, resets_at: "2026-01-01T00:00:00Z" },
      seven_day: null,
      extra_usage: null,
    };
    vi.mocked(getUsageLimits).mockResolvedValue(limits as any);

    const res = await app.request("/api/usage-limits");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.five_hour.utilization).toBe(0.5);
    expect(json.seven_day).toBeNull();
    expect(getUsageLimits).toHaveBeenCalled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/sessions/:id/usage-limits
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/sessions/:id/usage-limits", () => {
  it("returns codex rate limits when the session is a codex backend", async () => {
    // When the session's backendType is "codex", we should return mapped codex limits
    wsBridge.getSession.mockReturnValue({ backendType: "codex" } as any);
    wsBridge.getCodexRateLimits.mockReturnValue({
      primary: { usedPercent: 0.42, windowDurationMins: 300, resetsAt: 1700000000 },
      secondary: null,
    } as any);

    const res = await app.request("/api/sessions/codex-sess-1/usage-limits");

    expect(res.status).toBe(200);
    const json = await res.json();
    // Primary limit should be mapped to five_hour
    expect(json.five_hour).not.toBeNull();
    expect(json.five_hour.utilization).toBe(0.42);
    // Secondary was null, so seven_day should be null
    expect(json.seven_day).toBeNull();
    expect(json.extra_usage).toBeNull();
    // Should NOT have called getUsageLimits (we used codex-specific path)
    expect(getUsageLimits).not.toHaveBeenCalled();
  });

  it("returns empty limits when codex session has no rate limit data", async () => {
    wsBridge.getSession.mockReturnValue({ backendType: "codex" } as any);
    wsBridge.getCodexRateLimits.mockReturnValue(null);

    const res = await app.request("/api/sessions/codex-sess-2/usage-limits");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json).toEqual({ five_hour: null, seven_day: null, extra_usage: null });
  });

  // When codex rate limits have timestamps in epoch milliseconds (>1e12),
  // they should pass through without conversion.
  it("passes through millisecond timestamps from codex rate limits", async () => {
    wsBridge.getSession.mockReturnValue({ backendType: "codex" } as any);
    const msTimestamp = 1700000000000; // already in ms
    wsBridge.getCodexRateLimits.mockReturnValue({
      primary: { usedPercent: 0.8, windowDurationMins: 300, resetsAt: msTimestamp },
      secondary: { usedPercent: 0.3, windowDurationMins: 10080, resetsAt: msTimestamp },
    } as any);

    const res = await app.request("/api/sessions/codex-ms/usage-limits");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.five_hour.utilization).toBe(0.8);
    expect(json.five_hour.resets_at).toBe(new Date(msTimestamp).toISOString());
    expect(json.seven_day.utilization).toBe(0.3);
    expect(json.seven_day.resets_at).toBe(new Date(msTimestamp).toISOString());
  });

  it("falls back to global usage limits for non-codex sessions", async () => {
    // A claude-type session should use the global getUsageLimits
    wsBridge.getSession.mockReturnValue({ backendType: "claude" } as any);
    vi.mocked(getUsageLimits).mockResolvedValue({
      five_hour: { utilization: 0.1, resets_at: null },
      seven_day: null,
      extra_usage: null,
    } as any);

    const res = await app.request("/api/sessions/claude-sess-1/usage-limits");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.five_hour.utilization).toBe(0.1);
    expect(getUsageLimits).toHaveBeenCalled();
  });

  it("falls back to global usage limits when session is not found", async () => {
    // When wsBridge.getSession returns undefined, should still return global limits
    wsBridge.getSession.mockReturnValue(undefined);
    vi.mocked(getUsageLimits).mockResolvedValue({
      five_hour: null,
      seven_day: null,
      extra_usage: null,
    } as any);

    const res = await app.request("/api/sessions/unknown/usage-limits");

    expect(res.status).toBe(200);
    expect(getUsageLimits).toHaveBeenCalled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/update-check
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/update-check", () => {
  it("calls checkForUpdate when lastChecked is 0 (stale)", async () => {
    // lastChecked=0 means never checked, so it should trigger a refresh
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: null,
      lastChecked: 0,
      isServiceMode: false,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(false);

    const res = await app.request("/api/update-check");

    expect(res.status).toBe(200);
    expect(checkForUpdate).toHaveBeenCalled();
    const json = await res.json();
    expect(json.currentVersion).toBe("1.0.0");
    expect(json.updateAvailable).toBe(false);
    expect(json.channel).toBe("stable");
  });

  it("does NOT call checkForUpdate when lastChecked is recent (not stale)", async () => {
    // Set lastChecked to "now" so it is within the 60s stale window
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      lastChecked: Date.now(),
      isServiceMode: false,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(false);

    const res = await app.request("/api/update-check");

    expect(res.status).toBe(200);
    expect(checkForUpdate).not.toHaveBeenCalled();
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/update-check
// ═══════════════════════════════════════════════════════════════════════════

describe("POST /api/update-check", () => {
  it("always calls checkForUpdate regardless of staleness", async () => {
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);

    const res = await app.request("/api/update-check", { method: "POST" });

    expect(res.status).toBe(200);
    expect(checkForUpdate).toHaveBeenCalled();
    const json = await res.json();
    expect(json.updateAvailable).toBe(true);
    expect(json.isServiceMode).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/update
// ═══════════════════════════════════════════════════════════════════════════

describe("POST /api/update", () => {
  it("returns 400 when not running in service mode", async () => {
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: false,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });

    const res = await app.request("/api/update", { method: "POST" });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/service mode/i);
  });

  it("returns 400 when no update is available", async () => {
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "1.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(false);

    const res = await app.request("/api/update", { method: "POST" });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/no update/i);
  });

  it("returns 409 when an update is already in progress", async () => {
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: true,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);

    const res = await app.request("/api/update", { method: "POST" });

    expect(res.status).toBe(409);
    const json = await res.json();
    expect(json.error).toMatch(/already in progress/i);
  });

  it("starts the update when all preconditions are met", async () => {
    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);

    const res = await app.request("/api/update", { method: "POST" });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.message).toMatch(/restart/i);
    expect(setUpdateInProgress).toHaveBeenCalledWith(true);
  });

  // Exercises the async setTimeout callback inside the update handler.
  //
  // The new fork-aware flow:
  //   1. downloads the tarball from the fork's GitHub release page,
  //   2. extracts it with `tar xzf` (via Bun.spawn),
  //   3. swaps bin/server/dist + package.json in the global install dir,
  //   4. spawns the platform-appropriate restart command.
  //
  // We mock fetch, Bun.spawn, and all node:fs side effects so the test never
  // touches the real network or disk.
  it("downloads the tarball from the fork release and runs the install + restart flow", async () => {
    vi.useFakeTimers();

    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);

    // Pretend the Bun global install dir exists, and that the extracted
    // tarball contains the expected "package/" subdir.
    mockExistsSync.mockReturnValue(true);

    // fetch returns a tarball-shaped buffer (content doesn't matter — tar is
    // mocked too).
    const mockTarballBytes = new TextEncoder().encode("fake-tgz-bytes");
    const fetchSpy = vi.fn(async () => ({
      ok: true,
      status: 200,
      statusText: "OK",
      arrayBuffer: async () => mockTarballBytes.buffer,
    }));
    vi.stubGlobal("fetch", fetchSpy);

    // First spawn: tar extract. Second spawn: restart command.
    const mockSpawn = vi.fn()
      .mockReturnValueOnce({
        exited: Promise.resolve(0),
        stdout: new ReadableStream(),
        stderr: new ReadableStream(),
      })
      .mockReturnValueOnce({
        exited: Promise.resolve(0),
        stdout: new ReadableStream(),
        stderr: new ReadableStream(),
      });
    // @ts-expect-error -- Bun global mock
    globalThis.Bun = { spawn: mockSpawn };

    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => undefined as never);

    const res = await app.request("/api/update", { method: "POST" });
    expect(res.status).toBe(200);

    // Advance past the 100ms setTimeout that starts the install
    await vi.advanceTimersByTimeAsync(150);

    // Tarball was fetched from the fork's GitHub release URL.
    expect(fetchSpy).toHaveBeenCalledWith(
      "https://github.com/croll83/companion/releases/download/the-companion-v2.0.0/the-companion-2.0.0.tgz",
      expect.objectContaining({
        headers: expect.objectContaining({
          "User-Agent": expect.stringContaining("the-companion"),
        }),
      }),
    );

    // tar was invoked to extract the tarball.
    expect(mockSpawn).toHaveBeenCalledWith(
      expect.arrayContaining(["tar", "xzf"]),
      expect.anything(),
    );

    // Files were swapped into the global install dir (we don't assert exact
    // paths here — homedir() differs across environments).
    expect(mockCpSync).toHaveBeenCalled();
    expect(mockCopyFileSync).toHaveBeenCalled();

    // Advance past the 500ms exit timeout
    await vi.advanceTimersByTimeAsync(600);

    vi.useRealTimers();
    exitSpy.mockRestore();
    vi.unstubAllGlobals();
    // @ts-expect-error -- cleanup Bun global mock
    delete globalThis.Bun;
  });

  // When the tarball download fails (e.g. release asset missing or 404),
  // setUpdateInProgress should be reset so the user can retry.
  it("resets updateInProgress when tarball download fails", async () => {
    vi.useFakeTimers();

    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);
    mockExistsSync.mockReturnValue(true);

    const fetchSpy = vi.fn(async () => ({
      ok: false,
      status: 404,
      statusText: "Not Found",
      arrayBuffer: async () => new ArrayBuffer(0),
    }));
    vi.stubGlobal("fetch", fetchSpy);

    const mockSpawn = vi.fn();
    // @ts-expect-error -- Bun global mock
    globalThis.Bun = { spawn: mockSpawn };

    const res = await app.request("/api/update", { method: "POST" });
    expect(res.status).toBe(200);

    await vi.advanceTimersByTimeAsync(150);

    // After failed download, setUpdateInProgress should be called with false
    expect(setUpdateInProgress).toHaveBeenCalledWith(false);
    // tar should never be spawned because the download failed first.
    expect(mockSpawn).not.toHaveBeenCalled();

    vi.useRealTimers();
    vi.unstubAllGlobals();
    // @ts-expect-error -- cleanup Bun global mock
    delete globalThis.Bun;
  });

  // When the Bun global install dir doesn't exist on disk, the update should
  // fail fast with a clear error rather than silently writing into a
  // non-existent path.
  it("resets updateInProgress when global install dir cannot be resolved", async () => {
    vi.useFakeTimers();

    vi.mocked(getUpdateState).mockReturnValue({
      currentVersion: "1.0.0",
      latestVersion: "2.0.0",
      lastChecked: Date.now(),
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    vi.mocked(isUpdateAvailable).mockReturnValue(true);

    // existsSync returns false for everything — so the global install dir
    // resolver returns null and the flow aborts.
    mockExistsSync.mockReturnValue(false);

    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    const mockSpawn = vi.fn();
    // @ts-expect-error -- Bun global mock
    globalThis.Bun = { spawn: mockSpawn };

    const res = await app.request("/api/update", { method: "POST" });
    expect(res.status).toBe(200);

    await vi.advanceTimersByTimeAsync(150);

    expect(setUpdateInProgress).toHaveBeenCalledWith(false);
    expect(fetchSpy).not.toHaveBeenCalled();

    vi.useRealTimers();
    vi.unstubAllGlobals();
    // @ts-expect-error -- cleanup Bun global mock
    delete globalThis.Bun;
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/terminal
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/terminal", () => {
  it("returns active: false when no terminal is running", async () => {
    terminalManager.getInfo.mockReturnValue(null);

    const res = await app.request("/api/terminal");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.active).toBe(false);
  });

  it("returns terminal info when a terminal is running", async () => {
    terminalManager.getInfo.mockReturnValue({ id: "t-42", cwd: "/home/user" });

    const res = await app.request("/api/terminal");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.active).toBe(true);
    expect(json.terminalId).toBe("t-42");
    expect(json.cwd).toBe("/home/user");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/terminal/spawn
// ═══════════════════════════════════════════════════════════════════════════

describe("POST /api/terminal/spawn", () => {
  it("spawns a terminal and returns its id", async () => {
    terminalManager.spawn.mockReturnValue("new-terminal-id");

    const res = await app.request("/api/terminal/spawn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ cwd: "/workspace" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.terminalId).toBe("new-terminal-id");
    expect(terminalManager.spawn).toHaveBeenCalledWith("/workspace", undefined, undefined);
  });

  it("returns 400 when cwd is missing", async () => {
    const res = await app.request("/api/terminal/spawn", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/cwd/i);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/terminal/kill
// ═══════════════════════════════════════════════════════════════════════════

describe("POST /api/terminal/kill", () => {
  it("kills the specified terminal", async () => {
    const res = await app.request("/api/terminal/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ terminalId: "t-42" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(terminalManager.kill).toHaveBeenCalledWith("t-42");
  });

  it("returns 400 when terminalId is missing", async () => {
    const res = await app.request("/api/terminal/kill", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
    const json = await res.json();
    expect(json.error).toMatch(/terminalId/i);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// POST /api/sessions/:id/message
// ═══════════════════════════════════════════════════════════════════════════

describe("POST /api/sessions/:id/message", () => {
  it("injects a user message into a running session", async () => {
    launcher.getSession.mockReturnValue({ id: "sess-1" } as any);
    launcher.isAlive.mockReturnValue(true);

    const res = await app.request("/api/sessions/sess-1/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "hello world" }),
    });

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.sessionId).toBe("sess-1");
    expect(wsBridge.injectUserMessage).toHaveBeenCalledWith("sess-1", "hello world");
  });

  it("returns 404 when the session does not exist", async () => {
    launcher.getSession.mockReturnValue(undefined);

    const res = await app.request("/api/sessions/missing/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "hello" }),
    });

    expect(res.status).toBe(404);
    const json = await res.json();
    expect(json.error).toMatch(/not found/i);
  });

  // Changed on purpose (step 3, wake-ups): a dead, non-archived session used
  // to get 400 "not running". Now the message is queued in the bridge and
  // the CLI relaunched on its saved conversation (--resume / thread/resume),
  // with a fresh relaunch budget, so the message is delivered with context.
  it("queues the message and asks for a relaunch when the session is not running", async () => {
    launcher.getSession.mockReturnValue({ id: "sess-1" } as any);
    launcher.isAlive.mockReturnValue(false);
    const relaunches: string[] = [];
    const onRelaunch = ({ sessionId }: { sessionId: string }) => { relaunches.push(sessionId); };
    companionBus.on("session:relaunch-needed", onRelaunch);

    try {
      const res = await app.request("/api/sessions/sess-1/message", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: "hello" }),
      });

      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true, sessionId: "sess-1", delivery: "queued" });
      expect(wsBridge.getOrCreateSession).toHaveBeenCalledWith("sess-1", undefined);
      expect(wsBridge.injectUserMessage).toHaveBeenCalledWith("sess-1", "hello");
      expect(resetRelaunchBudget).toHaveBeenCalledWith("sess-1");
      expect(relaunches).toEqual(["sess-1"]);
    } finally {
      companionBus.off("session:relaunch-needed", onRelaunch);
    }
  });

  // An archived session is never relaunched behind the user's back.
  it("returns 409 for an archived session", async () => {
    launcher.getSession.mockReturnValue({ id: "sess-1", archived: true } as any);

    const res = await app.request("/api/sessions/sess-1/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "hello" }),
    });

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/archived/i);
    expect(wsBridge.injectUserMessage).not.toHaveBeenCalled();
  });

  it("returns 400 when content is missing or empty", async () => {
    launcher.getSession.mockReturnValue({ id: "sess-1" } as any);
    launcher.isAlive.mockReturnValue(true);

    // Empty content field
    const res1 = await app.request("/api/sessions/sess-1/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: "   " }),
    });
    expect(res1.status).toBe(400);
    const json1 = await res1.json();
    expect(json1.error).toMatch(/content/i);

    // Missing content field entirely
    const res2 = await app.request("/api/sessions/sess-1/message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res2.status).toBe(400);
    const json2 = await res2.json();
    expect(json2.error).toMatch(/content/i);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/system/hosts-check
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/system/hosts-check", () => {
  // Happy path: when /etc/hosts has the expected mapping, the API returns
  // ok=true plus the path/suggestion so the UI can surface a non-error
  // confirmation if desired.
  it("returns ok=true when checkHostsEntry succeeds", async () => {
    mockCheckHostsEntry.mockReturnValue({
      ok: true,
      hostsPath: "/etc/hosts",
      suggestedCommand: "sudo bash -c 'echo \"127.0.0.1 beacon.claude-ai.staging.ant.dev\" >> /etc/hosts'",
    });

    const res = await app.request("/api/system/hosts-check");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.hostsPath).toBe("/etc/hosts");
    expect(json.hostname).toBe("beacon.claude-ai.staging.ant.dev");
    expect(mockCheckHostsEntry).toHaveBeenCalledWith("beacon.claude-ai.staging.ant.dev");
  });

  // Negative path: the front-end uses ok=false + suggestedCommand to render
  // the configuration banner with a copy-paste command for the user.
  it("returns ok=false and surfaces the suggestedCommand when mapping is missing", async () => {
    mockCheckHostsEntry.mockReturnValue({
      ok: false,
      hostsPath: "/etc/hosts",
      suggestedCommand: "sudo bash -c 'echo \"127.0.0.1 beacon.claude-ai.staging.ant.dev\" >> /etc/hosts'",
    });

    const res = await app.request("/api/system/hosts-check");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(false);
    expect(json.suggestedCommand).toContain("beacon.claude-ai.staging.ant.dev");
  });

  // The endpoint accepts an optional `?hostname=` override so future
  // allowlist additions can be probed without code changes.
  it("forwards the ?hostname= query param to checkHostsEntry", async () => {
    mockCheckHostsEntry.mockReturnValue({
      ok: true,
      hostsPath: "/etc/hosts",
      suggestedCommand: "ignored",
    });

    const res = await app.request("/api/system/hosts-check?hostname=claude.fedstart.com");
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.hostname).toBe("claude.fedstart.com");
    expect(mockCheckHostsEntry).toHaveBeenCalledWith("claude.fedstart.com");
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// GET /api/system/bun-runtime-check
// ═══════════════════════════════════════════════════════════════════════════

describe("GET /api/system/bun-runtime-check", () => {
  // Outdated Bun: the endpoint passes the check result through unchanged so
  // the BunRuntimeAlert banner can show the version and the minimum.
  it("returns the outdated check result plus isServiceMode", async () => {
    // Earlier tests may leave a service-mode state behind (clearAllMocks keeps
    // implementations), so pin foreground mode explicitly.
    vi.mocked(getUpdateState).mockReturnValueOnce({
      currentVersion: "1.0.0",
      latestVersion: null,
      lastChecked: 0,
      isServiceMode: false,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    mockCheckBunRuntime.mockReturnValue({ version: "1.3.9", minimum: "1.4.0", ok: false, reason: "outdated" });

    const res = await app.request("/api/system/bun-runtime-check");

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      version: "1.3.9",
      minimum: "1.4.0",
      ok: false,
      reason: "outdated",
      isServiceMode: false,
    });
    expect(mockCheckBunRuntime).toHaveBeenCalledTimes(1);
  });

  // In service mode the banner suggests `the-companion restart`, so the
  // endpoint must surface the update-checker's service-mode flag.
  it("reports isServiceMode=true when running as a service", async () => {
    vi.mocked(getUpdateState).mockReturnValueOnce({
      currentVersion: "1.0.0",
      latestVersion: null,
      lastChecked: 0,
      isServiceMode: true,
      checking: false,
      updateInProgress: false,
      channel: "stable",
    });
    mockCheckBunRuntime.mockReturnValue({ version: "1.4.2", minimum: "1.4.0", ok: true, reason: "ok" });

    const res = await app.request("/api/system/bun-runtime-check");

    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.isServiceMode).toBe(true);
  });
});

// ═══════════════════════════════════════════════════════════════════════════
// /api/system/codex-cli
// ═══════════════════════════════════════════════════════════════════════════

describe("/api/system/codex-cli", () => {
  const view = { installed: "0.175.0", latest: "0.176.0", updateAvailable: true, canUpdate: true, autoUpdate: true };

  it("answers 503 when the server has no updater", async () => {
    mockCodexCli.service = undefined;
    for (const [method, path] of [["GET", ""], ["PUT", ""], ["POST", "/check"], ["POST", "/update"]]) {
      const res = await app.request(`/api/system/codex-cli${path}`, { method, headers: { "Content-Type": "application/json" }, body: method === "GET" ? undefined : "{}" });
      expect(res.status).toBe(503);
    }
  });

  // The settings panel reads the view, flips the switch, checks and updates.
  it("returns the view, sets auto-update, checks and updates", async () => {
    mockCodexCli.service = {
      view: vi.fn(() => view),
      setAutoUpdate: vi.fn((on: boolean) => ({ ...view, autoUpdate: on })),
      check: vi.fn(async () => view),
      update: vi.fn(async () => ({ ...view, installed: "0.176.0", updateAvailable: false })),
    };
    expect(await (await app.request("/api/system/codex-cli")).json()).toEqual(view);
    const bad = await app.request("/api/system/codex-cli", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ autoUpdate: "yes" }) });
    expect(bad.status).toBe(400);
    const put = await app.request("/api/system/codex-cli", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ autoUpdate: false }) });
    expect((await put.json()).autoUpdate).toBe(false);
    expect(await (await app.request("/api/system/codex-cli/check", { method: "POST" })).json()).toEqual(view);
    expect((await (await app.request("/api/system/codex-cli/update", { method: "POST" })).json()).installed).toBe("0.176.0");
  });

  // An npm install cannot be updated by Companion: the reason comes back as 409.
  it("answers 409 with the reason when the update is refused", async () => {
    mockCodexCli.service = {
      view: vi.fn(() => view), setAutoUpdate: vi.fn(), check: vi.fn(),
      update: vi.fn(async () => { throw new Error("This Codex install is not the standalone one"); }),
    };
    const res = await app.request("/api/system/codex-cli/update", { method: "POST" });
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/not the standalone one/);
  });
});


describe("GET /api/sessions/:id/chat", () => {
  // A wearable only needs recent top-level text, even when tools return large files.
  it.each(["claude", "codex"])("limits %s chat and excludes private blocks", async (backend) => {
    launcher.getSession.mockReturnValue({ backend } as any);
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      ...Array.from({ length: 14 }, (_, i) => ({ type: "user_message", content: String(i) })),
      { type: "assistant", parent_tool_use_id: "tool", message: { content: [{ type: "text", text: "hidden" }] } },
      { type: "assistant", message: { content: [
        { type: "thinking", thinking: "hidden" }, { type: "tool_use", input: {} },
        { type: "text", text: "answer" }, { type: "text", text: "x".repeat(3000) },
      ] } },
    ] } as any);
    const response = await app.request("/api/sessions/example/chat");
    const chat = await response.json();
    expect(chat).toHaveLength(12);
    expect(chat[0]).toEqual({ role: "user", text: "3" });
    expect(chat[11]).toEqual({ role: "assistant", text: "answer\n" + "x".repeat(1992) + "…" });
  });

  // Prevent a stale wearable shortcut from exposing archived conversations.
  it("rejects archived or unknown sessions and handles empty history", async () => {
    for (const info of [undefined, { archived: true }]) {
      launcher.getSession.mockReturnValue(info);
      expect((await app.request("/api/sessions/example/chat")).status).toBe(404);
    }
    launcher.getSession.mockReturnValue({});
    expect(await (await app.request("/api/sessions/example/chat")).json()).toEqual([]);
  });
});

describe("GET /api/sessions/:id/notification", () => {
  // Count visible characters, keeping emoji and accents intact on small displays.
  it.each(["claude", "codex"])("limits %s previews to five graphemes and honors renames", async (backend) => {
    launcher.getSession.mockReturnValue({ backend, name: "Old" } as any);
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      { type: "assistant", message: { content: [{ type: "thinking", thinking: "hidden" },
        { type: "text", text: " ## **👍🏽éllo world" }] } },
      { type: "assistant", parent_tool_use_id: "tool", message: { content: [{ type: "text", text: "hidden" }] } },
    ] } as any);
    const res = await app.request("/api/sessions/named/notification");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ title: "My title", preview: "👍🏽éllo" });
  });

  // Expanded alerts use only the last assistant paragraph, never an older event or tool.
  it.each(["claude", "codex"])("returns a clean first paragraph for %s on request", async (backend) => {
    launcher.getSession.mockReturnValue({ backend, name: "Old" } as any);
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      { type: "user_message", content: "private" },
      { type: "assistant", message: { content: [{ type: "thinking", thinking: "hidden" },
        { type: "text", text: "## **Done** 👍🏽\r\nSee [details](https://example.org).\r\n\r\nPrivate second paragraph." }] } },
      { type: "assistant", parent_tool_use_id: "tool", message: { content: [{ type: "text", text: "hidden" }] } },
    ] } as any);
    const res = await app.request("/api/sessions/named/notification?format=paragraph");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ title: "My title", preview: "Done 👍🏽 See details.", format: "paragraph" });
  });

  // Long strings and code should not fill the notification with raw data.
  it.each([
    ["👍🏽".repeat(501), "👍🏽".repeat(500) + "…"],
    ["word ".repeat(110), "word ".repeat(100).trimEnd() + "…"],
    ["Summary\n```js\nexample\n```", "Summary"],
    ["~~~\nexample\n~~~", ""],
  ])("bounds an expanded preview %#", async (text, preview) => {
    launcher.getSession.mockReturnValue({});
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      { type: "assistant", message: { content: [{ type: "text", text }] } },
    ] } as any);
    const response = await app.request("/api/sessions/example/notification?format=paragraph");
    expect((await response.json()).preview).toBe(preview);
  });

  // Delayed pushes must never expose the user's prompt or an earlier turn.
  it("falls back safely without a current reply", async () => {
    const read = () => app.request("/api/sessions/example/notification");
    for (const info of [undefined, { archived: true }]) {
      launcher.getSession.mockReturnValue(info);
      expect((await read()).status).toBe(404);
    }
    launcher.getSession.mockReturnValue({});
    wsBridge.getSession.mockReturnValue(undefined);
    expect(await (await read()).json()).toEqual({ title: "Companion", preview: "" });
    launcher.getSession.mockReturnValue({ name: "Demo" });
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      { type: "assistant", message: { content: [{ type: "text", text: "old" }] } },
      { type: "user_message", content: "private" },
      { type: "assistant", message: { content: [{ type: "tool_use", input: {} }] } },
    ] } as any);
    expect(await (await read()).json()).toEqual({ title: "Demo", preview: "" });
  });
});

describe("Wearable conversations", () => {
  // A single turn may span many assistant events and exceed the compact chat limits.
  it("keeps the two most recent turns without clipping long answers", async () => {
    launcher.getSession.mockReturnValue({});
    const answer = { type: "assistant", message: { content: [{ type: "text", text: "a".repeat(2200) }] } };
    wsBridge.getSession.mockReturnValue({ messageHistory: [
      { type: "user_message", content: "old" }, answer, { type: "user_message", content: "first" },
      ...Array(14).fill(answer), { type: "user_message", content: "last" }, answer,
    ] } as any);
    const chat = await (await app.request("/api/sessions/example/chat?turns=2")).json();
    expect(chat).toHaveLength(17);
    expect(chat[0].text).toBe("first");
    expect(chat.at(-1).text).toHaveLength(2200);
  });

  // Use the normal bridge for both backends. Client-supplied paths must never reach the agent.
  it.each(["claude", "codex"])("sends a bounded attachment to %s only after validation", async (backend) => {
    launcher.getSession.mockReturnValue({ backendType: backend });
    launcher.isAlive.mockReturnValue(true);
    const post = (mime: string, data = "AQID") => app.request("/api/sessions/example/message/media", {
      method: "POST", body: JSON.stringify({ content: "inspect", mime, data, path: "untrusted" }),
    });
    expect((await post("text/html")).status).toBe(400);
    expect((await post("image/png", "!!!!")).status).toBe(400);
    expect(wsBridge.injectUserMessage).not.toHaveBeenCalled();
    expect((await post("image/jpeg")).status).toBe(200);
    expect(wsBridge.injectUserMessage).toHaveBeenCalledWith("example", "inspect",
      { name: "capture.jpg", media_type: "image/jpeg", data: "AQID" });
    launcher.getSession.mockReturnValue({ archived: true });
    expect((await post("video/mp4")).status).toBe(409);
  });
});
