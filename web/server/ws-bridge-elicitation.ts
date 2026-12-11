/**
 * The bridge's side of MCP elicitations (see mcp-elicitation.ts): every one
 * is answered. The adapter hands a normalized request; the session's domain
 * and kind (interactive, or an unattended agent run) pick the policy of the
 * MCP server; the answer goes back through the adapter at once, or, when the
 * server is set to "ask" in an interactive session, after the user answers in
 * the browser, declined if nobody does within ELICITATION_ASK_TIMEOUT_MS.
 * Every decision is logged.
 */
import { ensureGlobalDomain, getDomain, GLOBAL_DOMAIN } from "./domain-store.js";
import { log } from "./logger.js";
import {
  decideElicitation,
  ELICITATION_ASK_TIMEOUT_MS,
  resolveElicitationPolicy,
  type ElicitationPolicy,
  type ElicitationRequest,
  type ElicitationResponse,
} from "./mcp-elicitation.js";
import type { BrowserIncomingMessage } from "./session-types.js";
import type { IBackendAdapter } from "./backend-adapter.js";
import type { Session } from "./ws-bridge-types.js";

/** What the bridge knows of a session: its domain, and whether nobody is watching it (an agent run). */
export interface ElicitationContext {
  domain?: string;
  unattended: boolean;
}

export interface ElicitationDeps {
  context: (sessionId: string) => ElicitationContext;
  broadcast: (session: Session, msg: BrowserIncomingMessage) => void;
  /** The policy of a server in a domain (default: the domain registry). */
  policy?: (server: string, domain: string | undefined) => ElicitationPolicy;
  now?: () => number;
  timeoutMs?: number;
}

function registryPolicy(server: string, domain: string | undefined): ElicitationPolicy {
  const global = ensureGlobalDomain();
  const own = domain && domain !== GLOBAL_DOMAIN ? getDomain(domain) : undefined;
  return resolveElicitationPolicy(server, own, global);
}

function respond(adapter: IBackendAdapter, requestId: string, response: ElicitationResponse): void {
  adapter.send({ type: "elicitation_response", request_id: requestId, action: response.action, ...(response.content ? { content: response.content } : {}) });
}

function pendingOf(session: Session) {
  if (!session.pendingElicitations) session.pendingElicitations = new Map();
  return session.pendingElicitations;
}

/** An elicitation from the session's backend: answer it now, or show it and wait (bounded). */
export function handleElicitationRequest(session: Session, adapter: IBackendAdapter, request: ElicitationRequest, deps: ElicitationDeps): void {
  const ctx = deps.context(session.id);
  const policy = (deps.policy ?? registryPolicy)(request.server_name, ctx.domain);
  const decision = decideElicitation(request, policy, ctx.unattended);
  const where = { sessionId: session.id, server: request.server_name, domain: ctx.domain ?? GLOBAL_DOMAIN, unattended: ctx.unattended, mode: request.mode };
  if (decision.kind === "respond") {
    log.info("elicitation", `MCP elicitation answered: ${decision.response.action} (${decision.why})`, where);
    respond(adapter, request.request_id, decision.response);
    return;
  }
  const timeoutMs = deps.timeoutMs ?? ELICITATION_ASK_TIMEOUT_MS;
  const expiresAt = (deps.now ?? Date.now)() + timeoutMs;
  const timer = setTimeout(() => {
    if (!pendingOf(session).delete(request.request_id)) return;
    log.warn("elicitation", `MCP elicitation declined: nobody answered in ${Math.round(timeoutMs / 1000)} s`, where);
    respond(adapter, request.request_id, { action: "decline" });
    deps.broadcast(session, { type: "elicitation_resolved", request_id: request.request_id, action: "decline", reason: "timeout" });
    deps.broadcast(session, {
      type: "error",
      message: `${request.server_name} asked for a confirmation nobody gave in ${Math.round(timeoutMs / 60_000)} minutes: Companion declined it and the session went on.`,
    });
  }, timeoutMs);
  pendingOf(session).set(request.request_id, { request, expiresAt, timer });
  log.info("elicitation", "MCP elicitation shown to the user (policy ask)", where);
  deps.broadcast(session, { type: "elicitation_request", request, expires_at: expiresAt });
}

/** The user's answer from the browser. An elicitation no longer pending (answered, timed out) is ignored. */
export function handleElicitationAnswer(
  session: Session,
  adapter: IBackendAdapter | null,
  answer: { request_id: string; action: ElicitationResponse["action"]; content?: Record<string, unknown> },
  deps: Pick<ElicitationDeps, "broadcast">,
): boolean {
  const pending = session.pendingElicitations?.get(answer.request_id);
  if (!pending) return false;
  clearTimeout(pending.timer);
  session.pendingElicitations!.delete(answer.request_id);
  const action = answer.action === "accept" || answer.action === "cancel" ? answer.action : "decline";
  log.info("elicitation", `MCP elicitation answered by the user: ${action}`, { sessionId: session.id, server: pending.request.server_name });
  if (adapter) respond(adapter, answer.request_id, { action, ...(action === "accept" && answer.content ? { content: answer.content } : {}) });
  deps.broadcast(session, { type: "elicitation_resolved", request_id: answer.request_id, action, reason: "answered" });
  return true;
}

/** The backend withdrew a request (the tool call ended or was cancelled). */
export function cancelElicitation(session: Session, requestId: string, deps: Pick<ElicitationDeps, "broadcast">): void {
  const pending = session.pendingElicitations?.get(requestId);
  if (!pending) return;
  clearTimeout(pending.timer);
  session.pendingElicitations!.delete(requestId);
  deps.broadcast(session, { type: "elicitation_resolved", request_id: requestId, action: "cancel", reason: "cancelled" });
}

/** The backend is gone: its pending questions can no longer be answered. */
export function clearElicitations(session: Session, deps: Pick<ElicitationDeps, "broadcast">): void {
  for (const id of [...(session.pendingElicitations?.keys() ?? [])]) cancelElicitation(session, id, deps);
}

/** Pending questions for a browser that (re)connects. */
export function pendingElicitationMessages(session: Session): BrowserIncomingMessage[] {
  return [...(session.pendingElicitations?.values() ?? [])].map((p) => ({ type: "elicitation_request", request: p.request, expires_at: p.expiresAt }));
}
