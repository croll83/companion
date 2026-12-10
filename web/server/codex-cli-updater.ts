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
 * State (auto-update switch, last check, last update) is in
 * COMPANION_HOME/codex-cli.json.
 */
import { execFile, type ExecFileOptions } from "node:child_process";
import { readFileSync, realpathSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import { COMPANION_HOME } from "./paths.js";
import { getEnrichedPath, resolveBinary } from "./path-resolver.js";
import { compareVersions, runningCodexVersion } from "./codex-models.js";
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
  error?: string;
}

export interface CodexCliState {
  autoUpdate: boolean;
  lastCheck?: { at: number; latest: string | null; error?: string };
  lastUpdate?: CodexCliUpdate;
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
  /** Reads the protocol of a CLI version (default: codex-protocol-runtime). */
  loadProtocol?: (version: string | null) => Promise<unknown>;
}

const runUpdateWithCli = async (bin: string) => {
  await run(bin, ["update"], { timeout: UPDATE_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024, env: { ...process.env, PATH: getEnrichedPath() } });
};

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
    if (opts.autoUpdate && view.autoUpdate && view.updateAvailable && view.canUpdate) return this.update();
    return view;
  }

  /** Run `codex update` (standalone installs), record the outcome, read the new protocol. */
  async update(): Promise<CodexCliView> {
    if (this.updating) return this.view();
    const bin = this.binary();
    if (!bin || !isStandaloneInstall(bin)) {
      throw new Error("This Codex install is not the standalone one: update it with npm install -g @openai/codex@latest");
    }
    this.updating = true;
    const from = this.version();
    const record: CodexCliUpdate = { at: this.now(), from, to: from, ok: false };
    try {
      await this.runUpdate(bin);
      const to = this.version();
      record.to = to;
      record.ok = !!to && (!from || compareVersions(to, from) >= 0);
      if (!record.ok) record.error = to ? `codex update ran but the version went from ${from} to ${to}` : "codex update ran but the version cannot be read";
      await this.loadProtocol(to).catch(() => {});
      console.log(`[codex-cli] updated ${from} -> ${to}`);
    } catch (err) {
      const e = err as { message?: string; stderr?: string; stdout?: string };
      record.error = (e.stderr || e.stdout || e.message || String(err)).toString().trim().slice(-500);
      console.warn(`[codex-cli] update from ${from} failed:`, record.error);
    } finally {
      this.updating = false;
    }
    saveState({ ...readCodexCliState(), lastUpdate: record });
    return this.view();
  }
}
