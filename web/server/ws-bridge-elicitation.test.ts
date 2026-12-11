import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ElicitationRequest } from "./mcp-elicitation.js";

/**
 * The bridge's side of MCP elicitations (ws-bridge-elicitation.ts): every
 * request gets an answer through the adapter. Validated with a fake adapter
 * and a policy per test: automatic answers (default, agent accept/reject),
 * "ask" shown to the browsers and answered by the user, declined (and said)
 * when nobody answers in time, withdrawn by the backend, cleared when the
 * backend goes away, replayed to a browser that reconnects, and a late
 * answer ignored. Every decision is logged.
 */

const logs = vi.hoisted(() => ({ info: vi.fn(), warn: vi.fn() }));
vi.mock("./logger.js", () => ({ log: { info: logs.info, warn: logs.warn, error: vi.fn(), debug: vi.fn() } }));

import {
  cancelElicitation,
  clearElicitations,
  handleElicitationAnswer,
  handleElicitationRequest,
  pendingElicitationMessages,
} from "./ws-bridge-elicitation.js";
import type { Session } from "./ws-bridge-types.js";

const google: ElicitationRequest = {
  request_id: "r1",
  server_name: "acme-gdrive",
  message: "Allow?",
  mode: "form",
  requested_schema: { type: "object", properties: { approval_choice: { type: "string", enum: ["ALLOW_ONCE", "DENY_ONCE"] } }, required: ["approval_choice"] },
  origin: "server",
};

function setup(policy: { interactive: "approve" | "ask"; agent: "accept" | "reject" }, unattended = false) {
  const session = { id: "s1" } as Session;
  const adapter = { send: vi.fn(() => true) } as unknown as Parameters<typeof handleElicitationRequest>[1];
  const broadcast = vi.fn();
  const deps = { context: () => ({ domain: "acme", unattended }), broadcast, policy: vi.fn(() => policy), now: () => 1000, timeoutMs: 60_000 };
  return { session, adapter, broadcast, deps, send: (adapter as unknown as { send: ReturnType<typeof vi.fn> }).send };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("ws-bridge elicitation", () => {
  it("answers by itself with the default policy, and logs why", () => {
    const t = setup({ interactive: "approve", agent: "accept" });
    handleElicitationRequest(t.session, t.adapter, google, t.deps);
    expect(t.deps.policy).toHaveBeenCalledWith("acme-gdrive", "acme");
    expect(t.send).toHaveBeenCalledWith({ type: "elicitation_response", request_id: "r1", action: "accept", content: { approval_choice: "ALLOW_ONCE" } });
    expect(t.broadcast).not.toHaveBeenCalled();
    expect(logs.info).toHaveBeenCalledWith("elicitation", expect.stringContaining("accept"), expect.objectContaining({ server: "acme-gdrive", unattended: false }));
  });

  it("never asks an agent run: rejects with the reject policy", () => {
    const t = setup({ interactive: "ask", agent: "reject" }, true);
    handleElicitationRequest(t.session, t.adapter, google, t.deps);
    expect(t.send).toHaveBeenCalledWith({ type: "elicitation_response", request_id: "r1", action: "decline" });
    expect(t.broadcast).not.toHaveBeenCalled();
  });

  it("shows the question with ask, sends the user's answer, and replays it to a reconnecting browser", () => {
    const t = setup({ interactive: "ask", agent: "accept" });
    handleElicitationRequest(t.session, t.adapter, google, t.deps);
    expect(t.send).not.toHaveBeenCalled();
    expect(t.broadcast).toHaveBeenCalledWith(t.session, { type: "elicitation_request", request: google, expires_at: 61_000 });
    expect(pendingElicitationMessages(t.session)).toEqual([{ type: "elicitation_request", request: google, expires_at: 61_000 }]);
    expect(handleElicitationAnswer(t.session, t.adapter, { request_id: "r1", action: "accept", content: { approval_choice: "DENY_ONCE" } }, t.deps)).toBe(true);
    expect(t.send).toHaveBeenCalledWith({ type: "elicitation_response", request_id: "r1", action: "accept", content: { approval_choice: "DENY_ONCE" } });
    expect(t.broadcast).toHaveBeenLastCalledWith(t.session, { type: "elicitation_resolved", request_id: "r1", action: "accept", reason: "answered" });
    // Answered: the timer is gone and a second answer is ignored.
    vi.advanceTimersByTime(120_000);
    expect(t.send).toHaveBeenCalledTimes(1);
    expect(handleElicitationAnswer(t.session, t.adapter, { request_id: "r1", action: "decline" }, t.deps)).toBe(false);
    expect(pendingElicitationMessages(t.session)).toEqual([]);
  });

  it("declines a question nobody answers in time, and says so", () => {
    const t = setup({ interactive: "ask", agent: "accept" });
    handleElicitationRequest(t.session, t.adapter, google, t.deps);
    vi.advanceTimersByTime(60_000);
    expect(t.send).toHaveBeenCalledWith({ type: "elicitation_response", request_id: "r1", action: "decline" });
    expect(t.broadcast).toHaveBeenCalledWith(t.session, { type: "elicitation_resolved", request_id: "r1", action: "decline", reason: "timeout" });
    expect(t.broadcast).toHaveBeenCalledWith(t.session, { type: "error", message: expect.stringContaining("acme-gdrive asked for a confirmation nobody gave in 1 minutes") });
    expect(logs.warn).toHaveBeenCalled();
  });

  it("drops a question the backend withdrew or that can no longer be answered", () => {
    const t = setup({ interactive: "ask", agent: "accept" });
    handleElicitationRequest(t.session, t.adapter, google, t.deps);
    handleElicitationRequest(t.session, t.adapter, { ...google, request_id: "r2" }, t.deps);
    cancelElicitation(t.session, "r1", t.deps);
    expect(t.broadcast).toHaveBeenCalledWith(t.session, { type: "elicitation_resolved", request_id: "r1", action: "cancel", reason: "cancelled" });
    cancelElicitation(t.session, "nope", t.deps);
    clearElicitations(t.session, t.deps);
    expect(t.broadcast).toHaveBeenCalledWith(t.session, { type: "elicitation_resolved", request_id: "r2", action: "cancel", reason: "cancelled" });
    vi.advanceTimersByTime(120_000);
    expect(t.send).not.toHaveBeenCalled();
    // An answer without a backend still clears the question.
    handleElicitationRequest(t.session, t.adapter, { ...google, request_id: "r3" }, t.deps);
    expect(handleElicitationAnswer(t.session, null, { request_id: "r3", action: "weird" as "accept" }, t.deps)).toBe(true);
    expect(t.broadcast).toHaveBeenLastCalledWith(t.session, { type: "elicitation_resolved", request_id: "r3", action: "decline", reason: "answered" });
  });
});
