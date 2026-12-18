/**
 * The router MCP over streamable HTTP, at `/mcp` on Companion's own port.
 *
 * It lets an assistant on another tailnet host find sessions,
 * send them messages, read their answers and create new ones. It is NOT
 * under /api and does not use the main auth middleware:
 * - it has its own bearer token (router-config.ts), so the caller never
 *   holds the main token;
 * - it ignores the main API's localhost bypass: a request relayed by the
 *   local reverse proxy comes from 127.0.0.1, and must still show the token;
 * - it answers only loopback and tailnet peers (the forwarding headers the
 *   proxy adds are checked too), so the public domain cannot reach it.
 *
 * The transport is the stateless subset of MCP streamable HTTP: every
 * request is a POST with one JSON-RPC message (or a batch) answered with
 * application/json; there is no server-to-client stream (GET answers 405).
 *
 * Tool failures come back as normal results whose text says ok:false and
 * why, never as `isError`: MCP clients such as Hermes count isError results
 * toward a circuit breaker that disables the whole server, and "the session
 * is busy" is an answer, not a fault.
 */
import { appendFileSync, mkdirSync, renameSync, statSync } from "node:fs";
import { join } from "node:path";
import type { Context } from "hono";
import { isTrustedRequest, socketAddress } from "../network-trust.js";
import { createRateLimiter } from "../rate-limit.js";
import { COMPANION_HOME } from "../paths.js";
import { getRouterConfig, verifyRouterToken, type RouterMode } from "./router-config.js";
import { WAIT_DEFAULT_S, WAIT_MAX_S, type RouterService } from "./router-service.js";

const SUPPORTED_VERSIONS = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"];
const BODY_MAX_BYTES = 256 * 1024;
const LOG_MAX_BYTES = 5 * 1024 * 1024;

const INSTRUCTIONS = [
  "Companion runs Claude Code and Codex sessions grouped in domains (projects).",
  "To ask a session something: find it (list_sessions, or route_command for free text), then send_message.",
  "send_message waits for the answer (wait_s); if it is not ready it returns a ticket for get_reply.",
  "Results always have ok: true or ok: false with an error code and a message to relay; never retry a 'busy' or 'needs_input' session in a loop.",
  "Sessions cannot be deleted or archived from here.",
].join(" ");

type Json = Record<string, unknown>;

interface ToolDef {
  name: string;
  description: string;
  inputSchema: Json;
  /** Needs mode "full" (it changes something). */
  write?: boolean;
  /** Counts toward the session-creation limit. */
  create?: boolean;
  run: (service: RouterService, args: Json) => Promise<unknown> | unknown;
}

const str = (description: string) => ({ type: "string", description });
const int = (description: string, min: number, max: number) => ({ type: "integer", description, minimum: min, maximum: max });
const waitProp = int(`Seconds to wait for the answer (0 = return a ticket at once; default ${WAIT_DEFAULT_S}, max ${WAIT_MAX_S})`, 0, WAIT_MAX_S);
const ifBusyProp = { type: "string", enum: ["fail", "queue"], description: "If a turn is running: fail (default) or queue the message until it ends" };
const spokenProp = { type: "boolean", description: "The answer will be read aloud: ask the session for a short reply in plain sentences" };

const asString = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);
const asNumber = (v: unknown): number | undefined => (typeof v === "number" ? v : undefined);
const asIfBusy = (v: unknown): "fail" | "queue" | undefined => (v === "queue" || v === "fail" ? v : undefined);

export const ROUTER_TOOLS: ToolDef[] = [
  {
    name: "list_domains",
    description: "List Companion domains (projects) with how many sessions each has and how many are busy.",
    inputSchema: { type: "object", properties: {} },
    run: (s) => s.listDomains(),
  },
  {
    name: "list_sessions",
    description: "List open sessions (newest activity first), filtered by domain, text in name/folder, backend or status. Agent runs are hidden unless include_agent_runs.",
    inputSchema: {
      type: "object",
      properties: {
        domain: str("Domain slug or name"),
        query: str("Text to find in the session name or folder"),
        backend: { type: "string", enum: ["claude", "codex", "local"] },
        status: { type: "string", enum: ["idle", "busy", "needs_input", "stopped", "starting"] },
        include_agent_runs: { type: "boolean" },
        limit: int("Max sessions (default 30)", 1, 100),
      },
    },
    run: (s, a) =>
      s.listSessions({
        domain: asString(a.domain),
        query: asString(a.query),
        backend: asString(a.backend),
        status: asString(a.status),
        include_agent_runs: a.include_agent_runs === true,
        limit: asNumber(a.limit),
      }),
  },
  {
    name: "get_session",
    description: "One session: status, folder, what it waits for (needs_input) and its last answer.",
    inputSchema: { type: "object", properties: { session_id: str("Session id (or its first 8 characters)") }, required: ["session_id"] },
    run: (s, a) => s.getSession(asString(a.session_id) ?? ""),
  },
  {
    name: "get_messages",
    description: "The last messages of a session's chat (user and assistant text only, size-limited).",
    inputSchema: {
      type: "object",
      properties: { session_id: str("Session id"), last_n: int("How many messages (default 10, max 50)", 1, 50) },
      required: ["session_id"],
    },
    run: (s, a) => s.getMessages(asString(a.session_id) ?? "", asNumber(a.last_n)),
  },
  {
    name: "get_reply",
    description: "The state and answer of a ticket from send_message, or the last answer of a session. Can wait for a running ticket.",
    inputSchema: {
      type: "object",
      properties: {
        ticket: str("Ticket from send_message/create_session/route_command"),
        session_id: str("Session id, when there is no ticket"),
        wait_s: int(`Seconds to wait for a running ticket (default 0, max ${WAIT_MAX_S})`, 0, WAIT_MAX_S),
      },
    },
    run: (s, a) => s.getReply({ ticket: asString(a.ticket), sessionId: asString(a.session_id), waitS: asNumber(a.wait_s) }),
  },
  {
    name: "send_message",
    description: "Send a message to a session (marked as coming from the router's caller) and wait for its answer. Dead sessions are resumed with their conversation.",
    write: true,
    inputSchema: {
      type: "object",
      properties: { session_id: str("Session id"), text: str("The message"), wait_s: waitProp, if_busy: ifBusyProp, spoken: spokenProp },
      required: ["session_id", "text"],
    },
    run: (s, a) =>
      s.sendMessage({ sessionId: asString(a.session_id) ?? "", text: asString(a.text) ?? "", waitS: asNumber(a.wait_s), ifBusy: asIfBusy(a.if_busy), spoken: a.spoken === true }),
  },
  {
    name: "create_session",
    description: "Create a session in a domain, optionally named and with a first prompt (then it waits for the answer like send_message).",
    write: true,
    create: true,
    inputSchema: {
      type: "object",
      properties: {
        domain: str("Domain slug or name"),
        backend: { type: "string", enum: ["claude", "codex", "local"], description: "Default claude" },
        cwd: str("An existing folder to work in (default: the domain folder)"),
        folder: str("Name of a new folder to create inside the domain folder"),
        name: str("Session name shown in Companion"),
        prompt: str("First message"),
        model: str("Model id (default: the backend's default)"),
        effort: str("Reasoning effort, e.g. low, medium, high"),
        wait_s: waitProp,
        spoken: spokenProp,
      },
      required: ["domain"],
    },
    run: (s, a) =>
      s.createSession({
        domain: asString(a.domain) ?? "",
        backend: asString(a.backend),
        cwd: asString(a.cwd),
        folder: asString(a.folder),
        name: asString(a.name),
        prompt: asString(a.prompt),
        model: asString(a.model),
        effort: asString(a.effort),
        waitS: asNumber(a.wait_s),
        spoken: a.spoken === true,
      }),
  },
  {
    name: "interrupt_session",
    description: "Stop the turn a session is running (like the Stop button). Queued router messages for it are dropped.",
    write: true,
    inputSchema: { type: "object", properties: { session_id: str("Session id") }, required: ["session_id"] },
    run: (s, a) => s.interrupt(asString(a.session_id) ?? ""),
  },
  {
    name: "route_command",
    description: "Find the session a free-text command is about (by name, folder, domain, recent activity) and send it there. If more than one fits, nothing is sent and the candidates come back: ask which one.",
    write: true,
    inputSchema: {
      type: "object",
      properties: {
        text: str("The command, as said: used to find the session, and sent as is unless message is given"),
        message: str("What to send to the chosen session, when it differs from the command (e.g. without the words naming the session)"),
        domain_hint: str("Domain slug or name, if known"),
        wait_s: waitProp,
        if_busy: ifBusyProp,
        spoken: spokenProp,
      },
      required: ["text"],
    },
    run: (s, a) =>
      s.routeCommand({ text: asString(a.text) ?? "", message: asString(a.message), domainHint: asString(a.domain_hint), waitS: asNumber(a.wait_s), ifBusy: asIfBusy(a.if_busy), spoken: a.spoken === true }),
  },
];

export interface RouterMcpOptions {
  /** Where the call log goes (default COMPANION_HOME/logs/router-mcp.jsonl). */
  logFile?: string;
  now?: () => number;
}

export function createRouterMcpHandler(service: RouterService, opts: RouterMcpOptions = {}) {
  const logFile = opts.logFile ?? join(process.env.COMPANION_LOG_DIR ?? join(COMPANION_HOME, "logs"), "router-mcp.jsonl");
  const now = opts.now ?? Date.now;
  const anyCall = createRateLimiter(120, 60_000);
  const writes = createRateLimiter(30, 10 * 60_000);
  const creates = createRateLimiter(10, 60 * 60_000);
  // Refused requests are logged at most once a minute per address and reason,
  // so a flood cannot rotate the real calls out of the log.
  const refusals = createRateLimiter(1, 60_000);
  let logDirReady = false;

  function log(entry: Json): void {
    try {
      if (!logDirReady) {
        mkdirSync(join(logFile, ".."), { recursive: true });
        logDirReady = true;
      }
      try {
        if (statSync(logFile).size > LOG_MAX_BYTES) renameSync(logFile, `${logFile}.1`);
      } catch {
        // No log yet.
      }
      appendFileSync(logFile, JSON.stringify({ ts: new Date(now()).toISOString(), ...entry }) + "\n", { mode: 0o600 });
    } catch (err) {
      console.warn("[router-mcp] Cannot write the call log:", err);
    }
  }

  function rpcError(id: unknown, code: number, message: string): Json {
    return { jsonrpc: "2.0", id: id ?? null, error: { code, message } };
  }

  async function callTool(name: string, args: Json, mode: RouterMode, ip: string): Promise<{ result: unknown; ok: boolean; code?: string }> {
    const tool = ROUTER_TOOLS.find((t) => t.name === name);
    if (!tool) return { result: { ok: false, error: "invalid_argument", message: `Unknown tool ${name}` }, ok: false, code: "unknown_tool" };
    if (tool.write && mode !== "full") {
      return { result: { ok: false, error: "forbidden", message: "The router is read-only: turn on full access in Companion settings" }, ok: false, code: "forbidden" };
    }
    const t = now();
    // Check every limit first and count the call only if all allow it: a
    // refused call must not use up the slots of the other limits.
    const wait = Math.max(anyCall("all", t, false), tool.write ? writes("write", t, false) : 0, tool.create ? creates("create", t, false) : 0);
    if (!wait) {
      anyCall("all", t);
      if (tool.write) writes("write", t);
      if (tool.create) creates("create", t);
    } else {
      return { result: { ok: false, error: "rate_limited", message: `Too many calls: retry in ${wait} s`, retry_after_s: wait }, ok: false, code: "rate_limited" };
    }
    try {
      const result = (await tool.run(service, args)) as { ok?: boolean; error?: string };
      return { result, ok: result?.ok !== false, code: result?.ok === false ? result.error : undefined };
    } catch (err) {
      console.error(`[router-mcp] ${name} from ${ip} threw:`, err);
      return { result: { ok: false, error: "internal", message: err instanceof Error ? err.message : String(err) }, ok: false, code: "internal" };
    }
  }

  async function handleOne(msg: unknown, mode: RouterMode, ip: string): Promise<Json | null> {
    if (!msg || typeof msg !== "object" || (msg as Json).jsonrpc !== "2.0" || typeof (msg as Json).method !== "string") {
      return rpcError((msg as Json | null)?.id, -32600, "Invalid Request");
    }
    const { id, method, params } = msg as { id?: unknown; method: string; params?: Json };
    // A notification (no id) gets no answer.
    if (id === undefined) return null;
    switch (method) {
      case "initialize": {
        const asked = typeof params?.protocolVersion === "string" ? params.protocolVersion : "";
        return {
          jsonrpc: "2.0",
          id,
          result: {
            protocolVersion: SUPPORTED_VERSIONS.includes(asked) ? asked : SUPPORTED_VERSIONS[0],
            capabilities: { tools: { listChanged: false } },
            serverInfo: { name: "companion-router", version: "1.0.0" },
            instructions: INSTRUCTIONS,
          },
        };
      }
      case "ping":
        return { jsonrpc: "2.0", id, result: {} };
      case "tools/list":
        return {
          jsonrpc: "2.0",
          id,
          result: {
            tools: ROUTER_TOOLS.filter((t) => mode === "full" || !t.write).map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
          },
        };
      case "tools/call": {
        const name = typeof params?.name === "string" ? params.name : "";
        const args = params?.arguments && typeof params.arguments === "object" ? (params.arguments as Json) : {};
        const started = now();
        const { result, ok, code } = await callTool(name, args, mode, ip);
        log({ ip, tool: name, args: summarizeArgs(args), ok, ...(code ? { code } : {}), ms: now() - started });
        return { jsonrpc: "2.0", id, result: { content: [{ type: "text", text: JSON.stringify(result) }] } };
      }
      default:
        return rpcError(id, -32601, `Method not found: ${method}`);
    }
  }

  return async function handle(c: Context): Promise<Response> {
    const ip = socketAddress(c.env, c.req.raw) ?? "";
    if (!isTrustedRequest(ip, c.req.raw.headers)) {
      const forwarded = c.req.header("x-forwarded-for");
      // Keyed by the forwarded client too: behind a local proxy every client shares the socket address.
      if (!refusals(`network:${ip}:${(forwarded ?? "").slice(0, 100)}`, now())) {
        log({ ip, refused: "network", ...(forwarded ? { forwarded: forwarded.slice(0, 100) } : {}) });
      }
      return c.json({ error: "The router answers only on the tailnet" }, 403);
    }
    const config = getRouterConfig();
    if (config.mode === "off") return c.json({ error: "The router MCP is turned off in Companion settings" }, 503);
    const auth = c.req.header("authorization") ?? "";
    const bearer = auth.toLowerCase().startsWith("bearer ") ? auth.slice(7).trim() : "";
    if (!verifyRouterToken(bearer)) {
      if (!refusals(`token:${ip}`, now())) log({ ip, refused: "token" });
      return c.json({ error: "Missing or wrong router token" }, 401, { "WWW-Authenticate": 'Bearer realm="companion-router"' });
    }
    if (c.req.method === "GET") return c.body(null, 405, { Allow: "POST, DELETE" });
    // No server-side MCP session to end.
    if (c.req.method === "DELETE") return c.body(null, 204);
    if (c.req.method !== "POST") return c.body(null, 405, { Allow: "POST, DELETE" });

    const length = Number(c.req.header("content-length") ?? "0");
    if (length > BODY_MAX_BYTES) return c.json(rpcError(null, -32600, "Request too large"), 413);
    let body: unknown;
    try {
      const raw = await c.req.text();
      if (Buffer.byteLength(raw) > BODY_MAX_BYTES) return c.json(rpcError(null, -32600, "Request too large"), 413);
      body = JSON.parse(raw);
    } catch {
      return c.json(rpcError(null, -32700, "Parse error"), 400);
    }

    if (Array.isArray(body)) {
      if (body.length === 0 || body.length > 20) return c.json(rpcError(null, -32600, "Invalid batch"), 400);
      const answers = (await Promise.all(body.map((m) => handleOne(m, config.mode, ip)))).filter((a): a is Json => a !== null);
      return answers.length ? c.json(answers) : c.body(null, 202);
    }
    const answer = await handleOne(body, config.mode, ip);
    return answer ? c.json(answer) : c.body(null, 202);
  };
}

/** Arguments for the log: ids and short values; long texts and nested values cut to 200 characters. */
function summarizeArgs(args: Json): Json {
  const out: Json = {};
  for (const [key, value] of Object.entries(args).slice(0, 20)) {
    const text = typeof value === "string" ? value : JSON.stringify(value) ?? String(value);
    out[key] = text.length > 200 ? `${text.slice(0, 200)}… (${text.length} chars)` : value;
  }
  return out;
}
