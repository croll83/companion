/**
 * Settings of the router MCP for the web UI (behind the main auth):
 * its mode, its token and the address to give the caller.
 */
import type { Hono } from "hono";
import { tailscaleHost } from "../mcp/companion-mcp.js";
import { ROUTER_MODES, getRouterConfig, regenerateRouterToken, updateRouterConfig, type RouterMode } from "../router-mcp/router-config.js";

export function registerRouterMcpRoutes(api: Hono, deps: { port: number; host?: () => Promise<string> }): void {
  const host = deps.host ?? tailscaleHost;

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
