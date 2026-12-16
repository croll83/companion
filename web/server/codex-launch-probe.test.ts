import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { chmodSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { join } from "node:path";

/**
 * The start check of a Codex CLI that was just updated (codex-launch-probe.ts).
 * Run for real against small scripts standing in for `codex app-server`:
 *  - a CLI that answers `initialize` passes, over stdio and over WebSocket
 *    (through the same Node helper sessions use);
 *  - it gets the flags sessions get, in an empty CODEX_HOME without a login;
 *  - one that refuses a flag, answers with an error, stays silent or does not
 *    exist fails with a reason a person can read;
 *  - no process and no folder is left behind.
 */

const h = vi.hoisted(() => ({ home: `/tmp/codex-launch-probe-test-${process.pid}-${Date.now()}` }));
vi.mock("./paths.js", async (original) => ({ ...(await original<object>()), COMPANION_HOME: h.home }));

import { probeCodexLaunch } from "./codex-launch-probe.js";
import { codexLaunchFlags } from "./cli-launcher.js";

// Bun.listen only finds a free port here; a Node server does the same.
vi.stubGlobal("Bun", {
  listen: ({ port }: { port: number }) => {
    const server = createServer().listen(port, "127.0.0.1");
    return { stop: () => server.close() };
  },
});

const bins = join(h.home, "bin");
const seen = join(h.home, "seen.json");

/** An executable that runs `body` with Node, after noting how it was started. */
function fakeCodex(name: string, body: string): string {
  const file = join(bins, name);
  writeFileSync(file, `#!${process.execPath}
const fs = require("node:fs");
fs.writeFileSync(${JSON.stringify(seen)}, JSON.stringify({ pid: process.pid, args: process.argv.slice(2), home: process.env.CODEX_HOME, files: fs.readdirSync(process.env.CODEX_HOME) }));
const onLine = (cb) => require("node:readline").createInterface({ input: process.stdin }).on("line", (l) => cb(JSON.parse(l)));
${body}
`);
  chmodSync(file, 0o755);
  return file;
}
const started = () => JSON.parse(readFileSync(seen, "utf-8")) as { pid: number; args: string[]; home: string; files: string[] };

beforeEach(() => {
  rmSync(h.home, { recursive: true, force: true });
  mkdirSync(bins, { recursive: true });
  process.env.COMPANION_CODEX_TRANSPORT = "stdio";
});
afterAll(() => {
  delete process.env.COMPANION_CODEX_TRANSPORT;
  rmSync(h.home, { recursive: true, force: true });
});

const ANSWER = `console.log(JSON.stringify({ id: m.id, result: { userAgent: "codex" } }))`;

describe("probeCodexLaunch", () => {
  it("passes a CLI that answers, started with the sessions' flags in an empty home", async () => {
    const bin = fakeCodex("ok", `onLine((m) => { if (m.method === "initialize") ${ANSWER}; });`);
    expect(await probeCodexLaunch(bin)).toBeNull();
    const run = started();
    expect(run.args[0]).toBe("app-server");
    const flags = codexLaunchFlags({}, { internetAccess: true, effort: "high" });
    expect(run.args.join(" ")).toContain(flags.join(" "));
    expect(run.files).toEqual([]);
    expect(() => process.kill(run.pid, 0)).toThrow();
    expect(readdirSync(h.home).filter((f) => f.startsWith("codex-probe-"))).toEqual([]);
  });

  it("passes over WebSocket, the way sessions connect", async () => {
    process.env.COMPANION_CODEX_TRANSPORT = "ws";
    const bin = fakeCodex("ws", `
const { WebSocketServer } = require(${JSON.stringify(join(process.cwd(), "node_modules/ws"))});
const port = Number(new URL(process.argv[process.argv.indexOf("--listen") + 1]).port);
new WebSocketServer({ port, host: "127.0.0.1" }).on("connection", (s) => s.on("message", (d) => {
  const m = JSON.parse(d); if (m.id) s.send(JSON.stringify({ id: m.id, result: {} }));
}));`);
    expect(await probeCodexLaunch(bin)).toBeNull();
    expect(started().args[1]).toBe("--listen");
  });

  it.each(["stdio", "ws"])("says which flag a CLI refuses (%s)", async (transport) => {
    process.env.COMPANION_CODEX_TRANSPORT = transport;
    const bin = fakeCodex("refuses", `console.error("Error: unknown configuration field \`x\` for -c/--config."); process.exit(1);`);
    expect(await probeCodexLaunch(bin)).toBe("unknown configuration field `x` for -c/--config.");
  });

  it("fails one that answers with an error, says nothing, exits or does not exist", async () => {
    expect(await probeCodexLaunch(fakeCodex("err", `onLine((m) => console.log(JSON.stringify({ id: m.id, error: { message: "bad client" } })));`))).toBe("initialize failed: bad client");
    expect(await probeCodexLaunch(fakeCodex("mute", `process.stdin.resume(); setInterval(() => {}, 1000);`), 1000)).toBe("no answer to initialize within 1 s");
    expect(await probeCodexLaunch(fakeCodex("exits", `process.exit(3);`))).toBe("codex exited (code 3)");
    expect(await probeCodexLaunch(join(bins, "missing"))).toMatch(/ENOENT/);
  });
});
