/**
 * Tests for the router MCP HTTP handler (router-mcp.ts).
 *
 * The handler is mounted on a plain Hono app exactly as the server does
 * (app.all("/mcp", handler)), and the TCP peer address is passed through
 * c.env the way Bun does it (server.requestIP), so the network check runs on
 * the same code path as in production. The RouterService is a fake object:
 * these tests cover the transport, the access checks, the rate limits and
 * the call log, not the session logic (router-service has its own tests).
 *
 * All file state (router config, call log) lives in a temp dir: the live
 * ~/.companion is never touched.
 */
import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hono } from "hono";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _resetRouterConfigForTest, getRouterConfig, updateRouterConfig, type RouterMode } from "./router-config.js";
import { createRouterMcpHandler, ROUTER_TOOLS } from "./router-mcp.js";
import type { RouterService } from "./router-service.js";

type Json = Record<string, unknown>;

let dir: string;
let logFile: string;
let clock: number;
const now = () => clock;

/** A fake service with every method the tools call; each answers ok:true. */
function makeService() {
  return {
    listDomains: vi.fn(() => ({ ok: true, domains: [] })),
    listSessions: vi.fn(() => ({ ok: true, sessions: [], total: 0 })),
    getSession: vi.fn(() => ({ ok: true, session: { id: "s1" } })),
    getMessages: vi.fn(() => ({ ok: true, session_id: "s1", messages: [], truncated: false })),
    getReply: vi.fn(async () => ({ ok: true, state: "done" })),
    sendMessage: vi.fn(async () => ({ ok: true, ticket: "t1" })),
    createSession: vi.fn(async () => ({ ok: true, session_id: "new" })),
    interrupt: vi.fn(() => ({ ok: true, interrupted: true })),
    routeCommand: vi.fn(async () => ({ ok: true, routed: true })),
  };
}

type FakeService = ReturnType<typeof makeService>;

function makeApp(service: FakeService) {
  const app = new Hono();
  app.all("/mcp", createRouterMcpHandler(service as unknown as RouterService, { logFile, now }));
  return app;
}

function setMode(mode: RouterMode) {
  updateRouterConfig({ mode });
}

function token() {
  return getRouterConfig().token;
}

interface SendOpts {
  method?: string;
  body?: string;
  headers?: Record<string, string>;
  ip?: string;
  auth?: string | null;
}

/** Send a request with the given socket peer address (127.0.0.1 by default) and the router token. */
function send(app: Hono, opts: SendOpts = {}) {
  const headers: Record<string, string> = { "content-type": "application/json", ...opts.headers };
  const auth = opts.auth === undefined ? `Bearer ${token()}` : opts.auth;
  if (auth !== null) headers.authorization = auth;
  const req = new Request("http://localhost/mcp", { method: opts.method ?? "POST", headers, body: opts.body });
  const ip = opts.ip ?? "127.0.0.1";
  return app.fetch(req, { requestIP: () => ({ address: ip }) });
}

function rpc(app: Hono, message: unknown, opts: SendOpts = {}) {
  return send(app, { ...opts, body: JSON.stringify(message) });
}

/** Call a tool and return the parsed JSON text of its result. */
async function callTool(app: Hono, name: string, args: Json = {}, id: number = 1) {
  const res = await rpc(app, { jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } });
  expect(res.status).toBe(200);
  const body = (await res.json()) as { result: { content: Array<{ type: string; text: string }>; isError?: boolean } };
  return body;
}

function textOf(body: { result: { content: Array<{ text: string }> } }): Json {
  return JSON.parse(body.result.content[0].text) as Json;
}

function logLines(): Json[] {
  if (!existsSync(logFile)) return [];
  return readFileSync(logFile, "utf-8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as Json);
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "router-mcp-test-"));
  logFile = join(dir, "logs", "router-mcp.jsonl");
  clock = Date.UTC(2026, 11, 18, 12, 0, 0);
  _resetRouterConfigForTest(join(dir, "router-mcp.json"));
});

afterEach(() => {
  _resetRouterConfigForTest();
  vi.restoreAllMocks();
  rmSync(dir, { recursive: true, force: true });
});

describe("network check", () => {
  // The router must never answer the public internet: a non-tailnet socket
  // peer is refused before the token is even looked at, and the refusal is logged.
  it("refuses a non-tailnet peer with 403 and logs the refusal", async () => {
    setMode("full");
    const service = makeService();
    const res = await rpc(makeApp(service), { jsonrpc: "2.0", id: 1, method: "ping" }, { ip: "8.8.8.8" });
    expect(res.status).toBe(403);
    expect(((await res.json()) as Json).error).toMatch(/tailnet/);
    const [line] = logLines();
    expect(line).toMatchObject({ ip: "8.8.8.8", refused: "network" });
    expect(line.ts).toBe(new Date(clock).toISOString());
  });

  // A request relayed by the local reverse proxy arrives from loopback but
  // carries the public client in X-Forwarded-For: it must be refused too,
  // and the log keeps the forwarded address for the post-mortem.
  it("refuses loopback with a public X-Forwarded-For", async () => {
    setMode("full");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "ping" }, { headers: { "x-forwarded-for": "203.0.113.9" } });
    expect(res.status).toBe(403);
    expect(logLines()[0]).toMatchObject({ ip: "127.0.0.1", refused: "network", forwarded: "203.0.113.9" });
  });

  // A request with no socket address at all (no Bun server in c.env) is
  // treated as untrusted rather than crashing.
  it("refuses a request without a socket address", async () => {
    setMode("full");
    const app = makeApp(makeService());
    const res = await app.fetch(new Request("http://localhost/mcp", { method: "POST", body: "{}" }), {});
    expect(res.status).toBe(403);
    expect(logLines()[0]).toMatchObject({ ip: "", refused: "network" });
  });

  // Refusals are logged at most once a minute per address and reason (since
  // 8601cdb), so a flood from one address cannot rotate the real calls out of
  // the 5 MB log. Every request is still refused; only the log is thinned.
  it("logs a network refusal at most once a minute per address", async () => {
    setMode("full");
    const app = makeApp(makeService());
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    for (let i = 0; i < 5; i++) {
      expect((await rpc(app, ping, { ip: "8.8.8.8" })).status).toBe(403);
    }
    expect(logLines()).toHaveLength(1);
    // Another address has its own budget.
    expect((await rpc(app, ping, { ip: "1.1.1.1" })).status).toBe(403);
    expect(logLines().map((l) => l.ip)).toEqual(["8.8.8.8", "1.1.1.1"]);
    // 59 s later the first address is still muted; at 60 s it is logged again.
    clock += 59_000;
    await rpc(app, ping, { ip: "8.8.8.8" });
    expect(logLines()).toHaveLength(2);
    clock += 1_000;
    await rpc(app, ping, { ip: "8.8.8.8" });
    expect(logLines()).toHaveLength(3);
    expect(logLines()[2]).toMatchObject({ ip: "8.8.8.8", refused: "network", ts: new Date(clock).toISOString() });
  });

  // Behind the local reverse proxy every client has the socket address
  // 127.0.0.1: the refusal budget is also keyed by the forwarded client, so
  // one flooding client cannot hide the others from the log.
  it("logs refusals of different forwarded clients behind the same proxy", async () => {
    setMode("full");
    const app = makeApp(makeService());
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    await rpc(app, ping, { headers: { "x-forwarded-for": "203.0.113.9" } });
    await rpc(app, ping, { headers: { "x-forwarded-for": "203.0.113.9" } });
    await rpc(app, ping, { headers: { "x-forwarded-for": "198.51.100.7" } });
    expect(logLines().map((l) => l.forwarded)).toEqual(["203.0.113.9", "198.51.100.7"]);
  });

  // The budget is per address AND reason: a network refusal of 127.0.0.1 (via a
  // public X-Forwarded-For) does not mute a token refusal of the same address,
  // and token refusals are thinned the same way.
  it("logs token refusals once a minute, separately from network refusals", async () => {
    setMode("read");
    const app = makeApp(makeService());
    const ping = { jsonrpc: "2.0", id: 1, method: "ping" };
    expect((await rpc(app, ping, { headers: { "x-forwarded-for": "203.0.113.9" } })).status).toBe(403);
    for (let i = 0; i < 3; i++) {
      expect((await rpc(app, ping, { auth: "Bearer crt_wrong" })).status).toBe(401);
    }
    expect(logLines().map((l) => l.refused)).toEqual(["network", "token"]);
    clock += 60_000;
    await rpc(app, ping, { auth: null });
    expect(logLines().map((l) => l.refused)).toEqual(["network", "token", "token"]);
  });

  // X-Forwarded-For is caller-controlled: the log keeps only its first 100
  // characters so one request cannot write an arbitrarily long line.
  it("cuts the logged X-Forwarded-For to 100 characters", async () => {
    setMode("full");
    const forwarded = Array.from({ length: 40 }, (_, i) => `203.0.113.${i}`).join(", ");
    expect(forwarded.length).toBeGreaterThan(100);
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "ping" }, { headers: { "x-forwarded-for": forwarded } });
    expect(res.status).toBe(403);
    expect(logLines()[0].forwarded).toBe(forwarded.slice(0, 100));
  });

  // Jarvis calls from another tailnet host: the Tailscale CGNAT range must be accepted.
  it("accepts a 100.64.x tailnet peer", async () => {
    setMode("read");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 7, method: "ping" }, { ip: "100.64.1.2" });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ jsonrpc: "2.0", id: 7, result: {} });
  });
});

describe("mode and token", () => {
  // The default mode is off: the endpoint must answer 503 (even with the right token)
  // so a freshly installed Companion exposes nothing.
  it("answers 503 when the router is off", async () => {
    expect(getRouterConfig().mode).toBe("off");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "ping" });
    expect(res.status).toBe(503);
    expect(((await res.json()) as Json).error).toMatch(/turned off/);
  });

  // Without a bearer token the caller gets 401 with WWW-Authenticate, which
  // MCP clients use to tell an auth problem from a server fault.
  it("answers 401 without a token, with WWW-Authenticate, and logs it", async () => {
    setMode("read");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "ping" }, { auth: null });
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe('Bearer realm="companion-router"');
    expect(logLines()[0]).toMatchObject({ ip: "127.0.0.1", refused: "token" });
  });

  // A wrong token, or the right token without the "Bearer" scheme, is refused:
  // the localhost bypass of the main API does not apply here.
  it("answers 401 with a wrong token or a non-bearer scheme", async () => {
    setMode("read");
    const app = makeApp(makeService());
    const wrong = await rpc(app, { jsonrpc: "2.0", id: 1, method: "ping" }, { auth: "Bearer crt_wrong" });
    expect(wrong.status).toBe(401);
    expect(wrong.headers.get("www-authenticate")).toContain("Bearer");
    const basic = await rpc(app, { jsonrpc: "2.0", id: 1, method: "ping" }, { auth: `Basic ${token()}` });
    expect(basic.status).toBe(401);
  });

  // The scheme is matched case-insensitively (RFC 6750 clients send "bearer" too).
  it("accepts a lowercase bearer scheme", async () => {
    setMode("read");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "ping" }, { auth: `bearer ${token()}` });
    expect(res.status).toBe(200);
  });
});

describe("HTTP methods and body", () => {
  beforeEach(() => setMode("read"));

  // The transport is stateless: there is no server-to-client SSE stream, so GET is 405.
  it("answers GET with 405 and Allow", async () => {
    const res = await send(makeApp(makeService()), { method: "GET" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST, DELETE");
  });

  // Clients end their MCP session with DELETE; there is nothing to end, so 204.
  it("answers DELETE with 204", async () => {
    const res = await send(makeApp(makeService()), { method: "DELETE" });
    expect(res.status).toBe(204);
  });

  // Any other method is 405 as well.
  it("answers PUT with 405", async () => {
    const res = await send(makeApp(makeService()), { method: "PUT", body: "{}" });
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST, DELETE");
  });

  // A declared Content-Length over 256 KB is refused before reading the body.
  it("answers 413 for a declared Content-Length over the limit", async () => {
    const res = await send(makeApp(makeService()), { body: "{}", headers: { "content-length": String(300 * 1024) } });
    expect(res.status).toBe(413);
    expect(((await res.json()) as { error: Json }).error).toEqual({ code: -32600, message: "Request too large" });
  });

  // A body that is really too large (without a lying Content-Length) is refused after reading it.
  it("answers 413 for a body over the limit", async () => {
    const big = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "x".repeat(260 * 1024) } });
    const app = makeApp(makeService());
    // A request without content-length: Request with a stream body.
    const stream = new ReadableStream({
      start(ctrl) {
        ctrl.enqueue(new TextEncoder().encode(big));
        ctrl.close();
      },
    });
    const req = new Request("http://localhost/mcp", {
      method: "POST",
      headers: { authorization: `Bearer ${token()}` },
      body: stream,
      // @ts-expect-error duplex is required by undici for stream bodies
      duplex: "half",
    });
    const res = await app.fetch(req, { requestIP: () => ({ address: "127.0.0.1" }) });
    expect(res.status).toBe(413);
  });

  // The limit counts bytes, not UTF-16 characters (since 8601cdb): a body of
  // multi-byte characters under 256 K characters but over 256 KB, sent without
  // Content-Length, is refused; the same text under 256 KB still passes.
  it("counts the body limit in bytes for multi-byte text without Content-Length", async () => {
    const app = makeApp(makeService());
    const streamed = (text: string) => {
      const body = new ReadableStream({
        start(ctrl) {
          ctrl.enqueue(new TextEncoder().encode(text));
          ctrl.close();
        },
      });
      const req = new Request("http://localhost/mcp", {
        method: "POST",
        headers: { authorization: `Bearer ${token()}` },
        body,
        // @ts-expect-error duplex is required by undici for stream bodies
        duplex: "half",
      });
      expect(req.headers.get("content-length")).toBeNull();
      return app.fetch(req, { requestIP: () => ({ address: "127.0.0.1" }) });
    };
    // "é" is 2 bytes in UTF-8: 140 K characters = 280 KB.
    const over = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "ping", params: { pad: "é".repeat(140 * 1024) } });
    expect(over.length).toBeLessThan(256 * 1024);
    expect(Buffer.byteLength(over)).toBeGreaterThan(256 * 1024);
    const refused = await streamed(over);
    expect(refused.status).toBe(413);
    expect(((await refused.json()) as { error: Json }).error).toEqual({ code: -32600, message: "Request too large" });
    // 100 K characters = 200 KB: under the limit.
    const under = JSON.stringify({ jsonrpc: "2.0", id: 2, method: "ping", params: { pad: "é".repeat(100 * 1024) } });
    const ok = await streamed(under);
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ jsonrpc: "2.0", id: 2, result: {} });
  });

  // Malformed JSON is a JSON-RPC parse error (-32700), with a null id.
  it("answers a parse error for malformed JSON", async () => {
    const res = await send(makeApp(makeService()), { body: "{not json" });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
  });

  // Messages that are not JSON-RPC 2.0 requests are Invalid Request (-32600),
  // keeping the id when there is one so the client can match the answer.
  it("answers Invalid Request for non JSON-RPC messages", async () => {
    const app = makeApp(makeService());
    const noVersion = await rpc(app, { id: 3, method: "ping" });
    expect(await noVersion.json()).toEqual({ jsonrpc: "2.0", id: 3, error: { code: -32600, message: "Invalid Request" } });
    const noMethod = await rpc(app, { jsonrpc: "2.0", id: 4 });
    expect(((await noMethod.json()) as { error: Json }).error.code).toBe(-32600);
    const scalar = await rpc(app, 42);
    expect(await scalar.json()).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid Request" } });
    const nul = await rpc(app, null);
    expect(((await nul.json()) as Json).id).toBeNull();
  });

  // An unknown method is Method not found (-32601).
  it("answers Method not found for unknown methods", async () => {
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 9, method: "resources/list" });
    expect(await res.json()).toEqual({ jsonrpc: "2.0", id: 9, error: { code: -32601, message: "Method not found: resources/list" } });
  });
});

describe("JSON-RPC methods", () => {
  beforeEach(() => setMode("read"));

  // The server echoes a protocol version it supports, so clients on older
  // revisions keep working.
  it("initialize echoes a supported protocol version", async () => {
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } });
    const body = (await res.json()) as { result: Json };
    expect(body.result.protocolVersion).toBe("2025-03-26");
    expect(body.result.capabilities).toEqual({ tools: { listChanged: false } });
    expect(body.result.serverInfo).toEqual({ name: "companion-router", version: "1.0.0" });
    expect(typeof body.result.instructions).toBe("string");
  });

  // An unknown (or missing) version falls back to the latest supported one, as the spec asks.
  it("initialize falls back to the latest version for unknown or missing versions", async () => {
    const app = makeApp(makeService());
    const unknown = (await (await rpc(app, { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "1999-01-01" } })).json()) as { result: Json };
    expect(unknown.result.protocolVersion).toBe("2025-11-25");
    const missing = (await (await rpc(app, { jsonrpc: "2.0", id: 2, method: "initialize" })).json()) as { result: Json };
    expect(missing.result.protocolVersion).toBe("2025-11-25");
  });

  // Notifications (no id) get no JSON-RPC answer: HTTP 202 with an empty body.
  it("answers notifications with 202", async () => {
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", method: "notifications/initialized" });
    expect(res.status).toBe(202);
    expect(await res.text()).toBe("");
  });

  it("answers ping with an empty result", async () => {
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: "p", method: "ping" });
    expect(await res.json()).toEqual({ jsonrpc: "2.0", id: "p", result: {} });
  });

  // In read mode the caller must not even see the tools that change something.
  it("tools/list in read mode hides the write tools", async () => {
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "tools/list" });
    const tools = ((await res.json()) as { result: { tools: Array<Json> } }).result.tools;
    expect(tools.map((t) => t.name)).toEqual(["list_domains", "list_sessions", "get_session", "get_messages", "get_reply"]);
    // Only the public fields: the internal write/create flags and run() stay private.
    expect(Object.keys(tools[0]).sort()).toEqual(["description", "inputSchema", "name"]);
  });

  // Full mode lists all nine tools.
  it("tools/list in full mode shows all 9 tools", async () => {
    setMode("full");
    const res = await rpc(makeApp(makeService()), { jsonrpc: "2.0", id: 1, method: "tools/list" });
    const tools = ((await res.json()) as { result: { tools: Array<Json> } }).result.tools;
    expect(tools).toHaveLength(9);
    expect(tools.map((t) => t.name)).toEqual(ROUTER_TOOLS.map((t) => t.name));
  });
});

describe("tools/call", () => {
  // Each tool maps its snake_case MCP arguments to the service call, dropping
  // values of the wrong type. The result comes back as JSON text, never isError.
  it("maps the arguments of every tool to the service and returns JSON text", async () => {
    setMode("full");
    const service = makeService();
    const app = makeApp(service);

    const ld = await callTool(app, "list_domains");
    expect(ld.result.isError).toBeUndefined();
    expect(ld.result.content[0].type).toBe("text");
    expect(textOf(ld)).toEqual({ ok: true, domains: [] });

    await callTool(app, "list_sessions", { domain: "d", query: "q", backend: "codex", status: "busy", include_agent_runs: true, limit: 5 });
    expect(service.listSessions).toHaveBeenCalledWith({ domain: "d", query: "q", backend: "codex", status: "busy", include_agent_runs: true, limit: 5 });
    await callTool(app, "list_sessions", { limit: "5", include_agent_runs: "yes", domain: 3 });
    expect(service.listSessions).toHaveBeenLastCalledWith({ domain: undefined, query: undefined, backend: undefined, status: undefined, include_agent_runs: false, limit: undefined });

    await callTool(app, "get_session", { session_id: "abc" });
    expect(service.getSession).toHaveBeenCalledWith("abc");
    await callTool(app, "get_session", {});
    expect(service.getSession).toHaveBeenLastCalledWith("");

    await callTool(app, "get_messages", { session_id: "abc", last_n: 3 });
    expect(service.getMessages).toHaveBeenCalledWith("abc", 3);
    await callTool(app, "get_messages", {});
    expect(service.getMessages).toHaveBeenLastCalledWith("", undefined);

    await callTool(app, "get_reply", { ticket: "t", session_id: "s", wait_s: 4 });
    expect(service.getReply).toHaveBeenCalledWith({ ticket: "t", sessionId: "s", waitS: 4 });

    await callTool(app, "send_message", { session_id: "s", text: "hi", wait_s: 0, if_busy: "queue", spoken: true });
    expect(service.sendMessage).toHaveBeenCalledWith({ sessionId: "s", text: "hi", waitS: 0, ifBusy: "queue", spoken: true });
    await callTool(app, "send_message", { if_busy: "drop", spoken: "yes" });
    expect(service.sendMessage).toHaveBeenLastCalledWith({ sessionId: "", text: "", waitS: undefined, ifBusy: undefined, spoken: false });
    await callTool(app, "send_message", { session_id: "s", text: "x", if_busy: "fail" });
    expect(service.sendMessage).toHaveBeenLastCalledWith(expect.objectContaining({ ifBusy: "fail" }));

    await callTool(app, "create_session", {
      domain: "d", backend: "codex", cwd: "/c", folder: "f", name: "n", prompt: "p", model: "m", effort: "high", wait_s: 10, spoken: true,
    });
    expect(service.createSession).toHaveBeenCalledWith({
      domain: "d", backend: "codex", cwd: "/c", folder: "f", name: "n", prompt: "p", model: "m", effort: "high", waitS: 10, spoken: true,
    });
    await callTool(app, "create_session", {});
    expect(service.createSession).toHaveBeenLastCalledWith(expect.objectContaining({ domain: "", spoken: false }));

    await callTool(app, "interrupt_session", { session_id: "s" });
    expect(service.interrupt).toHaveBeenCalledWith("s");
    await callTool(app, "interrupt_session", {});
    expect(service.interrupt).toHaveBeenLastCalledWith("");

    await callTool(app, "route_command", { text: "t", message: "m", domain_hint: "h", wait_s: 1, if_busy: "queue", spoken: true });
    expect(service.routeCommand).toHaveBeenCalledWith({ text: "t", message: "m", domainHint: "h", waitS: 1, ifBusy: "queue", spoken: true });
    await callTool(app, "route_command", {});
    expect(service.routeCommand).toHaveBeenLastCalledWith(expect.objectContaining({ text: "", spoken: false }));
  });

  // Missing or non-object arguments are treated as {} (and a missing name as an unknown tool).
  it("treats missing or non-object arguments as empty", async () => {
    setMode("read");
    const service = makeService();
    const app = makeApp(service);
    const res = await rpc(app, { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "get_session", arguments: "nope" } });
    expect(res.status).toBe(200);
    expect(service.getSession).toHaveBeenCalledWith("");
    const noName = await rpc(app, { jsonrpc: "2.0", id: 2, method: "tools/call" });
    const body = (await noName.json()) as { result: { content: Array<{ text: string }> } };
    expect(textOf(body)).toMatchObject({ ok: false, error: "invalid_argument", message: "Unknown tool " });
  });

  // A service answer with ok:false is passed through as a normal result
  // (not isError: Hermes would count it toward its circuit breaker) and logged with its code.
  it("passes ok:false service answers through as normal results", async () => {
    setMode("full");
    const service = makeService();
    service.sendMessage.mockResolvedValueOnce({ ok: false, error: "busy", message: "The session is busy" } as never);
    const body = await callTool(makeApp(service), "send_message", { session_id: "s", text: "x" });
    expect(body.result.isError).toBeUndefined();
    expect(textOf(body)).toEqual({ ok: false, error: "busy", message: "The session is busy" });
    expect(logLines().at(-1)).toMatchObject({ tool: "send_message", ok: false, code: "busy" });
  });

  // Write tools in read mode are refused with a forbidden result and the service is never called.
  it("refuses write tools in read mode with a forbidden result", async () => {
    setMode("read");
    const service = makeService();
    const body = await callTool(makeApp(service), "send_message", { session_id: "s", text: "x" });
    expect(body.result.isError).toBeUndefined();
    expect(textOf(body)).toMatchObject({ ok: false, error: "forbidden" });
    expect(service.sendMessage).not.toHaveBeenCalled();
    expect(logLines().at(-1)).toMatchObject({ tool: "send_message", ok: false, code: "forbidden" });
  });

  // An unknown tool is an invalid_argument result (logged as unknown_tool), not a JSON-RPC error.
  it("answers an unknown tool with an invalid_argument result", async () => {
    setMode("full");
    const body = await callTool(makeApp(makeService()), "delete_session", { session_id: "s" });
    expect(textOf(body)).toEqual({ ok: false, error: "invalid_argument", message: "Unknown tool delete_session" });
    expect(logLines().at(-1)).toMatchObject({ tool: "delete_session", ok: false, code: "unknown_tool" });
  });

  // A service that throws (sync or async) becomes an "internal" result with
  // the error message, so one bug does not take the MCP server down for the client.
  it("turns a throwing service into an internal result", async () => {
    setMode("full");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const service = makeService();
    service.listDomains.mockImplementationOnce(() => {
      throw new Error("boom");
    });
    service.routeCommand.mockRejectedValueOnce("plain string" as never);
    const app = makeApp(service);
    const a = await callTool(app, "list_domains");
    expect(a.result.isError).toBeUndefined();
    expect(textOf(a)).toEqual({ ok: false, error: "internal", message: "boom" });
    const b = await callTool(app, "route_command", { text: "x" });
    expect(textOf(b)).toEqual({ ok: false, error: "internal", message: "plain string" });
    expect(errSpy).toHaveBeenCalled();
    expect(logLines().at(-1)).toMatchObject({ tool: "route_command", ok: false, code: "internal" });
  });

  // A service answering undefined must not crash the handler (result?.ok guards it).
  it("handles a service returning undefined", async () => {
    setMode("read");
    const service = makeService();
    service.listDomains.mockReturnValueOnce(undefined as never);
    const res = await rpc(makeApp(service), { jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "list_domains" } });
    expect(res.status).toBe(200);
    expect(logLines().at(-1)).toMatchObject({ tool: "list_domains", ok: true });
  });
});

describe("rate limits", () => {
  // At most 120 tool calls per minute: the 121st is rate_limited with a
  // retry_after_s, and the window slides with the injected clock.
  it("limits tool calls to 120 per minute", async () => {
    setMode("read");
    const service = makeService();
    const app = makeApp(service);
    for (let i = 0; i < 120; i++) {
      const body = await callTool(app, "list_domains", {}, i);
      expect(textOf(body).ok).toBe(true);
    }
    clock += 15_000;
    const limited = textOf(await callTool(app, "list_domains", {}, 121));
    expect(limited).toMatchObject({ ok: false, error: "rate_limited", retry_after_s: 45 });
    expect(service.listDomains).toHaveBeenCalledTimes(120);
    expect(logLines().at(-1)).toMatchObject({ ok: false, code: "rate_limited" });
    // A minute after the first calls the window is free again.
    clock += 45_000;
    expect(textOf(await callTool(app, "list_domains", {}, 122)).ok).toBe(true);
  });

  // Session creation has its own limit of 10 per hour, so a looping caller
  // cannot fill the host with sessions.
  it("limits create_session to 10 per hour", async () => {
    setMode("full");
    const service = makeService();
    const app = makeApp(service);
    for (let i = 0; i < 10; i++) {
      expect(textOf(await callTool(app, "create_session", { domain: "d" }, i)).ok).toBe(true);
      clock += 61_000; // spread over minutes, so only the hourly limit applies
    }
    const limited = textOf(await callTool(app, "create_session", { domain: "d" }, 11));
    expect(limited).toMatchObject({ ok: false, error: "rate_limited" });
    expect(limited.retry_after_s).toBeGreaterThan(0);
    expect(limited.retry_after_s).toBeLessThanOrEqual(3600);
    expect(service.createSession).toHaveBeenCalledTimes(10);
    // Other write tools are not affected by the creation limit.
    expect(textOf(await callTool(app, "send_message", { session_id: "s", text: "x" }, 12)).ok).toBe(true);
  });

  // Limits are checked narrowest first (create -> write -> all, since 8601cdb):
  // a create_session refused by the hourly limit must not use up the write or
  // global slots, or a caller looping on create would lock itself out of
  // send_message and of reads too.
  it("a create refused by the hourly limit consumes no write or global slot", async () => {
    setMode("full");
    const service = makeService();
    const app = makeApp(service);
    let id = 0;
    // 10 creates at the same instant: 10 create, 10 write and 10 global slots used.
    for (let i = 0; i < 10; i++) expect(textOf(await callTool(app, "create_session", { domain: "d" }, id++)).ok).toBe(true);
    // 150 refused creates in the same minute: more than both the write (30) and
    // global (120) budgets, so the old order would have exhausted both.
    for (let i = 0; i < 150; i++) {
      expect(textOf(await callTool(app, "create_session", { domain: "d" }, id++))).toMatchObject({ error: "rate_limited" });
    }
    expect(service.createSession).toHaveBeenCalledTimes(10);
    // Exactly 20 more writes fit (30 - 10 creates).
    for (let i = 0; i < 20; i++) expect(textOf(await callTool(app, "send_message", { session_id: "s", text: "x" }, id++)).ok).toBe(true);
    expect(textOf(await callTool(app, "send_message", { session_id: "s", text: "x" }, id++))).toMatchObject({ error: "rate_limited" });
    // The global budget used so far is 10 creates + 20 sends (the write refused
    // above did not count either): 90 reads fit, the 91st is refused.
    for (let i = 0; i < 90; i++) expect(textOf(await callTool(app, "list_domains", {}, id++)).ok).toBe(true);
    expect(textOf(await callTool(app, "list_domains", {}, id++))).toMatchObject({ error: "rate_limited" });
    expect(service.listDomains).toHaveBeenCalledTimes(90);
  });

  // Write tools share a limit of 30 per 10 minutes.
  it("limits write tools to 30 per 10 minutes", async () => {
    setMode("full");
    const service = makeService();
    const app = makeApp(service);
    for (let i = 0; i < 30; i++) {
      expect(textOf(await callTool(app, "interrupt_session", { session_id: "s" }, i)).ok).toBe(true);
    }
    expect(textOf(await callTool(app, "send_message", { session_id: "s", text: "x" }, 31))).toMatchObject({ error: "rate_limited", retry_after_s: 600 });
    // Reads still pass.
    expect(textOf(await callTool(app, "list_domains", {}, 32)).ok).toBe(true);
  });
});

describe("batches", () => {
  beforeEach(() => setMode("read"));

  // A batch is answered with an array of the answers, in order, without
  // entries for the notifications it contains.
  it("answers a mixed batch and skips notifications", async () => {
    const res = await rpc(makeApp(makeService()), [
      { jsonrpc: "2.0", id: 1, method: "ping" },
      { jsonrpc: "2.0", method: "notifications/initialized" },
      { jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "list_domains" } },
      { id: 3 },
    ]);
    expect(res.status).toBe(200);
    const answers = (await res.json()) as Json[];
    expect(answers.map((a) => a.id)).toEqual([1, 2, 3]);
    expect(answers[0]).toEqual({ jsonrpc: "2.0", id: 1, result: {} });
    expect((answers[2] as { error: Json }).error.code).toBe(-32600);
  });

  // A batch of only notifications gets 202 and no body.
  it("answers a batch of only notifications with 202", async () => {
    const res = await rpc(makeApp(makeService()), [{ jsonrpc: "2.0", method: "notifications/initialized" }]);
    expect(res.status).toBe(202);
  });

  // An empty batch, or more than 20 messages, is an Invalid batch error.
  it("refuses empty and oversized batches", async () => {
    const app = makeApp(makeService());
    const empty = await rpc(app, []);
    expect(empty.status).toBe(400);
    expect(await empty.json()).toEqual({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Invalid batch" } });
    const big = await rpc(app, Array.from({ length: 21 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "ping" })));
    expect(big.status).toBe(400);
    // Exactly 20 is still allowed.
    const twenty = await rpc(app, Array.from({ length: 20 }, (_, i) => ({ jsonrpc: "2.0", id: i, method: "ping" })));
    expect(((await twenty.json()) as Json[]).length).toBe(20);
  });
});

describe("call log", () => {
  // Every tool call is one JSONL line with ip, tool, args, ok and duration;
  // long string arguments (message texts) are cut to 200 characters so the
  // log does not become a copy of the conversations.
  it("writes JSONL entries with long arguments truncated", async () => {
    setMode("full");
    const service = makeService();
    service.sendMessage.mockImplementationOnce(async () => {
      clock += 250;
      return { ok: true, ticket: "t1" };
    });
    const longText = "a".repeat(500);
    await callTool(makeApp(service), "send_message", { session_id: "s1", text: longText, wait_s: 5 });
    const [line] = logLines();
    expect(line).toMatchObject({ ip: "127.0.0.1", tool: "send_message", ok: true, ms: 250 });
    expect(line.code).toBeUndefined();
    const args = line.args as Json;
    expect(args.session_id).toBe("s1");
    expect(args.wait_s).toBe(5);
    expect(args.text).toBe(`${"a".repeat(200)}… (500 chars)`);
    // The service still got the full text.
    expect(service.sendMessage).toHaveBeenCalledWith(expect.objectContaining({ text: longText }));
    // The log holds only owner-readable data.
    expect(statSync(logFile).mode & 0o777).toBe(0o600);
  });

  // Nested values (objects, arrays) are cut too (since 8601cdb): they are
  // serialized and, past 200 characters, logged as the cut JSON text; short
  // nested values and non-strings are kept as they are. Only the first 20 keys
  // are logged, so a caller cannot blow up a log line with many arguments.
  it("cuts long nested arguments and keeps at most 20 keys", async () => {
    setMode("read");
    const nested = { items: Array.from({ length: 50 }, (_, i) => `item-${i}`) };
    const nestedJson = JSON.stringify(nested);
    expect(nestedJson.length).toBeGreaterThan(200);
    const args: Json = { session_id: "s1", nested, small: { a: 1 }, list: [1, 2], flag: true, n: 3, nil: null };
    for (let i = 0; i < 20; i++) args[`extra_${i}`] = i;
    expect(Object.keys(args)).toHaveLength(27);
    await callTool(makeApp(makeService()), "get_session", args);
    const logged = logLines()[0].args as Json;
    expect(Object.keys(logged)).toEqual(Object.keys(args).slice(0, 20));
    expect(logged.nested).toBe(`${nestedJson.slice(0, 200)}… (${nestedJson.length} chars)`);
    expect(logged.small).toEqual({ a: 1 });
    expect(logged.list).toEqual([1, 2]);
    expect(logged).toMatchObject({ session_id: "s1", flag: true, n: 3, nil: null });
    expect(logged.extra_13).toBeUndefined();
  });

  // Past 5 MB the log is moved to .1 and a new one starts, so it cannot grow forever.
  it("rotates the log to .1 past 5 MB", async () => {
    setMode("read");
    const app = makeApp(makeService());
    await callTool(app, "list_domains");
    const big = "x".repeat(5 * 1024 * 1024 + 10) + "\n";
    writeFileSync(logFile, big);
    await callTool(app, "list_domains");
    expect(statSync(`${logFile}.1`).size).toBe(big.length);
    const lines = logLines();
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatchObject({ tool: "list_domains" });
  });

  // A log that cannot be written (here its folder path is a file) only warns:
  // the tool call itself still succeeds.
  it("keeps answering when the log cannot be written", async () => {
    setMode("read");
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const blocker = join(dir, "blocker");
    writeFileSync(blocker, "");
    logFile = join(blocker, "router-mcp.jsonl");
    const body = await callTool(makeApp(makeService()), "list_domains");
    expect(textOf(body).ok).toBe(true);
    expect(warn).toHaveBeenCalledWith("[router-mcp] Cannot write the call log:", expect.anything());
  });
});
