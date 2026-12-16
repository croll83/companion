import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdirSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { join } from "node:path";

/**
 * Codex CLI updates (codex-cli-updater.ts). Companion never runs the Codex
 * terminal UI, so the CLI never updated itself and new models stayed hidden
 * (the models endpoint answers per CLI version). Validated with fakes for the
 * registry, the binary and `codex update`:
 *  - the daily check records the latest version and, with auto-update on (the
 *    default) and a standalone install behind, updates and reads the new protocol;
 *  - a manual "Check now" never updates; npm/Homebrew installs are never updated;
 *  - failures (registry, update) are recorded and shown, not thrown;
 *  - a new CLI that does not start with Companion's flags is put back to the
 *    previous one, and not tried again every day (0.178 stopped every session);
 *  - the switch and the state persist in COMPANION_HOME/codex-cli.json.
 */

const h = vi.hoisted(() => ({ home: `/tmp/codex-cli-updater-test-${process.pid}-${Date.now()}` }));
vi.mock("./paths.js", () => ({
  get COMPANION_HOME() {
    return h.home;
  },
}));

// The real one starts a Codex process (codex-launch-probe.test.ts).
vi.mock("./codex-launch-probe.js", () => ({ probeCodexLaunch: vi.fn(async () => null) }));

import { CODEX_NPM_LATEST_URL, CodexCliUpdater, getCodexCliUpdater, isStandaloneInstall, readCodexCliState, setCodexCliUpdater } from "./codex-cli-updater.js";

const STANDALONE = "/home/u/.codex/packages/standalone/releases/0.175.0-x86_64/bin/codex";
const NOW = Date.UTC(2026, 11, 10, 9);

function setup(opts: { installed?: string; latest?: string | Error; bin?: string | null; updateTo?: string | Error } = {}) {
  let installed = opts.installed ?? "0.175.0";
  const fetch = vi.fn(async (url: string) => {
    expect(url).toBe(CODEX_NPM_LATEST_URL);
    if (opts.latest instanceof Error) throw opts.latest;
    return Response.json({ version: opts.latest ?? "0.176.0" });
  }) as unknown as typeof globalThis.fetch;
  const runUpdate = vi.fn(async () => {
    if (opts.updateTo instanceof Error) throw opts.updateTo;
    installed = opts.updateTo ?? opts.latest as string ?? "0.176.0";
  });
  const loadProtocol = vi.fn(async () => null);
  const updater = new CodexCliUpdater({
    now: () => NOW,
    fetch,
    binary: () => (opts.bin === undefined ? STANDALONE : opts.bin),
    version: () => installed,
    runUpdate,
    loadProtocol,
  });
  return { updater, runUpdate, loadProtocol, fetch };
}

beforeEach(() => {
  rmSync(h.home, { recursive: true, force: true });
  mkdirSync(h.home, { recursive: true });
});
afterAll(() => rmSync(h.home, { recursive: true, force: true }));

describe("codex CLI updater", () => {
  it("recognises the standalone install", () => {
    expect(isStandaloneInstall(STANDALONE)).toBe(true);
    expect(isStandaloneInstall("/usr/lib/node_modules/@openai/codex/bin/codex.js")).toBe(false);
    expect(isStandaloneInstall(null)).toBe(false);
  });

  it("updates a standalone install that is behind on the daily check, then reads the new protocol", async () => {
    const { updater, runUpdate, loadProtocol } = setup();
    const view = await updater.check({ autoUpdate: true });
    expect(runUpdate).toHaveBeenCalledWith(STANDALONE);
    expect(loadProtocol).toHaveBeenCalledWith("0.176.0");
    expect(view).toMatchObject({ installed: "0.176.0", latest: "0.176.0", updateAvailable: false, lastUpdate: { at: NOW, from: "0.175.0", to: "0.176.0", ok: true } });
    expect(readCodexCliState().lastUpdate?.ok).toBe(true);
  });

  it("only checks on 'Check now', and when auto-update is off", async () => {
    const manual = setup();
    const v = await manual.updater.check();
    expect(manual.runUpdate).not.toHaveBeenCalled();
    expect(v).toMatchObject({ updateAvailable: true, canUpdate: true, manualCommand: "codex update" });
    const off = setup();
    expect(off.updater.setAutoUpdate(false).autoUpdate).toBe(false);
    await off.updater.check({ autoUpdate: true });
    expect(off.runUpdate).not.toHaveBeenCalled();
    expect(JSON.parse(readFileSync(join(h.home, "codex-cli.json"), "utf-8")).autoUpdate).toBe(false);
  });

  it("never updates an npm or Homebrew install, and says what to run", async () => {
    const { updater, runUpdate } = setup({ bin: "/usr/local/bin/codex" });
    const v = await updater.check({ autoUpdate: true });
    expect(runUpdate).not.toHaveBeenCalled();
    expect(v).toMatchObject({ canUpdate: false, manualCommand: "npm install -g @openai/codex@latest" });
    await expect(updater.update()).rejects.toThrow(/not the standalone one/);
  });

  it("records a failed registry check and a failed update", async () => {
    const down = setup({ latest: new Error("ENOTFOUND") });
    const v = await down.updater.check({ autoUpdate: true });
    expect(v.lastCheck).toMatchObject({ at: NOW, latest: null, error: "ENOTFOUND" });
    expect(down.runUpdate).not.toHaveBeenCalled();

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const broken = setup({ updateTo: Object.assign(new Error("exit 1"), { stderr: "download failed\n" }) });
    const after = await broken.updater.update();
    expect(after.lastUpdate).toMatchObject({ ok: false, from: "0.175.0", to: "0.175.0", error: "download failed" });
    warn.mockRestore();
  });

  it("accepts an update that found nothing newer, and flags one that went back", async () => {
    const { updater } = setup({ updateTo: "0.175.0" });
    await updater.check();
    expect((await updater.update()).lastUpdate).toMatchObject({ ok: true, from: "0.175.0", to: "0.175.0" });
    const older = setup({ installed: "0.175.0", updateTo: "0.170.0" });
    expect((await older.updater.update()).lastUpdate).toMatchObject({ ok: false, error: "codex update ran but the version went from 0.175.0 to 0.170.0" });
  });

  it("rejects a registry answer without a version", async () => {
    const bad = setup();
    (bad.fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => Response.json({}));
    expect((await bad.updater.check()).lastCheck?.error).toMatch(/without a version/);
    (bad.fetch as unknown as ReturnType<typeof vi.fn>).mockImplementation(async () => new Response("x", { status: 503 }));
    expect((await bad.updater.check()).lastCheck?.error).toMatch(/HTTP 503/);
  });

  /** A standalone install on disk, as the official installer lays it out: 0.175 selected, 0.176 one update away. */
  function standalone(probe: (bin: string) => Promise<string | null>) {
    const root = join(h.home, ".codex/packages/standalone");
    for (const v of ["0.175.0", "0.176.0"]) {
      mkdirSync(join(root, "releases", v, "bin"), { recursive: true });
      writeFileSync(join(root, "releases", v, "bin/codex"), v);
    }
    const current = join(root, "current");
    symlinkSync(join(root, "releases/0.175.0"), current);
    const bin = join(h.home, "codex");
    symlinkSync(join(current, "bin/codex"), bin);
    const loadProtocol = vi.fn(async () => null);
    const runUpdate = vi.fn(async () => {
      rmSync(current);
      symlinkSync(join(root, "releases/0.176.0"), current);
    });
    const updater = new CodexCliUpdater({
      now: () => NOW,
      fetch: (async () => Response.json({ version: "0.176.0" })) as unknown as typeof globalThis.fetch,
      binary: () => bin,
      version: () => readFileSync(bin, "utf-8"),
      runUpdate,
      probe,
      loadProtocol,
    });
    return { updater, runUpdate, loadProtocol, current };
  }
  const versionOf = (bin: string) => readFileSync(bin, "utf-8");

  it("goes back to the previous version when the new one does not start, and does not retry it daily", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const probe = vi.fn(async (bin: string) => (versionOf(bin) === "0.176.0" ? "unknown configuration field" : null));
    const { updater, runUpdate, loadProtocol, current } = standalone(probe);
    const view = await updater.check({ autoUpdate: true });
    expect(readlinkSync(current)).toMatch(/releases\/0\.175\.0$/);
    expect(view.installed).toBe("0.175.0");
    expect(view.lastUpdate).toEqual({ at: NOW, from: "0.175.0", to: "0.175.0", ok: false, refused: "0.176.0", error: "unknown configuration field" });
    expect(loadProtocol).toHaveBeenCalledWith("0.175.0");

    // The next daily check leaves it alone; "Update" in the settings tries again.
    await updater.check({ autoUpdate: true });
    expect(runUpdate).toHaveBeenCalledTimes(1);
    probe.mockResolvedValue(null);
    expect((await updater.update()).lastUpdate).toMatchObject({ ok: true, to: "0.176.0" });
    expect(readCodexCliState().refused).toBeUndefined();
    warn.mockRestore();
  });

  // The installer selects the new version, then can still fail (a read-only
  // shell profile, the timeout): the new CLI is in use all the same.
  it("checks the new version even when codex update failed after installing it", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { updater, runUpdate } = standalone(async (bin) => (versionOf(bin) === "0.176.0" ? "unknown field" : null));
    const install = runUpdate.getMockImplementation()!;
    runUpdate.mockImplementation(async () => { await install(); throw new Error("cannot write ~/.profile"); });
    const view = await updater.check({ autoUpdate: true });
    expect(view).toMatchObject({ installed: "0.175.0", lastUpdate: { ok: false, refused: "0.176.0", error: "unknown field" } });
    warn.mockRestore();
  });

  it("reports a failed codex update as such when the version it installed starts", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { updater, runUpdate } = standalone(async () => null);
    const install = runUpdate.getMockImplementation()!;
    runUpdate.mockImplementation(async () => { await install(); throw new Error("cannot write ~/.profile"); });
    expect((await updater.update()).lastUpdate).toEqual({ at: NOW, from: "0.175.0", to: "0.176.0", ok: false, error: "cannot write ~/.profile" });
    warn.mockRestore();
  });

  it("tries a refused version again with another Companion version, which may know its flags", async () => {
    writeFileSync(join(h.home, "codex-cli.json"), JSON.stringify({ refused: { version: "0.176.0", companion: "0.0.1" } }));
    const { updater, runUpdate } = standalone(async () => null);
    expect((await updater.check({ autoUpdate: true })).installed).toBe("0.176.0");
    expect(runUpdate).toHaveBeenCalledTimes(1);
  });

  it("keeps the update when the previous version fails the same check, and says the check failed", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { updater, current } = standalone(async () => "node: not found");
    const view = await updater.check({ autoUpdate: true });
    expect(realpathSync(current)).toMatch(/0\.176\.0$/);
    expect(view.lastUpdate).toMatchObject({ ok: true, to: "0.176.0", error: "node: not found" });
    warn.mockRestore();
  });

  it("schedules the first check and the daily one, and stops them", () => {
    vi.useFakeTimers();
    try {
      const { updater, fetch, loadProtocol } = setup();
      updater.start();
      expect(loadProtocol).toHaveBeenCalledWith("0.175.0");
      vi.advanceTimersByTime(60_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      updater.stop();
      vi.advanceTimersByTime(48 * 3600_000);
      expect(fetch).toHaveBeenCalledTimes(1);
      setCodexCliUpdater(updater);
      expect(getCodexCliUpdater()).toBe(updater);
      setCodexCliUpdater(undefined);
    } finally {
      vi.useRealTimers();
    }
  });
});
