import { randomUUID } from "node:crypto";
import {
  mkdirSync,
  existsSync,
  copyFileSync,
  cpSync,
  realpathSync,
  writeFileSync,
  unlinkSync,
  lstatSync,
  readlinkSync,
  readFileSync,
  symlinkSync,
} from "node:fs";
import { basename, dirname, join, resolve, sep } from "node:path";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import type { Subprocess } from "bun";
import type { SessionStore } from "./session-store.js";
import type { BackendType } from "./session-types.js";
import { isValidEffort, supportsUltracode } from "./effort.js";
import { defaultCodexModel, isValidCodexEffort } from "./codex-models.js";
import { claudeTranscriptExists } from "./claude-session-history.js";
import type { RecorderManager } from "./recorder.js";
import { CodexAdapter } from "./codex-adapter.js";
import { resolveBinary, getEnrichedPath } from "./path-resolver.js";
import { companionBus } from "./event-bus.js";
import { markClaudeCliRuntimeIncompatible, parseClaudeVersion } from "./claude-cli-check.js";
import { getSettings } from "./settings-manager.js";
import { DEFAULT_CLI_BRIDGE_MODE } from "./cli-bridge-mode.js";
import { resolveSessionEnv } from "./session-env.js";
import {
  buildCompanionMcpEntry,
  companionTable,
  removeClaudeMcpConfig,
  rewriteCodexMcpServers,
  upsertCodexMcpServer,
  writeClaudeMcpConfig,
  COMPANION_MCP_SERVER_NAME,
  type CompanionMcpEntry,
} from "./companion-mcp-config.js";
import { GLOBAL_DOMAIN } from "./domain-store.js";
import { codexShellExcludeOverride } from "./brain/brain-runtime.js";
import {
  buildClaudeDomainSpawn,
  prepareCodexDomainHome,
  removeDomainRuntime,
  type ClaudeDomainSpawn,
  type CodexDomainMcp,
} from "./domain-runtime.js";
import { buildLocalSpawn, type LocalSessionInfo } from "./local-spawn.js";
import { resolveLocalChoice } from "./local-providers.js";
import {
  getLegacyCodexHome,
  resolveCompanionCodexSessionHome,
  authRefreshedAt,
} from "./codex-home.js";

/**
 * Who asked for this kill/relaunch.
 *
 * Both paths SIGTERM a possibly-live CLI, and the log used to name only the
 * session. When a session died mid-answer there was no way to tell a user
 * Reconnect from an auto-relaunch from a model change, which left the
 * "sessions die on refresh" bug unattributable for weeks.
 */
function callerOf(): string {
  const lines = (new Error().stack ?? "").split("\n").slice(3, 7);
  return lines
    .map((l) => l.trim().replace(/^at\s+/, "").split(" ")[0])
    .filter((f) => f && !f.startsWith("("))
    .join(" < ") || "unknown";
}

/** Whether WebSocket transport is enabled for Codex sessions. */
export function isCodexWsTransportEnabled(): boolean {
  const val = (process.env.COMPANION_CODEX_TRANSPORT || "ws").toLowerCase();
  return val === "ws" || val === "websocket";
}

/** Find a free TCP port in the given range by attempting to listen on each. */
export async function findFreePort(
  start = 4500,
  end = 4600,
  isReserved?: (port: number) => boolean,
): Promise<number> {
  for (let port = start; port <= end; port++) {
    if (isReserved?.(port)) continue;
    try {
      const server = Bun.listen({
        hostname: "127.0.0.1",
        port,
        socket: {
          data() {},
          open() {},
          close() {},
        },
      });
      server.stop(true);
      return port;
    } catch {
      // Port in use, try next
    }
  }
  throw new Error(`No free port found in range ${start}-${end}`);
}

function sanitizeSpawnArgsForLog(args: string[]): string {
  const secretKeyPattern = /(token|key|secret|password)/i;
  const out = [...args];
  for (let i = 0; i < out.length; i++) {
    if (out[i] === "-e" && i + 1 < out.length) {
      const envPair = out[i + 1];
      const eqIdx = envPair.indexOf("=");
      if (eqIdx > 0) {
        const k = envPair.slice(0, eqIdx);
        if (secretKeyPattern.test(k)) {
          out[i + 1] = `${k}=***`;
        }
      }
    }
  }
  return out.join(" ");
}

/**
 * Variables of Companion's OWN environment that must never reach a CLI (and
 * so the model's shell): its auth token, and the per-session MCP variables a
 * Companion started from inside a session would otherwise pass down. The
 * `companion` MCP server receives its own values explicitly. An env profile
 * or request env can still set them on purpose (applied after this).
 */
export const COMPANION_PRIVATE_ENV: Record<string, undefined> = {
  COMPANION_AUTH_TOKEN: undefined,
  COMPANION_MCP_TOKEN: undefined,
  COMPANION_SESSION_ID: undefined,
  COMPANION_API_URL: undefined,
};

/**
 * Claude Code's built-in scheduling tools. Their wake-ups and cron jobs live
 * only inside the running CLI process: an idle-kill, relaunch or server
 * restart silently drops them, and Companion never shows them. Sessions that
 * get the companion MCP server (whose schedule_wakeup is persisted, shown on
 * the session and survives restarts) do not get these, so the model cannot
 * pick the fragile one.
 */
const CLAUDE_BUILTIN_SCHEDULING_TOOLS = ["ScheduleWakeup", "CronCreate", "CronDelete", "CronList"];

export const CODEX_WS_PROXY_PATH = fileURLToPath(new URL("./codex-ws-proxy.cjs", import.meta.url));

/**
 * Build the command and environment that start a Codex app-server.
 * Prefers the `node` binary that sits next to the codex launcher (avoids
 * shebang/PATH issues with nvm installs) and puts that directory first on PATH.
 */
export function buildCodexSpawn(
  binary: string,
  args: string[],
  env: Record<string, string> | undefined,
  codexHome: string,
): { spawnCmd: string[]; spawnEnv: Record<string, string | undefined> } {
  const binaryDir = resolve(binary, "..");
  const siblingNode = join(binaryDir, "node");
  const enrichedPath = getEnrichedPath();
  const pathSep = process.platform === "win32" ? ";" : ":";
  const spawnPath = [binaryDir, ...enrichedPath.split(pathSep)].filter(Boolean).join(pathSep);

  let spawnCmd: string[];
  if (existsSync(siblingNode)) {
    let codexScript: string;
    try {
      codexScript = realpathSync(binary);
    } catch {
      codexScript = binary;
    }
    spawnCmd = [siblingNode, codexScript, ...args];
  } else {
    // On Windows, .cmd/.bat files cannot be spawned directly by Bun.spawn
    const isCmdScript = process.platform === "win32" && (binary.endsWith(".cmd") || binary.endsWith(".bat"));
    spawnCmd = isCmdScript ? ["cmd.exe", "/c", binary, ...args] : [binary, ...args];
  }

  return {
    spawnCmd,
    spawnEnv: {
      ...process.env,
      ...COMPANION_PRIVATE_ENV,
      CLAUDECODE: undefined,
      ...env,
      CODEX_HOME: codexHome,
      PATH: spawnPath,
    },
  };
}

/**
 * Another session's conversation a new session starts from as a COPY
 * (agent "fork" runs). Used only until the new session has its own
 * cliSessionId: from then on relaunches resume the fork, never the source.
 */
export interface ForkSource {
  /** Companion session id of the source (for logs and the UI). */
  sessionId: string;
  /** Claude transcript id / Codex thread id to copy. */
  cliSessionId: string;
  /**
   * Codex only: the source thread's rollout file. Every Companion session
   * has its own CODEX_HOME, where the source thread is unknown, so the file
   * is copied into the new session's home before `thread/fork` (forking by
   * `path` does not work: Codex still looks the thread up by id).
   */
  rolloutPath?: string;
}

export interface SdkSessionInfo {
  sessionId: string;
  pid?: number;
  state: "starting" | "connected" | "running" | "exited";
  exitCode?: number | null;
  model?: string;
  /** Reasoning-effort level for effort-capable models (fable-5, Opus 4.6+). */
  effort?: string;
  /** Claude only: standing dynamic-workflow orchestration (see buildUltracodeArgs). */
  ultracode?: boolean;
  permissionMode?: string;
  cwd: string;
  createdAt: number;
  /** The CLI's internal session ID (from system.init), used for --resume */
  cliSessionId?: string;
  /**
   * Consecutive quick exits right after a `--resume` launch. Reset by any run
   * that survives the startup window. See the exit handler for why one quick
   * exit is NOT enough to discard cliSessionId.
   */
  resumeFailures?: number;
  archived?: boolean;
  /** User-facing session name */
  name?: string;
  /** Which backend this session uses */
  backendType?: BackendType;
  /** Git branch from bridge state (enriched by REST API) */
  gitBranch?: string;
  /** Git ahead count (enriched by REST API) */
  gitAhead?: number;
  /** Git behind count (enriched by REST API) */
  gitBehind?: number;
  /** Total lines added (enriched by REST API) */
  totalLinesAdded?: number;
  /** Total lines removed (enriched by REST API) */
  totalLinesRemoved?: number;
  /** Whether internet/web search is enabled for Codex sessions */
  codexInternetAccess?: boolean;
  /** Sandbox mode selected for Codex sessions */
  codexSandbox?: "workspace-write" | "danger-full-access";
  /** If session was created from an existing Claude thread/session. */
  resumeSessionAt?: string;
  /** Whether the resumed session used --fork-session. */
  forkSession?: boolean;
  /** Start from a copy of another session's conversation (see ForkSource). */
  forkSource?: ForkSource;
  /** If this session was spawned by an agent */
  agentId?: string;
  /** Human-readable name of the agent that spawned this session */
  agentName?: string;
  /**
   * Claude only: built-in tools the session is limited to (`--tools`).
   * Persisted so every relaunch keeps the restriction.
   */
  tools?: string[];
  /**
   * Explicitly chosen env profile. Only the slug is persisted: the variables
   * are re-read from the profile at every spawn and relaunch.
   */
  envSlug?: string;
  /** Linear connection whose API key is injected as LINEAR_API_KEY at every spawn. */
  linearConnectionId?: string;
  /** Main repo root of a worktree session, used to match project env profiles. */
  repoRoot?: string;
  /** Names (never values) of the env profiles applied at the last spawn. */
  envProfiles?: string[];

  /**
   * Domain slug (domain-store.ts): what the session shares with the other
   * sessions of the domain — memory, skills, MCP servers, instructions.
   */
  domain?: string;
  /**
   * The session existed before domains: it is shown under GLOBAL but spawns
   * exactly as before (no domain flags, its folder-based Claude memory).
   */
  legacyMemory?: boolean;
  /**
   * Legacy Claude sessions moved with "Change folder": the auto-memory folder
   * of the folder they were in, passed as `autoMemoryDirectory` at every
   * spawn so the move does not switch them to another memory.
   */
  pinnedMemoryDir?: string;
  /** Claude only: the last spawn had `--chrome` (its domain turns Claude in Chrome on). */
  chromeActive?: boolean;
  /** Claude only, when chromeActive: the browser to drive ("local" or a deviceId). See chrome-browser.ts. */
  chromeBrowserPref?: string;
  /**
   * Claude only: the session runs on a local provider (local-spawn.ts)
   * instead of the Anthropic account. Set at creation and never changed:
   * switching an existing conversation between Anthropic and a local model
   * is not allowed (thinking blocks of a local model carry no signature the
   * Anthropic API accepts). `model` above is the same local model.
   */
  local?: LocalSessionInfo;

  // Codex WebSocket transport fields
  /** Port used for Codex WebSocket transport. */
  codexWsPort?: number;
  /** Full WebSocket URL for the Codex app-server. */
  codexWsUrl?: string;

  /** One-shot token validated on the CLI WS upgrade when cliBridgeMode === "jsonHandoff". */
  bridgeToken?: string;
  /** Path to temp bridge descriptor file used in jsonHandoff mode; deleted on exit. */
  bridgeConfigPath?: string;
}

/** Wiring of the built-in `companion` MCP server (see companion-mcp-config.ts). */
export interface CompanionMcpOptions {
  /** The MCP token of a session (companion-mcp-auth.ts). */
  tokenFor(sessionId: string): string;
  /** Directory of the Claude sessions' `--mcp-config` files. */
  claudeConfigDir: string;
  /** Overrides (tests): the command and script that run the MCP server. */
  command?: string;
  script?: string;
}

export interface LaunchOptions {
  model?: string;
  /** Reasoning-effort level (Claude only); passed as `--effort` when the model supports it. */
  effort?: string;
  /** Claude only: standing dynamic-workflow orchestration (see buildUltracodeArgs). */
  ultracode?: boolean;
  permissionMode?: string;
  cwd?: string;
  claudeBinary?: string;
  codexBinary?: string;
  allowedTools?: string[];
  /**
   * Claude only: restrict the built-in tool set (`--tools a,b,c`). Unlike
   * allowedTools (pre-approval only) this really removes the other tools.
   */
  tools?: string[];
  /**
   * Request/agent env, applied on top of the resolved env profiles. Persisted
   * (0600, outside launcher.json) so relaunches after a restart keep it.
   */
  env?: Record<string, string>;
  /** Explicitly chosen env profile slug (see SdkSessionInfo.envSlug). */
  envSlug?: string;
  /** Linear connection id for LINEAR_API_KEY injection. */
  linearConnectionId?: string;
  /** Main repo root for worktree sessions (project env profile matching). */
  repoRoot?: string;
  backendType?: BackendType;
  /** Codex sandbox mode. */
  codexSandbox?: "workspace-write" | "danger-full-access";
  /** Whether Codex internet/web search should be enabled for this session. */
  codexInternetAccess?: boolean;
  /** Optional override for CODEX_HOME used by Codex sessions. */
  codexHome?: string;
  /** Start from a specific prior Claude session/thread point. */
  resumeSessionAt?: string;
  /** Fork a new Claude session when resuming from prior context. */
  forkSession?: boolean;
  /** Start from a copy of another session's conversation (Claude and Codex). */
  forkSource?: ForkSource;
  /** Optional system prompt to inject into Codex sessions (e.g. Linear context). */
  systemPrompt?: string;
  /**
   * Domain slug. Without it the session is "legacy" (spawned as before
   * domains existed); Companion's own entry points always pass one.
   */
  domain?: string;
  /**
   * Claude only: run on a local provider (Settings → Local providers). No
   * model = the provider's default; `effort` is then one of its levels.
   */
  local?: { provider: string; model?: string };
  /**
   * The agent this run belongs to, set before the first spawn: agent runs
   * get no question tools (codexQuestionArgs, --permission-prompt-tool).
   */
  agentId?: string;
  agentName?: string;
}

/** Whether a session spawns with its domain's context (see SdkSessionInfo.legacyMemory). */
export function usesDomain(info: Pick<SdkSessionInfo, "domain" | "legacyMemory">): boolean {
  return !!info.domain && !info.legacyMemory;
}

/**
 * Manages CLI backend processes (Claude Code via --sdk-url WebSocket,
 * or Codex via app-server stdio/WebSocket).
 */
/**
 * Codex asks the user questions (`request_user_input`, which Companion shows
 * like Claude's AskUserQuestion) only in Plan mode, unless this feature is on
 * (under development in codex-cli 0.161: its warning arrives as a
 * configWarning, which the adapter ignores). Without it Codex writes its
 * questions as text and ends the turn. Agent runs keep the default: nobody is
 * there to answer. Since 0.178 Codex refuses to start on a `-c` key or an
 * `--enable` feature it does not know: check these when a new CLI comes out.
 */
export function codexQuestionArgs(info: Pick<SdkSessionInfo, "agentId">): string[] {
  return info.agentId ? [] : ["-c", "features.default_mode_request_user_input=true"];
}

/**
 * Codex's own web search, on or off (`web_search`: disabled | cached |
 * indexed | live). It used to be passed as `tools.webSearch`, a key Codex
 * never had: ignored with a warning up to 0.177, fatal at launch since 0.178
 * ("unknown configuration field"), which stopped every Codex session.
 */
export function codexWebSearchArgs(internetAccess: boolean | undefined): string[] {
  return ["-c", `web_search=${internetAccess !== false ? "live" : "disabled"}`];
}

/**
 * The flags every Codex app-server starts with, whatever the transport.
 * codex-launch-probe.ts tries these same ones on a CLI that was just updated:
 * a flag added here is covered by that check.
 */
export function codexLaunchFlags(
  info: Pick<SdkSessionInfo, "agentId">,
  opts: { internetAccess: boolean | undefined; effort: string | undefined },
): string[] {
  return [
    // Enable Codex multi-agent mode by default (product decision).
    "--enable", "multi_agent",
    ...codexQuestionArgs(info),
    ...codexWebSearchArgs(opts.internetAccess),
    // Reasoning effort: Codex takes it as launch config (`model_reasoning_effort`),
    // not as a runtime call — same shape as Claude's `--effort` flag, so a change
    // means relaunch with thread/resume.
    ...(opts.effort ? ["-c", `model_reasoning_effort=${opts.effort}`] : []),
  ];
}

/** The error a CLI printed before exiting, short enough for the chat; null when there is none. */
export function codexExitReason(stderr: string): string | null {
  // eslint-disable-next-line no-control-regex
  const lines = stderr.replace(/\x1b\[[0-9;]*m/g, "").split("\n").map((l) => l.trim()).filter(Boolean);
  const start = lines.map((l) => /^(error\b|thread '.*' panicked)/i.test(l)).lastIndexOf(true);
  if (start < 0) return null;
  const usage = lines.findIndex((l, n) => n > start && /^usage:/i.test(l));
  return lines.slice(start, usage < 0 ? undefined : usage).join(" ").replace(/^error:\s*/i, "").slice(0, 400);
}

export class CliLauncher {
  /** An exit faster than this after `--resume` counts as a failed resume attempt. */
  static readonly RESUME_QUICK_EXIT_MS = 5000;
  /** Consecutive quick exits (with the transcript present) before giving up on it. */
  static readonly RESUME_MAX_FAILURES = 3;
  /**
   * Graceful-shutdown window for the OLD process on relaunch before SIGKILL.
   * Env-overridable (COMPANION_RELAUNCH_GRACE_MS) so tests don't burn 5 real
   * seconds per relaunch.
   */
  static get RELAUNCH_GRACE_MS(): number {
    const v = Number(process.env.COMPANION_RELAUNCH_GRACE_MS);
    return Number.isFinite(v) && v > 0 ? v : 5000;
  }
  private sessions = new Map<string, SdkSessionInfo>();
  private processes = new Map<string, Subprocess>();
  /** Recent stderr (bounded) per stdio session, used to detect a too-old CLI. */
  private recentStderr = new Map<string, string>();
  /** Sidecar Node proxy processes used by Codex WebSocket transport. */
  private codexWsProxies = new Map<string, Subprocess>();
  /** Relaunches in progress, by session (see relaunch()). */
  private relaunches = new Map<string, { stopping: boolean; cancelled: boolean; done: Promise<{ ok: boolean; error?: string }> }>();
  /** Processes told to stop and maybe not gone yet, by session (see stopProcess()). */
  private stopping = new Map<string, Promise<unknown>>();
  /** Host-mode Codex WS listen ports currently reserved by active sessions. */
  private claimedCodexWsPorts = new Set<number>();
  /**
   * Request/agent env per session. Mirrors what the store persists (0600
   * sidecar) so tests without a store and the hot path avoid a disk read.
   */
  private requestEnvs = new Map<string, Record<string, string>>();
  private port: number;
  private store: SessionStore | null = null;
  private recorder: RecorderManager | null = null;
  /** Path to the self-signed CA cert (NODE_EXTRA_CA_CERTS) when tlsLoopback is in use. */
  private tlsCaPath: string | null = null;
  /** Built-in MCP server wiring; null = never injected (tests, embedders). */
  private companionMcp: CompanionMcpOptions | null = null;
  constructor(port: number) {
    this.port = port;
  }

  /** Attach a persistent store for surviving server restarts. */
  setStore(store: SessionStore): void {
    this.store = store;
  }

  /** Attach a recorder for raw message capture. */
  setRecorder(recorder: RecorderManager): void {
    this.recorder = recorder;
  }

  /**
   * Register the embedded TLS proxy CA path. Spawned Claude CLI processes
   * receive this path via NODE_EXTRA_CA_CERTS so they trust our self-signed
   * wss://beacon.claude-ai.staging.ant.dev cert.
   */
  setTlsCaPath(caPath: string | null): void {
    this.tlsCaPath = caPath;
  }

  /**
   * Give every session spawned from now on the built-in `companion` MCP
   * server (unless the "Companion MCP tools for sessions" setting is off).
   */
  setCompanionMcp(options: CompanionMcpOptions | null): void {
    this.companionMcp = options;
  }

  /**
   * The `companion` MCP server entry for a spawn, or null when it is not
   * wired or turned off in Settings. Read at every spawn and relaunch, so
   * the setting applies to the next (re)launch of each session.
   */
  private companionMcpEntry(sessionId: string): CompanionMcpEntry | null {
    if (!this.companionMcp || getSettings().companionMcpEnabled === false) return null;
    return buildCompanionMcpEntry({
      sessionId,
      apiUrl: `http://127.0.0.1:${this.port}/api`,
      token: this.companionMcp.tokenFor(sessionId),
      command: this.companionMcp.command,
      script: this.companionMcp.script,
    });
  }

  /**
   * `--mcp-config <file>` for a Claude spawn, plus `--disallowedTools` for
   * Claude Code's own scheduling tools, which the companion tools replace
   * (empty when not injected). Never injected into a session restricted to
   * some built-in tools (`--tools`): that flag does not limit MCP tools, and
   * with them such a session could create and run an unrestricted agent.
   */
  private claudeMcpArgs(sessionId: string, info: Pick<SdkSessionInfo, "tools">): string[] {
    if (!this.companionMcp) return [];
    const entry = info.tools && info.tools.length > 0 ? null : this.companionMcpEntry(sessionId);
    if (!entry) {
      removeClaudeMcpConfig(this.companionMcp.claudeConfigDir, sessionId);
      return [];
    }
    try {
      return [
        "--mcp-config", writeClaudeMcpConfig(this.companionMcp.claudeConfigDir, sessionId, entry),
        "--disallowedTools", CLAUDE_BUILTIN_SCHEDULING_TOOLS.join(","),
      ];
    } catch (err) {
      console.warn(`[cli-launcher] Could not write the companion MCP config for ${sessionId}; starting without it:`, err);
      return [];
    }
  }

  /**
   * Upsert (or, when turned off, remove) `mcp_servers.companion` in a Codex
   * session's config.toml, together with the domain's servers when given (one
   * write, so the tables keep a stable order). Returns false when the file
   * could not be written.
   */
  private syncCodexMcp(sessionId: string, codexHome: string, domainMcp?: CodexDomainMcp): boolean {
    const configPath = join(codexHome, "config.toml");
    try {
      if (!domainMcp) {
        if (this.companionMcp) upsertCodexMcpServer(configPath, this.companionMcpEntry(sessionId));
        return true;
      }
      const entry = this.companionMcp ? this.companionMcpEntry(sessionId) : null;
      rewriteCodexMcpServers(
        configPath,
        [...(this.companionMcp ? [COMPANION_MCP_SERVER_NAME] : []), ...domainMcp.remove],
        [...(entry ? [companionTable(entry)] : []), ...domainMcp.tables],
      );
      return true;
    } catch (err) {
      console.warn(`[cli-launcher] Could not update the MCP servers in ${configPath}:`, err);
      return false;
    }
  }

  private forgetMcpConfig(sessionId: string): void {
    if (this.companionMcp) removeClaudeMcpConfig(this.companionMcp.claudeConfigDir, sessionId);
  }

  /** Persist launcher state to disk. */
  private persistState(): void {
    if (!this.store) return;
    const data = Array.from(this.sessions.values());
    this.store.saveLauncher(data);
  }

  private claimCodexWsPort(port: number): void {
    this.claimedCodexWsPorts.add(port);
  }

  private releaseCodexWsPort(info: SdkSessionInfo | undefined): void {
    if (!info) return;
    if (typeof info.codexWsPort !== "number") return;
    this.claimedCodexWsPorts.delete(info.codexWsPort);
    info.codexWsPort = undefined;
    info.codexWsUrl = undefined;
  }

  /**
   * Restore sessions from disk and check which PIDs are still alive.
   * Returns the number of recovered sessions.
   */
  restoreFromDisk(): number {
    if (!this.store) return 0;
    const data = this.store.loadLauncher<SdkSessionInfo[]>();
    if (!data || !Array.isArray(data)) return 0;

    let recovered = 0;
    let markedLegacy = 0;
    for (const info of data) {
      if (this.sessions.has(info.sessionId)) continue;
      // Sessions from before domains: shown under GLOBAL, spawned exactly as
      // before (see usesDomain) until they are migrated on purpose.
      if (!info.domain) {
        info.domain = GLOBAL_DOMAIN;
        info.legacyMemory = true;
        markedLegacy++;
      }

      // Check if the process is still alive
      if (info.state !== "exited") {
        if (info.pid) {
          try {
            process.kill(info.pid, 0); // signal 0 = just check if alive
            info.state = "starting"; // WS not yet re-established, wait for CLI to reconnect
            this.sessions.set(info.sessionId, info);
            recovered++;
          } catch {
            // Process is dead
            info.state = "exited";
            info.exitCode = -1;
            this.sessions.set(info.sessionId, info);
          }
        } else {
          this.sessions.set(info.sessionId, info);
        }
      } else {
        // Already exited
        this.sessions.set(info.sessionId, info);
      }

      // Avoid reusing ports already owned by recovered Codex sessions.
      if (
        info.backendType === "codex"
        && info.state !== "exited"
        && typeof info.codexWsPort === "number"
      ) {
        this.claimCodexWsPort(info.codexWsPort);
      }
    }
    if (recovered > 0) {
      console.log(`[cli-launcher] Recovered ${recovered} live session(s) from disk`);
    }
    if (markedLegacy > 0) {
      console.log(`[cli-launcher] ${markedLegacy} session(s) from before domains kept as legacy (GLOBAL, unchanged spawn)`);
      this.persistState();
    }
    return recovered;
  }

  /**
   * Launch a new CLI session (Claude Code or Codex).
   */
  launch(options: LaunchOptions = {}): SdkSessionInfo {
    const sessionId = randomUUID();
    const cwd = options.cwd || process.cwd();
    const backendType = options.backendType || "claude";
    // A Codex session without a model (an agent saved with the default) gets
    // the catalogue's first model: Codex's app-server can refuse to start a
    // thread without one ("No models are available. Set `model` explicitly").
    if (backendType === "codex" && !options.model) {
      const model = defaultCodexModel();
      if (model) options = { ...options, model };
    }

    const info: SdkSessionInfo = {
      sessionId,
      state: "starting",
      model: options.model,
      effort: options.effort,
      ultracode: options.ultracode,
      permissionMode: options.permissionMode,
      cwd,
      createdAt: Date.now(),
      backendType,
    };

    if (options.resumeSessionAt) {
      info.resumeSessionAt = options.resumeSessionAt;
      info.forkSession = options.forkSession === true;
    }

    if (backendType === "codex") {
      info.codexInternetAccess = options.codexInternetAccess === true;
      info.codexSandbox = options.codexSandbox;
    }

    if (backendType === "claude" && options.tools && options.tools.length > 0) {
      info.tools = [...options.tools];
    }
    if (options.local) {
      // Validated again here for embedders; the orchestrator and the agent
      // executor check it first to answer with a clear error.
      if (backendType !== "claude") throw new Error("Local providers run on Claude Code sessions only");
      const choice = resolveLocalChoice(options.local, options.effort);
      if (!choice.ok) throw new Error(choice.error);
      info.local = choice.local;
      info.model = choice.local.model;
      info.effort = choice.effort;
      info.ultracode = undefined;
      options = { ...options, model: choice.local.model, effort: choice.effort, ultracode: undefined };
    }
    if (options.forkSource) info.forkSource = { ...options.forkSource };
    if (options.agentId) {
      info.agentId = options.agentId;
      info.agentName = options.agentName;
    }
    if (options.domain) {
      info.domain = options.domain;
    } else {
      // No domain asked for (embedders, tests): spawn as before domains.
      info.domain = GLOBAL_DOMAIN;
      info.legacyMemory = true;
    }
    if (options.envSlug) info.envSlug = options.envSlug;
    if (options.linearConnectionId) info.linearConnectionId = options.linearConnectionId;
    if (options.repoRoot) info.repoRoot = options.repoRoot;

    this.sessions.set(sessionId, info);
    if (options.env && Object.keys(options.env).length > 0) {
      this.requestEnvs.set(sessionId, { ...options.env });
      this.store?.saveRequestEnv(sessionId, options.env);
    }

    const spawnOptions = { ...options, env: this.resolveSpawnEnv(sessionId, info) };
    if (backendType === "codex") {
      this.spawnCodex(sessionId, info, spawnOptions);
    } else {
      this.spawnCLI(sessionId, info, spawnOptions);
    }
    return info;
  }

  /**
   * Build the env overlay for a spawn from persisted references only (env
   * slug, cwd/repo root, Linear connection, the request-env sidecar) so the
   * first launch and every relaunch — including after a server restart —
   * resolve exactly the same way. Records the applied profile names.
   */
  private resolveSpawnEnv(sessionId: string, info: SdkSessionInfo): Record<string, string> {
    let requestEnv = this.requestEnvs.get(sessionId);
    if (!requestEnv && this.store) {
      requestEnv = this.store.loadRequestEnv(sessionId);
      if (requestEnv) this.requestEnvs.set(sessionId, requestEnv);
    }
    const { env, profileNames } = resolveSessionEnv({
      cwd: info.cwd,
      repoRoot: info.repoRoot,
      backendType: info.backendType,
      envSlug: info.envSlug,
      linearConnectionId: info.linearConnectionId,
      requestEnv,
    });
    info.envProfiles = profileNames.length > 0 ? profileNames : undefined;
    return env;
  }

  private forgetRequestEnv(sessionId: string): void {
    this.requestEnvs.delete(sessionId);
    this.store?.removeRequestEnv(sessionId);
  }

  /**
   * Relaunch a CLI process for an existing session.
   * Kills the old process if still alive, then spawns a fresh CLI
   * that connects back to the same session in the WsBridge.
   */
  async relaunch(sessionId: string): Promise<{ ok: boolean; error?: string }> {
    console.log(`[cli-launcher] relaunch() requested for ${sessionId} — by: ${callerOf()}`);
    const info = this.sessions.get(sessionId);
    if (!info) return { ok: false, error: "Session not found" };

    const pending = this.relaunches.get(sessionId);
    // Two triggers for one session (an automatic relaunch and an effort change)
    // used to start two Codex on the same thread: the second lost the thread
    // lock, opened an empty thread a minute later and became the session's
    // conversation (2026-12-16). While the old process is still stopping, the
    // second trigger IS the first one: settings are read when the new process
    // starts. After that, it waits its turn.
    if (pending?.stopping) {
      console.log(`[cli-launcher] relaunch() for ${sessionId} joined the one in progress`);
      pending.cancelled = false;
      return pending.done;
    }
    const entry = { stopping: true, cancelled: false, done: Promise.resolve<{ ok: boolean; error?: string }>({ ok: true }) };
    this.relaunches.set(sessionId, entry);
    entry.done = (async () => {
      try {
        await pending?.done.catch(() => {});
        return await this.doRelaunch(sessionId, info, () => {
          // Closed meanwhile (stopped, archived, deleted): a new process would
          // have no session, and nothing would ever stop it.
          if (entry.cancelled || info.archived || this.sessions.get(sessionId) !== info) return false;
          entry.stopping = false;
          return true;
        });
      } finally {
        if (this.relaunches.get(sessionId) === entry) this.relaunches.delete(sessionId);
      }
    })();
    return entry.done;
  }

  /**
   * Tell a process to stop and wait until it is gone: SIGTERM, then SIGKILL
   * after the grace period. The wait is also kept in `stopping`, for a relaunch
   * that comes while it lasts: a Codex that is still shutting down holds the
   * thread-writer lock, and a new one cannot resume the conversation before
   * ("thread-store conflict: already has an active writer"; observed
   * 2026-09-11, when a 2 s grace was not enough).
   */
  private stopProcess(sessionId: string, proc: Subprocess, graceMs: number): Promise<void> {
    const stopped = (async () => {
      const goneWithin = (ms: number) => Promise.race([
        proc.exited.then(() => true, () => true),
        new Promise<false>((r) => setTimeout(() => r(false), ms)),
      ]);
      try { proc.kill("SIGTERM"); } catch {}
      if (await goneWithin(graceMs)) return;
      console.warn(`[cli-launcher] process of ${sessionId} still alive after ${graceMs}ms — SIGKILL`);
      try { proc.kill("SIGKILL"); } catch {}
      await goneWithin(Math.min(2000, graceMs));
    })();
    const all = Promise.all([this.stopping.get(sessionId), stopped]);
    this.stopping.set(sessionId, all);
    void all.then(() => {
      if (this.stopping.get(sessionId) === all) this.stopping.delete(sessionId);
    });
    return stopped;
  }

  /** Whether the session now runs on another process than `proc`. */
  private replaced(sessionId: string, proc: Subprocess): boolean {
    const now = this.processes.get(sessionId);
    return !!now && now !== proc;
  }

  /** Replace the session's process. `mayStart` is asked once the old one is gone. */
  private async doRelaunch(
    sessionId: string,
    info: SdkSessionInfo,
    mayStart: () => boolean,
  ): Promise<{ ok: boolean; error?: string }> {
    // Kill old process(es) if still alive.
    // Snapshot both handles first because killing the proxy can trigger the
    // WS session exit handler, which clears `this.processes`.
    const oldProc = this.processes.get(sessionId);
    const oldProxy = this.codexWsProxies.get(sessionId);
    if (oldProxy) {
      try {
        oldProxy.kill("SIGTERM");
        await Promise.race([
          oldProxy.exited,
          new Promise((r) => setTimeout(r, 2000)),
        ]);
      } catch {}
      this.codexWsProxies.delete(sessionId);
    }
    if (oldProc) {
      await this.stopProcess(sessionId, oldProc, CliLauncher.RELAUNCH_GRACE_MS);
      this.processes.delete(sessionId);
    } else if (info.pid && !this.stopping.has(sessionId)) {
      // Process from a previous server instance — kill by PID
      try { process.kill(info.pid, "SIGTERM"); } catch {}
    }
    // One this relaunch did not stop itself: an idle-kill still in progress, or
    // a Codex whose proxy died first.
    await this.stopping.get(sessionId);
    // Let a kill() that waited for the same process finish first, with the
    // archive or delete it belongs to.
    await new Promise((r) => setTimeout(r, 0));
    if (!mayStart()) {
      info.state = "exited";
      this.persistState();
      return { ok: false };
    }

    // Release any Codex port claim before picking a new one.
    this.releaseCodexWsPort(info);

    info.state = "starting";

    const runtimeEnv = this.resolveSpawnEnv(sessionId, info);

    if (info.backendType === "codex") {
      await this.spawnCodex(sessionId, info, {
        model: info.model,
        // Codex takes effort only at spawn: without it every relaunch (an
        // effort change from the session toolbar included) ran at the model's
        // default while the toolbar showed the chosen level.
        effort: info.effort,
        permissionMode: info.permissionMode,
        cwd: info.cwd,
        codexSandbox: info.codexSandbox,
        codexInternetAccess: info.codexInternetAccess,
        env: runtimeEnv,
      });
    } else {
      this.spawnCLI(sessionId, info, {
        model: info.model,
        effort: info.effort,
        ultracode: info.ultracode,
        permissionMode: info.permissionMode,
        cwd: info.cwd,
        resumeSessionId: info.cliSessionId,
        env: runtimeEnv,
      });
    }
    return { ok: true };
  }

  /**
   * Get all sessions in "starting" state (awaiting CLI WebSocket connection).
   */
  getStartingSessions(): SdkSessionInfo[] {
    return Array.from(this.sessions.values()).filter((s) => s.state === "starting");
  }

  private spawnCLI(sessionId: string, info: SdkSessionInfo, options: LaunchOptions & { resumeSessionId?: string }): void {
    let binary = options.claudeBinary || "claude";
    const resolved = resolveBinary(binary);
    if (resolved) {
      binary = resolved;
    } else {
      console.error(`[cli-launcher] Binary "${binary}" not found in PATH`);
      info.state = "exited";
      info.exitCode = 127;
      this.persistState();
      return;
    }

    // Use the numeric loopback (127.0.0.1) instead of "localhost": Claude Code v1.2.1+ rejects the literal hostname
    // "localhost" in --sdk-url as a CSWSH hardening measure (issue #655).
    //
    // Claude Code v2.1.142+ introduced a further restriction: --sdk-url is
    // rejected unless its host is one of a hardcoded set of Anthropic
    // hostnames (api.anthropic.com, beacon.claude-ai.staging.ant.dev, ...).
    // When `cliBridgeMode === "tlsLoopback"` we present that hostname via
    // an embedded TLS proxy listening on `COMPANION_TLS_PORT` (default
    // 8443). The user must add a single line to /etc/hosts to route the
    // hostname back to 127.0.0.1, and `NODE_EXTRA_CA_CERTS` is propagated
    // so the spawned CLI trusts our self-signed cert.
    const settings = getSettings();
    const bridgeMode = settings.cliBridgeMode ?? DEFAULT_CLI_BRIDGE_MODE;
    const tlsBridgeHost = (process.env.COMPANION_SDK_BRIDGE_HOST
      || "beacon.claude-ai.staging.ant.dev").trim() || "beacon.claude-ai.staging.ant.dev";
    const tlsBridgePort = Number(process.env.COMPANION_SDK_BRIDGE_PORT) || 8443;

    // stdio bridge mode: no --sdk-url at all; the NDJSON
    // protocol flows over the child's stdin/stdout. Immune to the Anthropic
    // endpoint allowlist that broke ws --sdk-url on Claude Code 2.1.142+/2.1.175.
    const useStdio = bridgeMode === "stdio";

    let sdkUrl: string;
    if (bridgeMode === "tlsLoopback") {
      sdkUrl = `wss://${tlsBridgeHost}:${tlsBridgePort}/ws/cli/${sessionId}`;
    } else {
      sdkUrl = `ws://127.0.0.1:${this.port}/ws/cli/${sessionId}`;
    }

    // Claude Code rejects bypassPermissions when running with root/sudo, so
    // downgrade it when this server itself runs as root.
    let effectivePermissionMode = options.permissionMode;
    const isRootProcess = typeof process.getuid === "function" && process.getuid() === 0;
    const shouldDowngradeRootBypass =
      isRootProcess
      && options.permissionMode === "bypassPermissions"
      && process.env.COMPANION_FORCE_BYPASS_AS_ROOT !== "1";

    if (shouldDowngradeRootBypass) {
      console.warn(
        `[cli-launcher] Session ${sessionId}: downgrading root permission mode ` +
        `from bypassPermissions to acceptEdits.`,
      );
      effectivePermissionMode = "acceptEdits";
      info.permissionMode = "acceptEdits";
    }

    // Optional: just-every/code-style JSON handoff. When enabled, write a temp
    // descriptor with a one-shot token and pass its path via
    // CLAUDE_BRIDGE_CONFIG env var instead of --sdk-url on argv.
    // This is forward-compatible if Anthropic further restricts --sdk-url
    // (e.g. drops it entirely or adds origin/handshake checks).
    const useJsonHandoff = bridgeMode === "jsonHandoff";
    let bridgeConfigPath: string | undefined;
    if (useJsonHandoff) {
      bridgeConfigPath = join(tmpdir(), `companion-bridge-${sessionId}.json`);
      const token = randomUUID();
      const descriptor = {
        version: 1,
        transport: "ws",
        url: sdkUrl,
        sessionId,
        token,
      };
      try {
        writeFileSync(bridgeConfigPath, JSON.stringify(descriptor), { mode: 0o600 });
        info.bridgeToken = token;
        info.bridgeConfigPath = bridgeConfigPath;
      } catch (err) {
        console.warn(`[cli-launcher] Failed to write bridge descriptor for ${sessionId}: ${err}. Falling back to --sdk-url.`);
        bridgeConfigPath = undefined;
      }
    }

    // A local session: the env that points Claude Code at its provider's proxy
    // (local-spawn.ts). Its provider may have been deleted since.
    let localSpawn: ReturnType<typeof buildLocalSpawn> | null = null;
    if (info.local) {
      localSpawn = buildLocalSpawn(sessionId, info.local);
      if ("error" in localSpawn) {
        console.error(`[cli-launcher] Session ${sessionId}: ${localSpawn.error}`);
        info.state = "exited";
        info.exitCode = 1;
        this.persistState();
        return;
      }
    }

    const args: string[] = [
      ...(bridgeConfigPath || useStdio ? [] : ["--sdk-url", sdkUrl]),
      "--print",
      "--output-format", "stream-json",
      "--input-format", "stream-json",
      // Required on newer Claude Code versions to emit streaming chunk events.
      "--include-partial-messages",
      "--verbose",
    ];

    if (localSpawn) {
      // An alias Claude Code knows, resolved to the local model by the env.
      args.push("--model", localSpawn.modelAlias);
    } else if (options.model) {
      args.push("--model", options.model);
    }
    // Reasoning effort: only pass `--effort` when the chosen model actually
    // supports it; passing it to a non-supporting model is rejected. This seeds
    // the launch — later changes are applied at runtime (apply_flag_settings)
    // and recorded back here, so a relaunch resumes on the current level.
    // A local session takes its provider's levels (Claude Code effort values
    // the proxy maps to the model's reasoning levels; CLI 2.1.303 sends them
    // as output_config.effort for any model name).
    if (localSpawn ? !!options.effort && localSpawn.effortLevels.includes(options.effort) : options.effort && isValidEffort(options.model, options.effort)) {
      args.push("--effort", options.effort!);
    }
    // Domain context (memory, skills, MCP, CLAUDE.md), rebuilt at every spawn
    // so edits to the domain apply at the next (re)launch. Legacy sessions get
    // none of it.
    let domainSpawn: ClaudeDomainSpawn | null = null;
    if (usesDomain(info)) {
      try {
        domainSpawn = buildClaudeDomainSpawn(sessionId, info.domain);
      } catch (err) {
        console.warn(`[cli-launcher] Could not prepare domain "${info.domain}" for ${sessionId}; starting without it:`, err);
      }
    }
    info.chromeActive = domainSpawn?.chrome ? true : undefined;
    info.chromeBrowserPref = domainSpawn?.chrome ? (domainSpawn.chromeBrowser || "local") : undefined;
    // One --settings JSON for everything set at launch.
    // Ultracode is a per-session setting the CLI never persists, and Companion
    // relaunches the CLI often (model/effort change, mid-turn recovery). Without
    // re-passing it here every relaunch would silently drop it.
    const flagSettings: Record<string, unknown> = {};
    if (!localSpawn && options.ultracode && supportsUltracode(options.model)) flagSettings.ultracode = true;
    if (domainSpawn) {
      Object.assign(flagSettings, domainSpawn.settings);
    } else if (info.pinnedMemoryDir) {
      // A legacy session moved to another folder keeps its old memory.
      flagSettings.autoMemoryDirectory = info.pinnedMemoryDir;
    }
    if (Object.keys(flagSettings).length > 0) {
      args.push("--settings", JSON.stringify(flagSettings));
    }
    if (effectivePermissionMode) {
      args.push("--permission-mode", effectivePermissionMode);
    }
    // Companion answers the CLI's prompts (can_use_tool over the control
    // protocol). Without saying so the CLI in --print mode drops
    // AskUserQuestion, EnterPlanMode and ExitPlanMode, and denies by itself
    // whatever would need an approval (verified on CLI 2.1.303). Agent runs
    // keep that behaviour: nobody is there to answer, a question would hang.
    if (!info.agentId) {
      args.push("--permission-prompt-tool", "stdio");
    }
    // The predicted next prompt after each turn (shown as a chip above the
    // composer). The CLI sends it only with --prompt-suggestions AND when its
    // own remote switch allows it, which is off for many accounts (probed on
    // CLI 2.1.326): CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION=true overrides that.
    // Not for agent runs: nobody reads the suggestion there.
    const promptSuggestions = !info.agentId && getSettings().promptSuggestionsEnabled !== false;
    if (promptSuggestions) args.push("--prompt-suggestions");
    if (options.allowedTools) {
      for (const tool of options.allowedTools) {
        args.push("--allowedTools", tool);
      }
    }
    // Read from the session record so relaunches keep the restriction.
    if (info.tools && info.tools.length > 0) {
      args.push("--tools", info.tools.join(","));
    }
    // Tools that run on Anthropic's servers do not exist on a local provider.
    if (localSpawn && localSpawn.disallowedTools.length > 0) {
      args.push("--disallowedTools", localSpawn.disallowedTools.join(","));
    }
    // The built-in `companion` MCP server, added to (never replacing) the
    // user's own MCP servers: no --strict-mcp-config.
    args.push(...this.claudeMcpArgs(sessionId, info));
    // Domain flags after the companion MCP config: a second --mcp-config adds
    // the domain's servers (both files load; verified on CLI 2.1.293).
    if (domainSpawn) args.push(...domainSpawn.args);
    // Fork: start from a COPY of another session's transcript, until this
    // session has a transcript of its own (then --resume below takes over).
    const forkFrom = !options.resumeSessionId && !info.cliSessionId ? info.forkSource?.cliSessionId : undefined;
    if (options.resumeSessionAt) {
      args.push("--resume-session-at", options.resumeSessionAt);
    }
    if (options.forkSession || forkFrom) {
      args.push("--fork-session");
    }
    if (forkFrom) {
      args.push("--resume", forkFrom);
    }

    // When relaunching, pass --resume to restore the CLI's conversation context.
    if (options.resumeSessionId) {
      args.push("--resume", options.resumeSessionId);
    }

    // Headless WS modes need the -p "" placeholder (the actual prompt arrives
    // over the transport). In stdio mode the CLI reads its input stream from
    // stdin, so passing -p would make it treat "" as a one-shot prompt.
    if (!useStdio) {
      args.push("-p", "");
    }

    // On Windows, .cmd/.bat files cannot be spawned directly by Bun.spawn;
    // they must be invoked via cmd.exe /c.
    const isCmdScript = process.platform === "win32" && (binary.endsWith(".cmd") || binary.endsWith(".bat"));
    const spawnCmd = isCmdScript ? ["cmd.exe", "/c", binary, ...args] : [binary, ...args];
    const spawnEnv: Record<string, string | undefined> = {
      ...process.env,
      ...COMPANION_PRIVATE_ENV,
      CLAUDECODE: undefined,
      // Have the CLI report its own turn state (session_state_changed:
      // idle | running | requires_action) instead of Companion inferring it.
      // Off by default in the CLI; see session-work.ts for how it is used.
      CLAUDE_CODE_EMIT_SESSION_STATE_EVENTS: "1",
      // Set or removed explicitly: an inherited value must not beat the switch.
      CLAUDE_CODE_ENABLE_PROMPT_SUGGESTION: promptSuggestions ? "true" : undefined,
      ...domainSpawn?.env,
      ...options.env,
      // Last, so no profile, request env or settings token can put an
      // Anthropic credential back into a local session.
      ...localSpawn?.env,
      PATH: getEnrichedPath(),
      ...(bridgeConfigPath ? { CLAUDE_BRIDGE_CONFIG: bridgeConfigPath } : {}),
      ...(bridgeMode === "tlsLoopback" && this.tlsCaPath
        ? { NODE_EXTRA_CA_CERTS: this.tlsCaPath }
        : {}),
    };

    console.log(
      `[cli-launcher] Spawning session ${sessionId}: ` +
      sanitizeSpawnArgsForLog(spawnCmd),
    );

    const proc = Bun.spawn(spawnCmd, {
      cwd: info.cwd,
      env: spawnEnv,
      // In stdio mode the child's stdin carries the NDJSON input stream.
      stdin: useStdio ? "pipe" : "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });

    info.pid = proc.pid;
    this.processes.set(sessionId, proc);

    if (useStdio) {
      // stdout is the protocol channel and is consumed by the ClaudeAdapter's
      // stdio reader. Pipe only stderr here — and tap it into a bounded buffer
      // so a too-old CLI ("unknown option") can be detected on early exit.
      this.recentStderr.set(sessionId, "");
      if (proc.stderr && typeof proc.stderr !== "number") {
        this.pipeStream(sessionId, proc.stderr, "stderr", (text) => {
          const prev = this.recentStderr.get(sessionId) ?? "";
          this.recentStderr.set(sessionId, (prev + text).slice(-4096));
        });
      }
      // Hand the live process to the bridge, which attaches a ClaudeAdapter to
      // its stdin/stdout (mirrors the /ws/cli open path for WS sessions).
      info.state = "connected";
      companionBus.emit("session:cli-stdio-ready", {
        sessionId,
        proc: proc as Subprocess<"pipe", "pipe", "pipe">,
      });
    } else {
      // Stream stdout/stderr for debugging
      this.pipeOutput(sessionId, proc);
    }

    // Monitor process exit
    const spawnedAt = Date.now();
    proc.exited.then((exitCode) => {
      console.log(`[cli-launcher] Session ${sessionId} exited (code=${exitCode})`);
      const session = this.sessions.get(sessionId);
      if (session) {
        session.state = "exited";
        session.exitCode = exitCode;

        // A quick exit right after `--resume` is AMBIGUOUS: the transcript may be
        // gone (cleanupPeriodDays pruned it), or the launch simply failed for a
        // reason that has nothing to do with the transcript — network down, API
        // 5xx, a relaunch racing another relaunch. Clearing cliSessionId is
        // irreversible: it throws away the whole conversation context. So it is
        // only done when the evidence is unambiguous:
        //  - the transcript file is genuinely missing on disk, or
        //  - resuming the SAME transcript has failed this many times in a row.
        // (2026-09-08: a 3.4 s exit during a network drop discarded a 13.7 MB,
        // perfectly intact transcript. This guard is the fix.)
        const uptime = Date.now() - spawnedAt;
        if (uptime < CliLauncher.RESUME_QUICK_EXIT_MS && options.resumeSessionId) {
          const resumeId = options.resumeSessionId;
          const transcriptOnDisk = claudeTranscriptExists(resumeId);
          const failures = (session.resumeFailures ?? 0) + 1;
          session.resumeFailures = failures;
          if (!transcriptOnDisk) {
            console.error(`[cli-launcher] Session ${sessionId} exited ${uptime}ms after --resume and transcript ${resumeId} is missing on disk. Clearing cliSessionId for fresh start.`);
            session.cliSessionId = undefined;
            session.resumeFailures = 0;
          } else if (failures >= CliLauncher.RESUME_MAX_FAILURES) {
            console.error(`[cli-launcher] Session ${sessionId} exited ${uptime}ms after --resume ${failures} times in a row (transcript present). Clearing cliSessionId for fresh start.`);
            session.cliSessionId = undefined;
            session.resumeFailures = 0;
          } else {
            console.warn(`[cli-launcher] Session ${sessionId} exited ${uptime}ms after --resume (attempt ${failures}/${CliLauncher.RESUME_MAX_FAILURES}); transcript is on disk — keeping cliSessionId for the next relaunch.`);
          }
        } else if (uptime >= CliLauncher.RESUME_QUICK_EXIT_MS) {
          // A run that survived the startup window proves the transcript resumes fine.
          session.resumeFailures = 0;
        }

        // Runtime backstop for stdio mode: a quick non-zero exit whose stderr
        // complains about an unknown/unsupported flag means the installed CLI
        // is too old for this Companion build. Flag it so the UI banner asks
        // the user to run `claude update`.
        if (useStdio && (exitCode ?? 1) !== 0 && uptime < 10000) {
          const stderr = this.recentStderr.get(sessionId) ?? "";
          if (/(unknown|unrecognized|invalid)\s+(option|argument|flag)|--(include-partial-messages|input-format|output-format)\b[^\n]*\b(unknown|unrecognized|invalid|not)\b/i.test(stderr)) {
            const detail = (stderr.match(/[^\n]*(?:unknown|unrecognized|invalid)[^\n]*/i)?.[0] ?? "unsupported CLI flag").trim().slice(0, 200);
            console.error(`[cli-launcher] Session ${sessionId}: Claude CLI appears too old for stdio mode — ${detail}`);
            markClaudeCliRuntimeIncompatible(parseClaudeVersion(stderr), detail);
          }
        }
      }
      this.recentStderr.delete(sessionId);
      this.processes.delete(sessionId);
      if (bridgeConfigPath) {
        try { unlinkSync(bridgeConfigPath); } catch { /* already gone */ }
      }
      this.persistState();
      companionBus.emit("session:exited", { sessionId, exitCode });
    });

    this.persistState();
  }

  /**
   * Make a session's own CODEX_HOME ready before every Codex spawn: seed it
   * from ~/.codex, then (re)write the `companion` MCP server entry.
   */
  /**
   * Brain tokens and the private MCP proxy token reach Codex as env vars for
   * its MCP headers; keep them out of the shell commands it runs (see
   * codexShellExcludeOverride).
   */
  private hideBrainTokensFromShell(args: string[], codexHome: string, env: Record<string, string> | undefined): void {
    if (!env || !Object.keys(env).some((k) => k.startsWith("COMPANION_BRAIN_") || k.startsWith("COMPANION_MCP_AUTH_"))) return;
    let toml = "";
    try {
      toml = readFileSync(join(codexHome, "config.toml"), "utf-8");
    } catch {
      /* no config yet: only our pattern */
    }
    args.push("-c", codexShellExcludeOverride(toml));
  }

  private prepareCodexHome(
    codexHome: string,
    sessionId: string,
    info: SdkSessionInfo,
  ): { writableRoots: string[]; env: Record<string, string> } {
    mkdirSync(codexHome, { recursive: true });
    const withDomain = usesDomain(info);
    // A domain session gets a generated AGENTS.md (which includes the user's
    // global one) instead of the link to ~/.codex/AGENTS.md.
    this.seedCodexHome(codexHome, { linkAgentsMd: !withDomain });
    // After seeding: config.toml may just have been copied from ~/.codex.
    if (!withDomain) {
      this.syncCodexMcp(sessionId, codexHome);
      return { writableRoots: [], env: {} };
    }
    try {
      const prepared = prepareCodexDomainHome(codexHome, info.domain, {
        userAgentsMdPath: join(getLegacyCodexHome(), "AGENTS.md"),
        sessionId,
      });
      if (this.syncCodexMcp(sessionId, codexHome, prepared.mcp)) prepared.commit();
      // A sandboxed (workspace-write) session must still be able to save notes.
      // env: the brain's bearer token, which config.toml only names
      // (bearer_token_env_var): CODEX_HOME is not a private folder.
      return { writableRoots: [prepared.resolved.memoryDir], env: prepared.env };
    } catch (err) {
      console.warn(`[cli-launcher] Could not prepare domain "${info.domain}" in ${codexHome}; starting without it:`, err);
      this.syncCodexMcp(sessionId, codexHome);
      return { writableRoots: [], env: {} };
    }
  }

  private seedCodexHome(codexHome: string, opts: { linkAgentsMd: boolean }): void {
    const legacyHome = getLegacyCodexHome();
    if (resolve(legacyHome) === resolve(codexHome) || !existsSync(legacyHome)) {
      return;
    }

    // Bootstrap only the user-level artifacts Codex needs (auth/config/skills),
    // while intentionally skipping sessions/sqlite to avoid stale rollout indexes.
    // NOTE: auth.json is deliberately NOT copied — see linkAuthJson().
    const fileSeeds = ["config.toml", "models_cache.json", "version.json"];
    for (const name of fileSeeds) {
      try {
        const src = join(legacyHome, name);
        const dest = join(codexHome, name);
        if (!existsSync(dest) && existsSync(src)) {
          copyFileSync(src, dest);
        }
      } catch (e) {
        console.warn(`[cli-launcher] Failed to bootstrap ${name} from legacy home:`, e);
      }
    }

    const dirSeeds = ["skills", "vendor_imports", "prompts", "rules"];
    for (const name of dirSeeds) {
      try {
        const src = join(legacyHome, name);
        const dest = join(codexHome, name);
        if (!existsSync(dest) && existsSync(src)) {
          cpSync(src, dest, { recursive: true, dereference: true });
        }
      } catch (e) {
        console.warn(`[cli-launcher] Failed to bootstrap ${name}/ from legacy home:`, e);
      }
    }

    this.linkAuthJson(codexHome, legacyHome);
    if (opts.linkAgentsMd) this.linkGlobalAgentsMd(codexHome, legacyHome);
  }

  /**
   * Expose the user's global Codex instructions (~/.codex/AGENTS.md) to the
   * session. Codex reads global instructions from $CODEX_HOME/AGENTS.md, and
   * every Companion session gets its own CODEX_HOME, so without this link the
   * global file never reaches Companion-hosted Codex sessions.
   *
   * A link (not a copy) keeps sessions in step with later edits. A real file
   * already in the session home is the user's per-session override and is left
   * alone; a link whose global source is gone is removed.
   */
  private linkGlobalAgentsMd(codexHome: string, legacyHome: string): void {
    const src = join(legacyHome, "AGENTS.md");
    const dest = join(codexHome, "AGENTS.md");
    try {
      let destStat: ReturnType<typeof lstatSync> | null = null;
      try { destStat = lstatSync(dest); } catch { /* absent */ }
      if (destStat && !destStat.isSymbolicLink()) return; // per-session override

      const srcExists = existsSync(src);
      if (destStat) {
        if (srcExists && resolve(readlinkSync(dest)) === resolve(src)) return; // already correct
        unlinkSync(dest);
      }
      if (srcExists) symlinkSync(src, dest);
    } catch (e) {
      console.warn(`[cli-launcher] Failed to link AGENTS.md to the global Codex home:`, e);
    }
  }

  /**
   * Point a session's auth.json at the user's global one instead of copying it.
   *
   * ChatGPT-plan OAuth rotates refresh tokens: every refresh mints a new one and
   * revokes the previous one server-side. A per-session *copy* therefore dies the
   * moment any other copy refreshes — permanently, because the dead token is on
   * disk, so reconnecting or respawning re-reads the same revoked credentials and
   * the user sees "your refresh token was revoked. Please log out and sign in
   * again." Sharing one file is what Codex itself expects from concurrent
   * processes (it re-reads auth.json before refreshing and skips the refresh when
   * another process already rotated it), and Codex writes auth.json in place, so
   * the symlink survives a rotation and every session sees the new token.
   *
   * Self-healing: a regular file left by an older Companion (or by a write that
   * replaced the link) is folded back into the global home when it holds the
   * newer rotation, then replaced by the symlink.
   */
  private linkAuthJson(codexHome: string, legacyHome: string): void {
    const src = join(legacyHome, "auth.json");
    const dest = join(codexHome, "auth.json");
    try {
      let destStat: ReturnType<typeof lstatSync> | null = null;
      try { destStat = lstatSync(dest); } catch { /* absent */ }

      if (destStat?.isSymbolicLink()) {
        if (resolve(readlinkSync(dest)) === resolve(src)) return; // already correct
        unlinkSync(dest);
      } else if (destStat) {
        // A real file: keep whichever credentials are newer before dropping it.
        if (!existsSync(src) || authRefreshedAt(dest) > authRefreshedAt(src)) {
          copyFileSync(dest, src);
        }
        unlinkSync(dest);
      }

      if (!existsSync(src)) return; // nothing to link to; Codex will prompt to log in
      symlinkSync(src, dest);
    } catch (e) {
      console.warn(`[cli-launcher] Failed to link auth.json to the global Codex home:`, e);
    }
  }

  /**
   * Codex fork (see ForkSource): while the session has no thread of its own,
   * copy the source rollout into this session's CODEX_HOME at the same
   * sessions/YYYY/MM/DD path, so `thread/fork` finds it by id. The source
   * file is only read. Returns the thread id to fork, or undefined.
   */
  private prepareCodexFork(codexHome: string, info: SdkSessionInfo): string | undefined {
    const fork = info.forkSource;
    if (info.cliSessionId || !fork) return undefined;
    if (fork.rolloutPath) {
      const marker = `${sep}sessions${sep}`;
      const at = fork.rolloutPath.lastIndexOf(marker);
      const rel = at >= 0 ? fork.rolloutPath.slice(at + marker.length) : basename(fork.rolloutPath);
      const dest = join(codexHome, "sessions", rel);
      try {
        if (!existsSync(dest)) {
          mkdirSync(dirname(dest), { recursive: true });
          copyFileSync(fork.rolloutPath, dest);
        }
      } catch (err) {
        // thread/fork then fails with Codex's own "no rollout found" error,
        // which fails the run with a clear message.
        console.warn(`[cli-launcher] Could not copy the fork source rollout ${fork.rolloutPath}:`, err);
      }
    }
    return fork.cliSessionId;
  }

  /**
   * Spawn a Codex app-server subprocess for a session.
   * Transport (stdio vs WebSocket) is selected by `COMPANION_CODEX_TRANSPORT`.
   */
  /**
   * The effort a Codex spawn passes (`-c model_reasoning_effort`), and reports
   * in its session_init: only a level the model accepts (levels are per model).
   */
  private codexLaunchEffort(options: LaunchOptions): string | undefined {
    return options.effort && isValidCodexEffort(options.model, options.effort) ? options.effort : undefined;
  }

  private spawnCodex(sessionId: string, info: SdkSessionInfo, options: LaunchOptions): Promise<void> | void {
    const useWs = isCodexWsTransportEnabled();
    if (useWs) {
      return this.spawnCodexWs(sessionId, info, options);
    } else {
      this.spawnCodexStdio(sessionId, info, options);
    }
  }

  /**
   * Spawn Codex with WebSocket transport.
   * Codex listens on `ws://127.0.0.1:PORT`, Companion connects as a client.
   */
  private async spawnCodexWs(sessionId: string, info: SdkSessionInfo, options: LaunchOptions): Promise<void> {
    const connectTimeoutMs = Math.max(1000, parseInt(process.env.COMPANION_CODEX_WS_CONNECT_TIMEOUT_MS ?? "", 10) || 30000);
    const pongTimeoutMs = Math.max(1000, parseInt(process.env.COMPANION_CODEX_PONG_TIMEOUT_MS ?? "", 10) || 30000);

    let binary = options.codexBinary || "codex";
    const resolved = resolveBinary(binary);
    if (resolved) {
      binary = resolved;
    } else {
      console.error(`[cli-launcher] Binary "${binary}" not found in PATH`);
      info.state = "exited";
      info.exitCode = 127;
      this.persistState();
      return;
    }

    let codexPort: number;
    try {
      codexPort = await findFreePort(
        4500,
        4600,
        (port) => this.claimedCodexWsPorts.has(port),
      );
      this.claimCodexWsPort(codexPort);
      // Set immediately after claiming so any downstream failure can release it.
      info.codexWsPort = codexPort;
    } catch (err) {
      console.error(`[cli-launcher] Failed to find free port for Codex WS: ${err}`);
      info.state = "exited";
      info.exitCode = 1;
      this.persistState();
      return;
    }

    const listenAddr = `ws://127.0.0.1:${codexPort}`;

    const args: string[] = ["app-server", "--listen", listenAddr];
    const effort = this.codexLaunchEffort(options);
    args.push(...codexLaunchFlags(info, { internetAccess: options.codexInternetAccess, effort }));
    const codexHome = resolveCompanionCodexSessionHome(
      sessionId,
      options.codexHome,
    );
    const { writableRoots, env: domainEnv } = this.prepareCodexHome(codexHome, sessionId, info);
    this.hideBrainTokensFromShell(args, codexHome, domainEnv);

    const { spawnCmd, spawnEnv } = buildCodexSpawn(binary, args, { ...options.env, ...domainEnv }, codexHome);

    console.log(
      `[cli-launcher] Spawning Codex WS session ${sessionId}: ` +
      sanitizeSpawnArgsForLog(spawnCmd),
    );

    const proc = Bun.spawn(spawnCmd, {
      cwd: info.cwd,
      env: spawnEnv,
      stdin: "ignore",
      stdout: "pipe",
      stderr: "pipe",
    });

    info.pid = proc.pid;
    this.processes.set(sessionId, proc);

    // Pipe stdout/stderr for debugging (JSON-RPC goes over WebSocket now)
    if (proc.stdout && typeof proc.stdout !== "number") this.pipeStream(sessionId, proc.stdout, "stdout");
    const exitReason = this.watchCodexStderr(sessionId, proc);

    // Store WS metadata
    const wsUrl = `ws://127.0.0.1:${codexPort}`;
    info.codexWsUrl = wsUrl;

    // Connect to Codex app-server through a Node helper process that uses the
    // `ws` package directly (with perMessageDeflate disabled). This avoids a Bun
    // runtime compatibility issue where the `ws` client can mis-handle a valid
    // 101 upgrade response from Codex's Rust WS server.
    const proxyNodeCandidate = join(resolve(binary, ".."), "node");
    const proxyNode = existsSync(proxyNodeCandidate) ? proxyNodeCandidate : "node";
    const proxyProc = Bun.spawn([proxyNode, CODEX_WS_PROXY_PATH, wsUrl, String(connectTimeoutMs), String(pongTimeoutMs)], {
      cwd: info.cwd,
      env: {
        ...process.env,
        ...COMPANION_PRIVATE_ENV,
        PATH: getEnrichedPath(),
      },
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });
    this.codexWsProxies.set(sessionId, proxyProc);
    // proxy stdout is the JSON-RPC protocol stream (consumed by CodexAdapter).
    // Only pipe stderr for diagnostics to avoid locking stdout.
    const proxyStderr = proxyProc.stderr;
    if (proxyStderr && typeof proxyStderr !== "number") {
      this.pipeStream(sessionId, proxyStderr, "stderr");
    }

    // Create CodexAdapter using stdio transport to the proxy process.
    const adapter = new CodexAdapter(proxyProc, sessionId, {
      model: options.model,
      cwd: info.cwd,
      approvalMode: options.permissionMode,
      threadId: info.cliSessionId,
      forkFromThreadId: this.prepareCodexFork(codexHome, info),
      sandbox: options.codexSandbox,
      networkAccess: options.codexInternetAccess !== false,
      recorder: this.recorder ?? undefined,
      systemPrompt: options.systemPrompt,
      extraWritableRoots: writableRoots,
      effort,
      exitReason,
      agentRunStart: !!info.agentId && !info.cliSessionId,
      killProcess: async () => {
        try {
          proxyProc.kill("SIGTERM");
        } catch {}
        try {
          proc.kill("SIGTERM");
        } catch {}
        await Promise.race([
          Promise.allSettled([proxyProc.exited, proc.exited]),
          new Promise((r) => setTimeout(r, 5000)),
        ]);
      },
    });

    // Handle init errors
    adapter.onInitError((error) => {
      console.error(`[cli-launcher] Codex WS session ${sessionId} init failed: ${error}`);
      try { proxyProc.kill("SIGTERM"); } catch {}
      // The session may already run on a newer process: leave its record alone.
      if (this.replaced(sessionId, proc)) return;
      companionBus.emit("session:init-failed", { sessionId, error });
      this.codexWsProxies.delete(sessionId);
      const session = this.sessions.get(sessionId);
      if (session) {
        session.state = "exited";
        session.exitCode = 1;
        // Keep cliSessionId: a launch that failed says nothing about the
        // conversation, and clearing it loses the whole context. A thread that
        // is really gone is handled by the adapter (it starts a new one).
        this.releaseCodexWsPort(session);
      }
      this.persistState();
    });

    // Notify the WsBridge to attach this adapter
    companionBus.emit("backend:codex-adapter-created", { sessionId, adapter });

    info.state = "connected";

    // Monitor both the proxy connection process and Codex itself: whichever
    // exits first ends the session.
    let exitHandled = false;
    const handleWsSessionExit = (exitCode: number | null, source: "proxy" | "codex") => {
      if (exitHandled) return;
      exitHandled = true;
      console.log(`[cli-launcher] Codex WS session ${sessionId} exited via ${source} (code=${exitCode})`);

      // Notify the adapter that the transport is gone so it can clean up
      // pending promises and stop accepting messages immediately.
      adapter.handleTransportClose();

      // Kill the other process too — if the proxy exits, kill Codex and vice versa.
      // This prevents orphaned processes lingering after a partial crash.
      // Note: The SIGTERM will cause the sibling to exit, which fires its own
      // exit handler, but the `exitHandled` guard above ensures it's a no-op.
      if (source === "proxy") {
        // Codex may take seconds to go: a relaunch has to wait for it.
        void this.stopProcess(sessionId, proc, CliLauncher.RELAUNCH_GRACE_MS);
      } else {
        try { proxyProc.kill("SIGTERM"); } catch {}
      }
      if (this.replaced(sessionId, proc)) return;

      const session = this.sessions.get(sessionId);
      if (session) {
        session.state = "exited";
        session.exitCode = exitCode;
        this.releaseCodexWsPort(session);
      }
      this.processes.delete(sessionId);
      this.codexWsProxies.delete(sessionId);
      this.persistState();
      companionBus.emit("session:exited", { sessionId, exitCode });
    };

    proxyProc.exited.then((exitCode) => {
      handleWsSessionExit(exitCode, "proxy");
    });

    proc.exited.then((exitCode) => {
      handleWsSessionExit(exitCode, "codex");
    });

    this.persistState();
  }

  /**
   * Spawn Codex with stdio transport (legacy).
   * Unlike Claude Code (which connects back via WebSocket), Codex uses stdin/stdout.
   */
  private spawnCodexStdio(sessionId: string, info: SdkSessionInfo, options: LaunchOptions): void {

    let binary = options.codexBinary || "codex";
    const resolved = resolveBinary(binary);
    if (resolved) {
      binary = resolved;
    } else {
      console.error(`[cli-launcher] Binary "${binary}" not found in PATH`);
      info.state = "exited";
      info.exitCode = 127;
      this.persistState();
      return;
    }

    const args: string[] = ["app-server"];
    const effort = this.codexLaunchEffort(options);
    args.push(...codexLaunchFlags(info, { internetAccess: options.codexInternetAccess, effort }));
    const codexHome = resolveCompanionCodexSessionHome(
      sessionId,
      options.codexHome,
    );
    const { writableRoots, env: domainEnv } = this.prepareCodexHome(codexHome, sessionId, info);
    this.hideBrainTokensFromShell(args, codexHome, domainEnv);

    const { spawnCmd, spawnEnv } = buildCodexSpawn(binary, args, { ...options.env, ...domainEnv }, codexHome);

    console.log(
      `[cli-launcher] Spawning Codex session ${sessionId}: ` +
      sanitizeSpawnArgsForLog(spawnCmd),
    );

    const proc = Bun.spawn(spawnCmd, {
      cwd: info.cwd,
      env: spawnEnv,
      stdin: "pipe",
      stdout: "pipe",
      stderr: "pipe",
    });

    info.pid = proc.pid;
    this.processes.set(sessionId, proc);

    // Pipe stderr for debugging (stdout is used for JSON-RPC)
    const exitReason = this.watchCodexStderr(sessionId, proc);

    // Create the CodexAdapter which handles JSON-RPC and message translation
    // Pass the raw permission mode — the adapter maps it to Codex's approval policy
    const adapter = new CodexAdapter(proc, sessionId, {
      model: options.model,
      cwd: info.cwd,
      approvalMode: options.permissionMode,
      threadId: info.cliSessionId,
      forkFromThreadId: this.prepareCodexFork(codexHome, info),
      sandbox: options.codexSandbox,
      networkAccess: options.codexInternetAccess !== false,
      recorder: this.recorder ?? undefined,
      systemPrompt: options.systemPrompt,
      extraWritableRoots: writableRoots,
      effort,
      exitReason,
      agentRunStart: !!info.agentId && !info.cliSessionId,
    });

    // Handle init errors — mark session as exited so UI shows failure.
    adapter.onInitError((error) => {
      console.error(`[cli-launcher] Codex session ${sessionId} init failed: ${error}`);
      // Codex itself may be fine (a conversation it could not reopen): stop it,
      // so that its exit ends the session as in the WebSocket launch.
      void this.stopProcess(sessionId, proc, CliLauncher.RELAUNCH_GRACE_MS);
      if (this.replaced(sessionId, proc)) return;
      companionBus.emit("session:init-failed", { sessionId, error });
      const session = this.sessions.get(sessionId);
      if (session) {
        session.state = "exited";
        session.exitCode = 1;
        // cliSessionId stays: see the WebSocket launch above.
      }
      this.persistState();
    });

    // Notify the WsBridge to attach this adapter
    companionBus.emit("backend:codex-adapter-created", { sessionId, adapter });

    // Mark as connected immediately (no WS handshake needed for stdio)
    info.state = "connected";

    // Monitor process exit
    proc.exited.then((exitCode) => {
      console.log(`[cli-launcher] Codex session ${sessionId} exited (code=${exitCode})`);
      if (this.replaced(sessionId, proc)) return;
      const session = this.sessions.get(sessionId);
      if (session) {
        session.state = "exited";
        session.exitCode = exitCode;
      }
      this.processes.delete(sessionId);
      this.persistState();
      companionBus.emit("session:exited", { sessionId, exitCode });
    });

    this.persistState();
  }

  /**
   * Mark a session as connected (called when CLI establishes WS connection).
   */
  markConnected(sessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session && (session.state === "starting" || session.state === "connected")) {
      session.state = "connected";
      console.log(`[cli-launcher] Session ${sessionId} connected via WebSocket`);
      this.persistState();
    }
  }

  /**
   * Store the CLI's internal session ID (from system.init message).
   * This is needed for --resume on relaunch.
   */
  setCLISessionId(sessionId: string, cliSessionId: string): void {
    const session = this.sessions.get(sessionId);
    if (session) {
      session.cliSessionId = cliSessionId;
      this.persistState();
    }
  }

  /**
   * Kill a session's CLI process.
   */
  async kill(sessionId: string): Promise<boolean> {
    // Attribution: SIGTERMs used to be unlogged, making mid-turn kills
    // untraceable (see the 2026-09-02 lost-answer forensics).
    console.log(`[cli-launcher] kill() requested for ${sessionId} — by: ${callerOf()}`);
    // A relaunch that has not started the new process yet must not start it.
    const relaunch = this.relaunches.get(sessionId);
    if (relaunch?.stopping) relaunch.cancelled = true;
    const proxy = this.codexWsProxies.get(sessionId);
    if (proxy) {
      try { proxy.kill("SIGTERM"); } catch {}
      this.codexWsProxies.delete(sessionId);
    }

    const proc = this.processes.get(sessionId);
    if (!proc) {
      // Its proxy went first, or a relaunch is stopping it.
      const stopping = this.stopping.get(sessionId);
      await stopping;
      return !!proxy || !!stopping;
    }

    // Wait up to 5s for graceful exit, then force kill
    await this.stopProcess(sessionId, proc, 5_000);

    // Relaunched while the old process was stopping: the record is the new one's.
    if (this.replaced(sessionId, proc)) return true;

    const session = this.sessions.get(sessionId);
    if (session) {
      session.state = "exited";
      session.exitCode = -1;
      this.releaseCodexWsPort(session);
    }
    this.processes.delete(sessionId);
    this.persistState();
    return true;
  }

  /**
   * List all sessions (active + recently exited).
   */
  listSessions(): SdkSessionInfo[] {
    return Array.from(this.sessions.values());
  }

  /**
   * Get a specific session.
   */
  getSession(sessionId: string): SdkSessionInfo | undefined {
    return this.sessions.get(sessionId);
  }

  /**
   * Check if a session exists and is alive (not exited).
   */
  isAlive(sessionId: string): boolean {
    const session = this.sessions.get(sessionId);
    return !!session && session.state !== "exited";
  }

  /**
   * Set the archived flag on a session.
   */
  setArchived(sessionId: string, archived: boolean): void {
    const info = this.sessions.get(sessionId);
    if (info) {
      info.archived = archived;
      this.persistState();
    }
  }

  /**
   * Update the model on a session's stored info so the next spawn/relaunch
   * uses the new value. Used when the user switches models mid-session —
   * the Claude CLI's `set_model` control_request silently no-ops, so the
   * caller pairs this with `relaunch()` to actually swap the running CLI.
   */
  setModel(sessionId: string, model: string): boolean {
    const info = this.sessions.get(sessionId);
    if (!info) return false;
    info.model = model;
    this.persistState();
    return true;
  }

  /**
   * Update the reasoning-effort level on a session's stored info so the next
   * relaunch uses it. Like `setModel`, effort can only be applied at launch
   * (`--effort`), so the caller pairs this with `relaunch()`.
   */
  setUltracode(sessionId: string, enabled: boolean): boolean {
    const info = this.sessions.get(sessionId);
    if (!info) return false;
    info.ultracode = enabled;
    this.persistState();
    return true;
  }

  /**
   * Move a session to another working folder. The next (re)launch starts the
   * CLI there; the conversation is resumed by id, so the context is kept.
   * The worktree repo root no longer applies to the new folder.
   */
  setCwd(sessionId: string, cwd: string, opts: { pinnedMemoryDir?: string } = {}): boolean {
    const info = this.sessions.get(sessionId);
    if (!info) return false;
    info.cwd = cwd;
    delete info.repoRoot;
    if (opts.pinnedMemoryDir) info.pinnedMemoryDir = opts.pinnedMemoryDir;
    this.persistState();
    return true;
  }

  /**
   * Move a (non-legacy) session to another domain. The next (re)launch spawns
   * it with the new domain's memory, skills, MCP servers and instructions.
   */
  setDomain(sessionId: string, domain: string): boolean {
    const info = this.sessions.get(sessionId);
    if (!info || !usesDomain(info)) return false;
    info.domain = domain;
    this.persistState();
    return true;
  }

  /**
   * Migrate a legacy session (from before domains) into a domain: from the
   * next (re)launch it spawns with the domain's memory, skills, MCP servers
   * and instructions instead of its folder-based memory. The folder does not
   * move. A pinned memory folder is kept on record but no longer applies.
   */
  migrateToDomain(sessionId: string, domain: string): boolean {
    const info = this.sessions.get(sessionId);
    if (!info || usesDomain(info)) return false;
    info.domain = domain;
    delete info.legacyMemory;
    this.persistState();
    return true;
  }

  setEffort(sessionId: string, effort: string): boolean {
    const info = this.sessions.get(sessionId);
    if (!info) return false;
    info.effort = effort;
    this.persistState();
    return true;
  }

  /**
   * Remove a session from the internal map (after kill or cleanup).
   */
  removeSession(sessionId: string) {
    this.releaseCodexWsPort(this.sessions.get(sessionId));
    this.sessions.delete(sessionId);
    this.processes.delete(sessionId);
    this.codexWsProxies.delete(sessionId);
    this.forgetRequestEnv(sessionId);
    this.forgetMcpConfig(sessionId);
    removeDomainRuntime(sessionId);
    this.persistState();
  }

  /**
   * Remove exited sessions from the list.
   */
  pruneExited(): number {
    let pruned = 0;
    for (const [id, session] of this.sessions) {
      if (session.state === "exited") {
        this.releaseCodexWsPort(session);
        this.sessions.delete(id);
        this.forgetRequestEnv(id);
        this.forgetMcpConfig(id);
        removeDomainRuntime(id);
        this.codexWsProxies.delete(id);
        pruned++;
      }
    }
    return pruned;
  }

  /**
   * Kill all sessions.
   */
  async killAll(): Promise<void> {
    const ids = [...this.processes.keys()];
    await Promise.all(ids.map((id) => this.kill(id)));
  }

  private async pipeStream(
    sessionId: string,
    stream: ReadableStream<Uint8Array> | null,
    label: "stdout" | "stderr",
    onText?: (text: string) => void,
  ): Promise<void> {
    if (!stream) return;
    const reader = stream.getReader();
    const decoder = new TextDecoder();
    const log = label === "stdout" ? console.log : console.error;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        const text = decoder.decode(value);
        if (text.trim()) {
          log(`[session:${sessionId}:${label}] ${text.trimEnd()}`);
        }
        onText?.(text);
      }
    } catch {
      // stream closed
    }
  }

  /**
   * Log a Codex process's stderr and keep its tail. The returned function says
   * why that process exited by itself (its error line, or its exit code), or
   * null when it did not: what "Transport closed" alone never told.
   */
  private watchCodexStderr(sessionId: string, proc: Subprocess): () => Promise<string | null> {
    let tail = "";
    const stderr = proc.stderr;
    const drained = stderr && typeof stderr !== "number"
      ? this.pipeStream(sessionId, stderr, "stderr", (text) => { tail = (tail + text).slice(-4096); })
      : Promise.resolve();
    const within = <T>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<undefined>((r) => setTimeout(() => r(undefined), ms))]);
    return async () => {
      const code = await within(proc.exited.catch(() => undefined), 1000);
      // Still running, or stopped by a signal (by us: its proxy went first).
      if (typeof code !== "number" || code <= 0 || code >= 128) return null;
      await within(drained, 500);
      return codexExitReason(tail) ?? `codex exited with code ${code}`;
    };
  }

  private pipeOutput(sessionId: string, proc: Subprocess, opts?: { skipStdout?: boolean }): void {
    const stdout = proc.stdout;
    const stderr = proc.stderr;
    // In stdio bridge mode the adapter owns stdout (the NDJSON protocol stream),
    // so a second reader here would steal bytes from it.
    if (!opts?.skipStdout && stdout && typeof stdout !== "number") {
      this.pipeStream(sessionId, stdout, "stdout");
    }
    if (stderr && typeof stderr !== "number") {
      this.pipeStream(sessionId, stderr, "stderr");
    }
  }
}
