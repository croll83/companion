/**
 * Keeps the Codex CLI up to date.
 *
 * Companion only ever runs `codex app-server`, which never updates itself
 * (the terminal UI does, on launch). Codex's models endpoint returns only the
 * models the calling CLI version supports, so a CLI left behind silently hides
 * new models (it stayed on 0.161 for six weeks while GPT-6.2 came out).
 *
 * Every day (and on demand) the installed version is compared with the latest
 * published one (npm registry, `@openai/codex`). A standalone install (the
 * official installer, under ~/.codex/packages/standalone) is updated with
 * `codex update` when auto-update is on (the default): each version lives in
 * its own folder, so sessions already running keep their binary and only new
 * sessions get the new one. Other installs (npm, Homebrew) only get a notice
 * with the command to run. After an update the new CLI's protocol is read
 * (codex-protocol-runtime.ts), so its new methods are known at once and the
 * settings can list what Companion does not use yet.
 *
 * Before that the new CLI is started once the way a session is
 * (codex-launch-probe.ts): 0.178 refused a flag Companion passed, and the
 * automatic update stopped every Codex session. If it does not start, the
 * previous version (still on disk) is selected again and that version is not
 * installed automatically any more by this Companion version.
 *
 * State (auto-update switch, last check, last update) is in
 * COMPANION_HOME/codex-cli.json.
 */
import { execFile, type ExecFileOptions } from "node:child_process";
import { readFileSync, readlinkSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { COMPANION_HOME } from "./paths.js";
import { getEnrichedPath, resolveBinary } from "./path-resolver.js";
import { compareVersions, runningCodexVersion } from "./codex-models.js";
import { probeCodexLaunch } from "./codex-launch-probe.js";
import { getCurrentVersion } from "./update-checker.js";
import { codexProtocolNews, loadCodexProtocol, type CodexProtocolNews } from "./codex-protocol-runtime.js";

/** Resolved at call time: tests replace node:child_process without execFile. */
const run = (file: string, args: string[], opts: ExecFileOptions): Promise<unknown> => promisify(execFile)(file, args, opts);

export const CODEX_NPM_LATEST_URL = "https://registry.npmjs.org/@openai/codex/latest";
const DAY_MS = 24 * 60 * 60 * 1000;
const FIRST_CHECK_DELAY_MS = 60_000;
const UPDATE_TIMEOUT_MS = 5 * 60_000;

export interface CodexCliUpdate {
  at: number;
  from: string | null;
  to: string | null;
  ok: boolean;
  /** Why it failed; with `ok`, why the start check of the new version failed. */
  error?: string;
  /** The new version did not start with Companion's flags: `from` is in use again. */
  refused?: string;
}

export interface CodexCliState {
  autoUpdate: boolean;
  lastCheck?: { at: number; latest: string | null; error?: string };
  lastUpdate?: CodexCliUpdate;
  /** A version that does not start with this Companion version: the daily check skips it. */
  refused?: { version: string; companion: string };
}

export interface CodexCliView {
  installed: string | null;
  latest: string | null;
  updateAvailable: boolean;
  /** A standalone install Companion can update itself. */
  canUpdate: boolean;
  /** What to run by hand when Companion cannot update it. */
  manualCommand: string;
  autoUpdate: boolean;
  checking: boolean;
  updating: boolean;
  lastCheck?: CodexCliState["lastCheck"];
  lastUpdate?: CodexCliUpdate;
  /** Methods the installed CLI offers that Companion was not built against; null until read. */
  news: CodexProtocolNews | null;
}

function statePath(): string {
  return join(COMPANION_HOME, "codex-cli.json");
}

export function readCodexCliState(): CodexCliState {
  try {
    const raw = JSON.parse(readFileSync(statePath(), "utf-8")) as Partial<CodexCliState>;
    return { ...raw, autoUpdate: raw.autoUpdate !== false };
  } catch {
    return { autoUpdate: true };
  }
}

function saveState(state: CodexCliState): void {
  mkdirSync(dirname(statePath()), { recursive: true });
  writeFileSync(statePath(), `${JSON.stringify(state, null, 2)}\n`);
}

/** Installed by the official standalone installer (the one `codex update` manages). */
export function isStandaloneInstall(binPath: string | null): boolean {
  if (!binPath) return false;
  let real = binPath;
  try {
    real = realpathSync(binPath);
  } catch {
    /* keep the path as given */
  }
  return /[\\/]\.codex[\\/]packages[\\/]standalone[\\/]/.test(real);
}

export interface CodexCliDeps {
  now?: () => number;
  fetch?: typeof fetch;
  binary?: () => string | null;
  version?: () => string | null;
  /** Runs `codex update`; throws with the output on failure. */
  runUpdate?: (bin: string) => Promise<void>;
  /** Why a CLI does not start as Companion starts it, or null (default: codex-launch-probe). */
  probe?: (bin: string) => Promise<string | null>;
  /** Reads the protocol of a CLI version (default: codex-protocol-runtime). */
  loadProtocol?: (version: string | null) => Promise<unknown>;
}

const runUpdateWithCli = async (bin: string) => {
  await run(bin, ["update"], { timeout: UPDATE_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, PATH: getEnrichedPath() } });
};

/**
 * The link that selects the standalone version (`standalone/current`), with
 * what it points at; null when the install is not laid out that way.
 */
function selectedRelease(bin: string): { link: string; target: string; bin: string } | null {
  try {
    const real = realpathSync(bin);
    const root = /^(.*[\\/]packages[\\/]standalone)[\\/]releases[\\/]/.exec(real)?.[1];
    if (!root) return null;
    const link = join(root, "current");
    return { link, target: readlinkSync(link), bin: real };
  } catch {
    return null;
  }
}

/** Point the link back, in one step: there is no moment without a Codex. */
function selectRelease(link: string, target: string): void {
  const next = `${link}.companion`;
  rmSync(next, { force: true });
  symlinkSync(target, next);
  renameSync(next, link);
}

let instance: CodexCliUpdater | undefined;
export function setCodexCliUpdater(u: CodexCliUpdater | undefined): void {
  instance = u;
}
export function getCodexCliUpdater(): CodexCliUpdater | undefined {
  return instance;
}

export class CodexCliUpdater {
  private now: () => number;
  private fetchImpl: typeof fetch;
  private binary: () => string | null;
  private version: () => string | null;
  private runUpdate: (bin: string) => Promise<void>;
  private probe: (bin: string) => Promise<string | null>;
  private loadProtocol: (version: string | null) => Promise<unknown>;
  private checking = false;
  private updating = false;
  private timers: ReturnType<typeof setTimeout>[] = [];

  constructor(deps: CodexCliDeps = {}) {
    this.now = deps.now ?? Date.now;
    this.fetchImpl = deps.fetch ?? fetch;
    this.binary = deps.binary ?? (() => resolveBinary("codex"));
    this.version = deps.version ?? runningCodexVersion;
    this.runUpdate = deps.runUpdate ?? runUpdateWithCli;
    this.probe = deps.probe ?? ((bin) => probeCodexLaunch(bin));
    this.loadProtocol = deps.loadProtocol ?? ((v) => loadCodexProtocol(v));
  }

  /** Read the installed protocol now, check a minute after start, then every day. */
  start(): void {
    void this.loadProtocol(this.version()).catch(() => {});
    this.timers.push(setTimeout(() => void this.check({ autoUpdate: true }), FIRST_CHECK_DELAY_MS));
    this.timers.push(setInterval(() => void this.check({ autoUpdate: true }), DAY_MS));
  }

  stop(): void {
    for (const t of this.timers) clearTimeout(t);
    this.timers = [];
  }

  view(): CodexCliView {
    const state = readCodexCliState();
    const installed = this.version();
    const latest = state.lastCheck?.latest ?? null;
    const bin = this.binary();
    return {
      installed,
      latest,
      updateAvailable: !!(installed && latest && compareVersions(latest, installed) > 0),
      canUpdate: isStandaloneInstall(bin),
      manualCommand: isStandaloneInstall(bin) ? "codex update" : "npm install -g @openai/codex@latest",
      autoUpdate: state.autoUpdate,
      checking: this.checking,
      updating: this.updating,
      ...(state.lastCheck ? { lastCheck: state.lastCheck } : {}),
      ...(state.lastUpdate ? { lastUpdate: state.lastUpdate } : {}),
      news: codexProtocolNews(),
    };
  }

  setAutoUpdate(on: boolean): CodexCliView {
    saveState({ ...readCodexCliState(), autoUpdate: on });
    return this.view();
  }

  private async latestVersion(): Promise<string> {
    const res = await this.fetchImpl(CODEX_NPM_LATEST_URL, {
      headers: { Accept: "application/json", "User-Agent": "the-companion-codex-check" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) throw new Error(`npm registry answered HTTP ${res.status}`);
    const v = ((await res.json()) as { version?: unknown }).version;
    if (typeof v !== "string" || !/^\d+\.\d+\.\d+/.test(v)) throw new Error("npm registry answered without a version");
    return v;
  }

  /**
   * Compare with the latest version; with `autoUpdate` (the scheduled check)
   * and the switch on, update a standalone install that is behind.
   */
  async check(opts: { autoUpdate?: boolean } = {}): Promise<CodexCliView> {
    if (this.checking || this.updating) return this.view();
    this.checking = true;
    try {
      const state = readCodexCliState();
      try {
        state.lastCheck = { at: this.now(), latest: await this.latestVersion() };
      } catch (err) {
        state.lastCheck = { at: this.now(), latest: state.lastCheck?.latest ?? null, error: err instanceof Error ? err.message : String(err) };
      }
      saveState(state);
    } finally {
      this.checking = false;
    }
    const view = this.view();
    const { refused } = readCodexCliState();
    if (refused && refused.version === view.latest && refused.companion === getCurrentVersion()) return view;
    if (opts.autoUpdate && view.autoUpdate && view.updateAvailable && view.canUpdate) return this.update();
    return view;
  }

  /**
   * Start the CLI just installed as a session would be. If it does not start
   * and the previous one does, go back to the previous one. If neither does,
   * the check proves nothing about the update: keep it, and say so.
   */
  private async startCheck(bin: string, previous: ReturnType<typeof selectedRelease>): Promise<{ why: string; wentBack: boolean } | null> {
    const why = await this.probe(bin);
    if (!why) return null;
    if (!previous || (await this.probe(previous.bin))) return { why, wentBack: false };
    selectRelease(previous.link, previous.target);
    return { why, wentBack: true };
  }

  /**
   * Run `codex update` (standalone installs), check that the new CLI starts
   * (else go back), record the outcome, read the new protocol.
   */
  async update(): Promise<CodexCliView> {
    if (this.updating) return this.view();
    const bin = this.binary();
    if (!bin || !isStandaloneInstall(bin)) {
      throw new Error("This Codex install is not the standalone one: update it with npm install -g @openai/codex@latest");
    }
    this.updating = true;
    const from = this.version();
    const previous = selectedRelease(bin);
    let refused: CodexCliState["refused"];
    const record: CodexCliUpdate = { at: this.now(), from, to: from, ok: false };
    try {
      // The installer selects the new version first and can still fail after
      // that: check whatever is selected now, whichever way it ended.
      let updateError: unknown;
      await this.runUpdate(bin).catch((err: unknown) => { updateError = err ?? new Error("codex update failed"); });
      const to = this.version();
      record.to = to;
      record.ok = !!to && (!from || compareVersions(to, from) >= 0);
      if (!record.ok) record.error = to ? `codex update ran but the version went from ${from} to ${to}` : "codex update ran but the version cannot be read";
      const failed = to !== from ? await this.startCheck(bin, previous) : null;
      if (failed) record.error = failed.why;
      if (failed?.wentBack) {
        const version = to ?? readCodexCliState().lastCheck?.latest ?? "unknown";
        refused = { version, companion: getCurrentVersion() };
        Object.assign(record, { to: this.version(), ok: false, refused: version });
        console.warn(`[codex-cli] ${version} does not start with Companion's flags, back to ${record.to}: ${failed.why}`);
      } else if (updateError) {
        throw updateError;
      } else {
        if (failed) console.warn(`[codex-cli] ${to} kept, but its start check failed: ${failed.why}`);
        console.log(`[codex-cli] updated ${from} -> ${to}`);
      }
      await this.loadProtocol(record.to).catch(() => {});
    } catch (err) {
      record.ok = false;
      const e = err as { message?: string; stderr?: string; stdout?: string };
      record.error = (e.stderr || e.stdout || e.message || String(err)).toString().trim().slice(-500);
      console.warn(`[codex-cli] update from ${from} failed:`, record.error);
    } finally {
      this.updating = false;
    }
    saveState({ ...readCodexCliState(), lastUpdate: record, ...(refused || record.ok ? { refused } : {}) });
    return this.view();
  }
}
