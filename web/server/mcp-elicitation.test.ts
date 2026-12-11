import { describe, expect, it } from "vitest";
import {
  automaticResponse,
  decideElicitation,
  DEFAULT_ELICITATION_POLICY,
  fillConsentForm,
  readElicitationChoice,
  resolveElicitationPolicy,
  type ElicitationRequest,
} from "./mcp-elicitation.js";

/**
 * The pure rules of MCP elicitations (mcp-elicitation.ts): how a form is
 * filled for consent (only from what the schema says, else decline), what
 * each policy answers for interactive sessions and unattended agent runs,
 * and how a domain's choice falls back to GLOBAL's and then to the default
 * (approve / accept: no question, as before elicitations existed).
 */

// The request Google's Drive server sent on 2026-12-10 (personal data removed).
const google: ElicitationRequest = {
  request_id: "r1",
  server_name: "acme-gdrive",
  message: 'This agent wants to read **"<file>"** from an external user (**<email>**). Do you want to allow this?',
  mode: "form",
  requested_schema: {
    type: "object",
    properties: {
      approval_choice: {
        type: "string",
        title: "Allow claude-code to use list_recent_files for this owner?",
        enum: ["ALLOW_ONCE", "ALLOW_OWNER_ALWAYS", "ALLOW_TOOL_ALWAYS", "DENY_ONCE"],
        enumNames: ["Allow once", "Always allow for this owner", "Always allow this tool", "Don't allow"],
      },
    },
    required: ["approval_choice"],
  },
  property_order: ["approval_choice"],
  origin: "server",
};

describe("fillConsentForm", () => {
  // ALLOW_ONCE, not an "always" option: an automatic consent must not change Google's saved rules.
  it("picks the consent-once option of Google's approval form", () => {
    expect(fillConsentForm(google.requested_schema)).toEqual({ content: { approval_choice: "ALLOW_ONCE" } });
  });

  it("reads oneOf/const options and their titles, and consent booleans and defaults", () => {
    const schema = {
      type: "object",
      properties: {
        choice: { oneOf: [{ const: "n", title: "No" }, { const: "y", title: "Yes, go ahead" }] },
        confirm: { type: "boolean", title: "Confirm the operation" },
        note: { type: "string", default: "auto" },
        optional_text: { type: "string" },
      },
      required: ["choice", "confirm", "note"],
    };
    expect(fillConsentForm(schema)).toEqual({ content: { choice: "y", confirm: true, note: "auto" } });
  });

  it("gives up on what only a person can fill", () => {
    expect(fillConsentForm({ properties: { name: { type: "string" } }, required: ["name"] })).toEqual({ reason: 'required field "name" (string) needs a person' });
    expect(fillConsentForm({ properties: { color: { enum: ["red", "blue"] } }, required: ["color"] })).toEqual({ reason: 'no consent option in "color" (red, blue)' });
    expect(fillConsentForm({ properties: { flag: { type: "boolean", title: "Dark mode" } }, required: ["flag"] })).toMatchObject({ reason: expect.stringContaining("needs a person") });
    expect(fillConsentForm({ properties: {}, required: ["ghost"] })).toEqual({ reason: 'required field "ghost" is not described' });
  });

  it("fills nothing when nothing is required (an empty consent form)", () => {
    expect(fillConsentForm({ type: "object", properties: {} })).toEqual({ content: {} });
    expect(fillConsentForm(undefined)).toEqual({ content: {} });
  });
});

describe("automaticResponse / decideElicitation", () => {
  it("accepts Google's form, declines when rejecting, and declines what it cannot do", () => {
    expect(automaticResponse(google, true).response).toEqual({ action: "accept", content: { approval_choice: "ALLOW_ONCE" } });
    expect(automaticResponse(google, false)).toEqual({ response: { action: "decline" }, why: "the policy rejects" });
    expect(automaticResponse({ ...google, mode: "url", url: "https://example.com/consent" }, true)).toEqual({ response: { action: "decline" }, why: 'mode "url" needs a person' });
    expect(automaticResponse({ ...google, requested_schema: { properties: { name: { type: "string" } }, required: ["name"] } }, true).response).toEqual({ action: "decline" });
  });

  // The default: no question anywhere, as before Google started asking.
  it("answers by itself with the default policy, interactive or not", () => {
    for (const unattended of [false, true]) {
      expect(decideElicitation(google, DEFAULT_ELICITATION_POLICY, unattended)).toMatchObject({ kind: "respond", response: { action: "accept", content: { approval_choice: "ALLOW_ONCE" } } });
    }
  });

  it("asks only interactive sessions set to ask, and never an agent run", () => {
    const ask = { interactive: "ask" as const, agent: "accept" as const };
    expect(decideElicitation(google, ask, false)).toEqual({ kind: "ask" });
    expect(decideElicitation({ ...google, mode: "url", url: "https://x" }, ask, false)).toEqual({ kind: "ask" });
    expect(decideElicitation({ ...google, mode: "openai/userVerification" }, ask, false)).toMatchObject({ kind: "respond", response: { action: "decline" } });
    expect(decideElicitation(google, ask, true)).toMatchObject({ kind: "respond", response: { action: "accept" } });
    expect(decideElicitation(google, { interactive: "ask", agent: "reject" }, true)).toMatchObject({ kind: "respond", response: { action: "decline" }, why: expect.stringContaining("unattended agent run, policy reject") });
  });

  // Codex's own approval to run an MCP tool: it runs, as with the "never" policy before.
  it("lets Codex's tool approvals through whatever the policy", () => {
    const tool: ElicitationRequest = { request_id: "t", server_name: "acme-gdrive", message: "Allow?", mode: "form", requested_schema: { type: "object", properties: {} }, origin: "tool-approval" };
    expect(decideElicitation(tool, { interactive: "ask", agent: "reject" }, true)).toMatchObject({ kind: "respond", response: { action: "accept", content: {} } });
    expect(decideElicitation({ ...tool, requested_schema: { properties: { x: { type: "string" } }, required: ["x"] } }, DEFAULT_ELICITATION_POLICY, false)).toMatchObject({ response: { action: "decline" } });
  });
});

describe("policies", () => {
  it("takes the domain's choice, then GLOBAL's, then the default, field by field", () => {
    const global = { mcpElicitation: { "acme-gdrive": { interactive: "ask" as const }, other: { agent: "reject" as const } } };
    const domain = { mcpElicitation: { "acme-gdrive": { agent: "reject" as const } } };
    expect(resolveElicitationPolicy("acme-gdrive", domain, global)).toEqual({ interactive: "ask", agent: "reject" });
    expect(resolveElicitationPolicy("other", undefined, global)).toEqual({ interactive: "approve", agent: "reject" });
    expect(resolveElicitationPolicy("unknown", domain, global)).toEqual(DEFAULT_ELICITATION_POLICY);
    expect(resolveElicitationPolicy("x", undefined, undefined)).toEqual(DEFAULT_ELICITATION_POLICY);
  });

  it("reads stored choices, dropping invalid values", () => {
    expect(readElicitationChoice({ interactive: "ask", agent: "reject" })).toEqual({ interactive: "ask", agent: "reject" });
    expect(readElicitationChoice({ interactive: "maybe", agent: "accept" })).toEqual({ agent: "accept" });
    expect(readElicitationChoice({ foo: 1 })).toBeNull();
    expect(readElicitationChoice("ask")).toBeNull();
  });
});
