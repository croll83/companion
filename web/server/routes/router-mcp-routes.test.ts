import { afterEach, beforeEach, describe, expect, it, vi, type Mock } from "vitest";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { Hono } from "hono";
import { registerRouterMcpRoutes } from "./router-mcp-routes.js";
import { _resetRouterConfigForTest, getRouterConfig, verifyRouterToken } from "../router-mcp/router-config.js";

/**
 * The settings API of the router MCP over the real router-config module
 * pointed at a temp file, so bodies and status codes are what the Settings
 * page sees. host() is injected so `tailscale ip` is never executed.
 */

let dir: string;
let file: string;
let app: Hono;
let host: Mock<() => Promise<string>>;

const json = (method: string, body?: unknown) => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
});

/**
 * Since 8601cdb these routes answer only loopback/tailnet peers, read from
 * Bun's `server.requestIP` (Hono's `c.env`). Without an env there is no peer
 * address and every request is refused, so the functional tests below go
 * through `req`, which presents a loopback socket like the Settings page
 * served on this machine.
 */
const peer = (address: string) => ({ requestIP: () => ({ address }) });
const req = (path: string, init?: RequestInit, address = "127.0.0.1") => app.request(path, init, peer(address));

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "router-mcp-routes-test-"));
  file = join(dir, "router-mcp.json");
  _resetRouterConfigForTest(file);
  host = vi.fn(async () => "100.64.0.7");
  app = new Hono();
  const api = new Hono();
  registerRouterMcpRoutes(api, { port: 4567, host });
  app.route("/api", api);
});

afterEach(() => {
  _resetRouterConfigForTest(join(dir, "unused.json"));
  rmSync(dir, { recursive: true, force: true });
});

describe("GET /api/router-mcp", () => {
  it("returns mode, caller, token and the /mcp url built from host() and port", async () => {
    // The url is what the user pastes into the caller's MCP config, so it
    // must use the tailnet address and the server port.
    const res = await req("/api/router-mcp");
    expect(res.status).toBe(200);
    const body = await res.json();
    const config = getRouterConfig();
    expect(body).toEqual({ mode: "off", caller: "Assistant", token: config.token, url: "http://100.64.0.7:4567/mcp" });
    expect(host).toHaveBeenCalledTimes(1);
    // createdAt is internal and not exposed.
    expect(body).not.toHaveProperty("createdAt");
  });

  it("asks host() on every request (address may change)", async () => {
    host.mockResolvedValueOnce("localhost");
    expect((await (await req("/api/router-mcp")).json()).url).toBe("http://localhost:4567/mcp");
    expect((await (await req("/api/router-mcp")).json()).url).toBe("http://100.64.0.7:4567/mcp");
  });
});

describe("PUT /api/router-mcp", () => {
  it("updates mode and caller, persists them and returns the new view", async () => {
    const res = await req("/api/router-mcp", json("PUT", { mode: "full", caller: "  Jarvis " }));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe("full");
    expect(body.caller).toBe("Jarvis");
    expect(body.url).toBe("http://100.64.0.7:4567/mcp");
    const saved = JSON.parse(readFileSync(file, "utf-8"));
    expect(saved.mode).toBe("full");
    expect(saved.caller).toBe("Jarvis");
  });

  it("updates only the field that is sent", async () => {
    await req("/api/router-mcp", json("PUT", { mode: "read", caller: "Jarvis" }));
    expect((await (await req("/api/router-mcp", json("PUT", { mode: "full" }))).json()).caller).toBe("Jarvis");
    expect((await (await req("/api/router-mcp", json("PUT", { caller: "Bob" }))).json()).mode).toBe("full");
  });

  it("does not change the token", async () => {
    // Switching mode must not force the caller to be reconfigured.
    const before = getRouterConfig().token;
    const body = await (await req("/api/router-mcp", json("PUT", { mode: "read" }))).json();
    expect(body.token).toBe(before);
  });

  it.each([["admin"], [""], [null], [1], [["full"]]])("rejects mode %j with 400 and changes nothing", async (mode) => {
    // Only the three known modes may be stored; anything else would be
    // repaired to "off" on the next restart, silently disabling the router.
    await req("/api/router-mcp", json("PUT", { mode: "read" }));
    const res = await req("/api/router-mcp", json("PUT", { mode, caller: "Other" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("mode must be off, read or full");
    expect(getRouterConfig().mode).toBe("read");
    expect(getRouterConfig().caller).toBe("Assistant");
  });

  it.each([[""], ["   "], [null], [42], [{ name: "x" }]])("rejects caller %j with 400 and changes nothing", async (caller) => {
    // The caller name prefixes forwarded messages: blank or non-string is refused.
    const res = await req("/api/router-mcp", json("PUT", { caller, mode: "full" }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toBe("caller must be a non-empty name");
    expect(getRouterConfig().mode).toBe("off");
    expect(getRouterConfig().caller).toBe("Assistant");
  });

  it("treats invalid JSON as an empty patch (200, nothing changed)", async () => {
    const before = getRouterConfig();
    const res = await req("/api/router-mcp", json("PUT", "{not json"));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.mode).toBe(before.mode);
    expect(body.caller).toBe(before.caller);
    expect(body.token).toBe(before.token);
  });

  it("an empty object is accepted and changes nothing", async () => {
    const res = await req("/api/router-mcp", json("PUT", {}));
    expect(res.status).toBe(200);
    expect((await res.json()).mode).toBe("off");
  });
});

describe("POST /api/router-mcp/regenerate", () => {
  it("returns a new token, invalidates the old one and keeps mode and caller", async () => {
    // Regenerating is the revoke button: the old token must stop working
    // immediately for the MCP endpoint (which checks verifyRouterToken).
    await req("/api/router-mcp", json("PUT", { mode: "full", caller: "Jarvis" }));
    const old = (await (await req("/api/router-mcp")).json()).token as string;
    const res = await req("/api/router-mcp/regenerate", { method: "POST" });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.token).toMatch(/^crt_/);
    expect(body.token).not.toBe(old);
    expect(body.mode).toBe("full");
    expect(body.caller).toBe("Jarvis");
    expect(body.url).toBe("http://100.64.0.7:4567/mcp");
    expect(verifyRouterToken(old)).toBe(false);
    expect(verifyRouterToken(body.token)).toBe(true);
    expect(JSON.parse(readFileSync(file, "utf-8")).token).toBe(body.token);
    // GET now shows the new token.
    expect((await (await req("/api/router-mcp")).json()).token).toBe(body.token);
  });
});

describe("network trust (loopback/tailnet only)", () => {
  /**
   * The routes show and change the router token. The main auth lets through
   * anything relayed by a local reverse proxy (it arrives from 127.0.0.1),
   * so the socket peer AND every forwarded address must be loopback or
   * tailnet, otherwise 403 before any handler runs.
   */
  const refused = "Router settings are available only on the tailnet";

  it.each([
    ["GET", "/api/router-mcp", undefined],
    ["PUT", "/api/router-mcp", json("PUT", { mode: "full" })],
    ["POST", "/api/router-mcp/regenerate", { method: "POST" }],
  ] as const)("refuses %s %s from a public peer with 403 and changes nothing", async (_method, path, init) => {
    const before = getRouterConfig();
    const res = await req(path, init as RequestInit | undefined, "203.0.113.9");
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body).toEqual({ error: refused });
    // The token must never leak to an untrusted client.
    expect(body).not.toHaveProperty("token");
    expect(host).not.toHaveBeenCalled();
    expect(getRouterConfig().mode).toBe(before.mode);
    expect(getRouterConfig().token).toBe(before.token);
  });

  it("refuses a request with no peer address (no Bun server env)", async () => {
    // Fail closed: if the socket address cannot be read, the request is not trusted.
    const res = await app.request("/api/router-mcp");
    expect(res.status).toBe(403);
  });

  it("refuses loopback when X-Forwarded-For names a public client (reverse proxy / tunnel)", async () => {
    // cloudflared or nginx on this host connect from 127.0.0.1; the forwarded
    // header is the only sign the real client is on the internet.
    const res = await req("/api/router-mcp", { headers: { "X-Forwarded-For": "198.51.100.4" } });
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe(refused);

    // A trusted address spoofed first in the chain does not help: every entry must be trusted.
    const chained = await req("/api/router-mcp/regenerate", {
      method: "POST",
      headers: { "X-Forwarded-For": "100.64.0.2, 198.51.100.4" },
    });
    expect(chained.status).toBe(403);
  });

  it("allows loopback with a tailnet X-Forwarded-For", async () => {
    // A proxy on this machine relaying a tailnet client is still private.
    const res = await req("/api/router-mcp", { headers: { "X-Forwarded-For": "100.101.102.103" } });
    expect(res.status).toBe(200);
    expect((await res.json()).token).toBe(getRouterConfig().token);
  });

  it.each([["100.64.0.2"], ["fd7a:115c:a1e0::5"], ["::1"], ["::ffff:127.0.0.1"]])(
    "allows a direct peer at %s",
    async (address) => {
      // Tailnet IPv4/IPv6 and loopback (incl. IPv4-mapped) are the trusted ranges.
      const res = await req("/api/router-mcp", json("PUT", { mode: "read" }), address);
      expect(res.status).toBe(200);
      expect(getRouterConfig().mode).toBe("read");
    },
  );

  it("refuses a public peer even with a tailnet X-Forwarded-For", async () => {
    // The header is client-controlled; it can only narrow trust, never grant it.
    const res = await req("/api/router-mcp", { headers: { "X-Forwarded-For": "100.64.0.2" } }, "203.0.113.9");
    expect(res.status).toBe(403);
  });
});
