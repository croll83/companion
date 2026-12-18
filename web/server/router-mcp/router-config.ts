/**
 * Settings of the router MCP (router-mcp.ts): whether it is on, what it may
 * do, and its own bearer token. Kept in COMPANION_HOME/router-mcp.json with
 * mode 0600, never in the repo.
 *
 * The token is separate from the main Companion token on purpose: the
 * caller (an assistant on another tailnet host) gets only the router's
 * tools, never the whole API, and regenerating it does not log anyone out.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { COMPANION_HOME } from "../paths.js";

/** off: endpoint refuses everything. read: listing and reading only. full: also send, create, interrupt. */
export type RouterMode = "off" | "read" | "full";

export const ROUTER_MODES: readonly RouterMode[] = ["off", "read", "full"];

export interface RouterConfig {
  mode: RouterMode;
  token: string;
  /** Who the router speaks for, written in front of every forwarded message. */
  caller: string;
  createdAt: number;
}

const TOKEN_PREFIX = "crt_";
const DEFAULT_CALLER = "Assistant";

let configPath = join(COMPANION_HOME, "router-mcp.json");
let cached: RouterConfig | null = null;

function newToken(): string {
  return TOKEN_PREFIX + randomBytes(32).toString("base64url");
}

function isMode(value: unknown): value is RouterMode {
  return typeof value === "string" && (ROUTER_MODES as readonly string[]).includes(value);
}

function save(config: RouterConfig): void {
  mkdirSync(dirname(configPath), { recursive: true });
  writeFileSync(configPath, JSON.stringify(config, null, 2) + "\n", { mode: 0o600 });
  // writeFileSync's mode only applies when it creates the file.
  chmodSync(configPath, 0o600);
  cached = config;
}

/** The settings, created (off, fresh token) the first time they are read. */
export function getRouterConfig(): RouterConfig {
  if (cached) return cached;
  let raw: Partial<RouterConfig> = {};
  if (existsSync(configPath)) {
    try {
      const parsed: unknown = JSON.parse(readFileSync(configPath, "utf-8"));
      // `null`, an array or a number parse fine but are not settings.
      raw = parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Partial<RouterConfig>) : {};
    } catch {
      raw = {};
    }
  }
  const config: RouterConfig = {
    mode: isMode(raw.mode) ? raw.mode : "off",
    token: typeof raw.token === "string" && raw.token.startsWith(TOKEN_PREFIX) && raw.token.length >= 40 ? raw.token : newToken(),
    caller: typeof raw.caller === "string" && raw.caller.trim() ? raw.caller.trim().slice(0, 40) : DEFAULT_CALLER,
    createdAt: typeof raw.createdAt === "number" ? raw.createdAt : Date.now(),
  };
  const changed = JSON.stringify(config) !== JSON.stringify(raw);
  if (changed) save(config);
  else cached = config;
  return config;
}

export function updateRouterConfig(patch: { mode?: RouterMode; caller?: string }): RouterConfig {
  const config = { ...getRouterConfig() };
  if (patch.mode !== undefined) config.mode = patch.mode;
  if (patch.caller !== undefined && patch.caller.trim()) config.caller = patch.caller.trim().slice(0, 40);
  save(config);
  return config;
}

/** A new token: the old one stops working at once. */
export function regenerateRouterToken(): RouterConfig {
  const config = { ...getRouterConfig(), token: newToken(), createdAt: Date.now() };
  save(config);
  return config;
}

/** Constant-time check of a presented bearer token. */
export function verifyRouterToken(presented: string | undefined | null): boolean {
  if (!presented) return false;
  const expected = Buffer.from(getRouterConfig().token);
  const given = Buffer.from(presented);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export function _resetRouterConfigForTest(path?: string): void {
  configPath = path ?? join(COMPANION_HOME, "router-mcp.json");
  cached = null;
}
