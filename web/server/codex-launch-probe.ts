/**
 * Does this Codex CLI start the way Companion starts it?
 *
 * Codex 0.178 refused a `-c` key older versions ignored: every Codex session
 * stopped right after an automatic update, while `codex` in a terminal kept
 * working. So after an update the new CLI is started once as a session would
 * be (same flags, same transport) and has to answer `initialize`. Nothing is
 * sent to a model: CODEX_HOME is an empty folder, without the login, because a
 * second copy of it could log the real sessions out when its token is renewed.
 */
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { COMPANION_HOME } from "./paths.js";
import { getEnrichedPath } from "./path-resolver.js";
import { codexShellExcludeOverride } from "./brain/brain-runtime.js";
import {
  buildCodexSpawn,
  codexExitReason,
  codexLaunchFlags,
  CODEX_WS_PROXY_PATH,
  COMPANION_PRIVATE_ENV,
  findFreePort,
  isCodexWsTransportEnabled,
} from "./cli-launcher.js";

const PROBE_TIMEOUT_MS = 30_000;
/** Outside the range of the sessions (4500-4600): a probe never takes a session's port. */
const PROBE_PORTS = [4700, 4800] as const;

/** Why the CLI does not start, or null when it does. */
export async function probeCodexLaunch(bin: string, timeoutMs = PROBE_TIMEOUT_MS): Promise<string | null> {
  mkdirSync(COMPANION_HOME, { recursive: true });
  const home = mkdtempSync(join(COMPANION_HOME, "codex-probe-"));
  const children: ChildProcess[] = [];
  try {
    const ws = isCodexWsTransportEnabled();
    const url = ws ? `ws://127.0.0.1:${await findFreePort(...PROBE_PORTS)}` : "";
    const args = [
      "app-server",
      ...(ws ? ["--listen", url] : []),
      ...codexLaunchFlags({}, { internetAccess: true, effort: "high" }),
      "-c", codexShellExcludeOverride(""),
    ];
    const { spawnCmd, spawnEnv } = buildCodexSpawn(bin, args, undefined, home);
    const codex = spawn(spawnCmd[0], spawnCmd.slice(1), { cwd: home, env: spawnEnv as NodeJS.ProcessEnv, stdio: [ws ? "ignore" : "pipe", ws ? "ignore" : "pipe", "pipe"],
      // Its own group: an empty CODEX_HOME makes Codex start git to fetch its plugins.
      detached: true,
    });
    children.push(codex);
    // Sessions reach the WebSocket through this same Node helper.
    const rpc = ws
      ? spawn("node", [CODEX_WS_PROXY_PATH, url, String(timeoutMs), String(timeoutMs)], {
          cwd: home, env: { ...process.env, ...COMPANION_PRIVATE_ENV, PATH: getEnrichedPath() } as NodeJS.ProcessEnv, stdio: ["pipe", "pipe", "ignore"],
        })
      : codex;
    if (rpc !== codex) children.push(rpc);
    return await answersInitialize(codex, rpc, timeoutMs);
  } catch (err) {
    return err instanceof Error ? err.message : String(err);
  } finally {
    await Promise.all(children.map(stop));
    // What Codex started and left behind.
    if (process.platform !== "win32" && children[0]?.pid) try { process.kill(-children[0].pid, "SIGKILL"); } catch { /* nothing left */ }
    rmSync(home, { recursive: true, force: true });
  }
}

/** Send `initialize` and wait for its answer, the process's exit, or the timeout. */
function answersInitialize(codex: ChildProcess, rpc: ChildProcess, timeoutMs: number): Promise<string | null> {
  return new Promise((resolve) => {
    let stderr = "";
    let stdout = "";
    const timer = setTimeout(() => resolve(`no answer to initialize within ${Math.round(timeoutMs / 1000)} s`), timeoutMs);
    const done = (why: string | null) => { clearTimeout(timer); resolve(why); };
    codex.stderr?.on("data", (d: Buffer) => { stderr = (stderr + d.toString()).slice(-4096); });
    // "close", not "exit": by then the error it printed has been read.
    codex.on("close", (code, signal) => done(codexExitReason(stderr) ?? `codex exited (${signal ?? `code ${code}`})`));
    if (rpc !== codex) rpc.on("exit", (code) => { if (codex.exitCode === null) done(`could not connect to codex app-server (code ${code})`); });
    for (const child of new Set([codex, rpc])) child.on("error", (err) => done(err.message));
    rpc.stdout?.on("data", (d: Buffer) => {
      stdout += d.toString();
      const lines = stdout.split("\n");
      stdout = lines.pop() ?? "";
      for (const line of lines) {
        let msg: { id?: number; result?: unknown; error?: { message?: string } };
        try { msg = JSON.parse(line); } catch { continue; }
        if (msg.id === 1) done(msg.result ? null : `initialize failed: ${msg.error?.message ?? "no result"}`);
      }
    });
    // A CLI that already exited closes this pipe: "close" reports it.
    rpc.stdin?.on("error", () => {});
    rpc.stdin?.write(`${JSON.stringify({
      id: 1,
      method: "initialize",
      params: { clientInfo: { name: "thecompanion", title: "The Companion", version: "1.0.0" }, capabilities: { experimentalApi: true } },
    })}\n`);
  });
}

async function stop(child: ChildProcess): Promise<void> {
  if (child.exitCode !== null || child.signalCode !== null || child.pid === undefined) return;
  const gone = new Promise<void>((r) => child.once("exit", () => r()));
  child.kill("SIGTERM");
  const kill = setTimeout(() => child.kill("SIGKILL"), 3000);
  await gone;
  clearTimeout(kill);
}
