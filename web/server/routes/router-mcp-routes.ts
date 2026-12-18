/**
 * Settings of the router MCP for the web UI (behind the main auth):
 * its mode, its token and the address to give the caller.
 */
import type { Context, Hono, Next } from "hono";
import { isTrustedRequest, socketAddress } from "../network-trust.js";
import { tailscaleHost } from "../mcp/companion-mcp.js";
import { ROUTER_MODES, getRouterConfig, regenerateRouterToken, updateRouterConfig, type RouterMode } from "../router-mcp/router-config.js";

export function registerRouterMcpRoutes(api: Hono, deps: { port: number; host?: () => Promise<string> }): void {
  const host = deps.host ?? tailscaleHost;

  // These routes show and change the router token. The main auth lets any
  // request relayed by a local reverse proxy through (it comes from
  // 127.0.0.1); so, like the router itself, answer only when every address
  // involved is loopback or tailnet.
  api.use("/router-mcp/*", trustedOnly);
  api.use("/router-mcp", trustedOnly);

  async function view() {
    const config = getRouterConfig();
    return {
      mode: config.mode,
      caller: config.caller,
      token: config.token,
      url: `http://${await host()}:${deps.port}/mcp`,
    };
  }

  api.get("/router-mcp", async (c) => c.json(await view()));

  api.put("/router-mcp", async (c) => {
    const body = (await c.req.json().catch(() => ({}))) as { mode?: unknown; caller?: unknown };
    if (body.mode !== undefined && !(ROUTER_MODES as readonly unknown[]).includes(body.mode)) {
      return c.json({ error: "mode must be off, read or full" }, 400);
    }
    if (body.caller !== undefined && (typeof body.caller !== "string" || !body.caller.trim())) {
      return c.json({ error: "caller must be a non-empty name" }, 400);
    }
    updateRouterConfig({
      ...(body.mode !== undefined ? { mode: body.mode as RouterMode } : {}),
      ...(typeof body.caller === "string" ? { caller: body.caller } : {}),
    });
    return c.json(await view());
  });

  api.post("/router-mcp/regenerate", async (c) => {
    regenerateRouterToken();
    return c.json(await view());
  });
}

async function trustedOnly(c: Context, next: Next) {
  if (!isTrustedRequest(socketAddress(c.env, c.req.raw), c.req.raw.headers)) {
    return c.json({ error: "Router settings are available only on the tailnet" }, 403);
  }
  await next();
}
