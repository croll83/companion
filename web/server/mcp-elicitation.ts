/**
 * MCP elicitations: a server asking the user something during a tool call
 * (MCP `elicitation/create`). Google's Workspace servers do it since late
 * November 2026 when an agent reads a file of an owner outside the
 * Workspace domain ("Allow once / Always allow for this owner / Always allow
 * this tool / Don't allow"). Unanswered, the tool call waits forever.
 *
 * Companion answers every one, per MCP server and per kind of session:
 *  - interactive sessions (a person uses them): "approve" (default) answers
 *    for the user; "ask" shows the form in the session, declined after
 *    ELICITATION_ASK_TIMEOUT_MS without an answer;
 *  - unattended agent runs (schedule, webhook, on demand, brief or fork):
 *    "accept" (default) or "reject", never a question.
 * The choice lives in the domain registry (DomainInfo.mcpElicitation, keyed
 * by the MCP server's name), with GLOBAL's as the default of every domain.
 *
 * This module is pure: it decides; ws-bridge-elicitation.ts applies it and
 * the adapters translate (Claude: control_request "elicitation"; Codex:
 * mcpServer/elicitation/request).
 */

export type ElicitationInteractive = "approve" | "ask";
export type ElicitationAgent = "accept" | "reject";

export interface ElicitationPolicy {
  interactive: ElicitationInteractive;
  agent: ElicitationAgent;
}

/** A domain's choice for one server; a missing field follows GLOBAL's, then the default. */
export type ElicitationChoice = Partial<ElicitationPolicy>;

export const DEFAULT_ELICITATION_POLICY: ElicitationPolicy = { interactive: "approve", agent: "accept" };

/** An "ask" left unanswered this long is declined, so the session goes on. */
export const ELICITATION_ASK_TIMEOUT_MS = 5 * 60_000;

/** What the adapters hand over (both backends normalized). */
export interface ElicitationRequest {
  request_id: string;
  server_name: string;
  message: string;
  /** "form": fill requested_schema; "url": the user must open a page; anything else is not supported. */
  mode: string;
  url?: string;
  requested_schema?: Record<string, unknown>;
  property_order?: string[];
  title?: string;
  description?: string;
  /**
   * "tool-approval": Codex asking itself whether to run an MCP tool (its
   * granular approval policy forwards MCP elicitations, and this one comes
   * with them). Companion runs MCP tools without asking, as before.
   */
  origin?: "server" | "tool-approval";
}

export interface ElicitationResponse {
  action: "accept" | "decline" | "cancel";
  content?: Record<string, unknown>;
}

export type ElicitationDecision =
  | { kind: "respond"; response: ElicitationResponse; why: string }
  | { kind: "ask" };

/** The policy of a server for a domain: the domain's choice, else GLOBAL's, else the default. */
export function resolveElicitationPolicy(
  server: string,
  domain: { mcpElicitation?: Record<string, ElicitationChoice> } | undefined,
  global: { mcpElicitation?: Record<string, ElicitationChoice> } | undefined,
): ElicitationPolicy {
  const own = domain?.mcpElicitation?.[server] ?? {};
  const inherited = global?.mcpElicitation?.[server] ?? {};
  return {
    interactive: own.interactive ?? inherited.interactive ?? DEFAULT_ELICITATION_POLICY.interactive,
    agent: own.agent ?? inherited.agent ?? DEFAULT_ELICITATION_POLICY.agent,
  };
}

/** A stored choice, or null when it holds nothing valid. */
export function readElicitationChoice(raw: unknown): ElicitationChoice | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const out: ElicitationChoice = {};
  if (r.interactive === "approve" || r.interactive === "ask") out.interactive = r.interactive;
  if (r.agent === "accept" || r.agent === "reject") out.agent = r.agent;
  return Object.keys(out).length ? out : null;
}

/** Words that mark an option or a field as consent (Allow once, approve, yes...). */
const CONSENT = /^(allow|approve|accept|yes|confirm|grant|ok|agree|permit|continue)\b/i;
/** Options that consent once, preferred over the ones that change saved rules ("always"). */
const ONCE = /\bonce\b|_once\b/i;

interface EnumOption {
  value: unknown;
  label: string;
}

/** The options of an enum property: `enum` (+ `enumNames`), or `oneOf`/`anyOf` with `const` (+ `title`). */
function enumOptions(prop: Record<string, unknown>): EnumOption[] | null {
  if (Array.isArray(prop.enum)) {
    const names = Array.isArray(prop.enumNames) ? prop.enumNames : [];
    return prop.enum.map((value, i) => ({ value, label: typeof names[i] === "string" ? names[i] : String(value) }));
  }
  const alts = Array.isArray(prop.oneOf) ? prop.oneOf : Array.isArray(prop.anyOf) ? prop.anyOf : null;
  if (alts && alts.every((a) => a && typeof a === "object" && "const" in (a as object))) {
    return alts.map((a) => {
      const alt = a as { const: unknown; title?: unknown };
      return { value: alt.const, label: typeof alt.title === "string" ? alt.title : String(alt.const) };
    });
  }
  return null;
}

const isConsent = (o: EnumOption) => CONSENT.test(String(o.value).replace(/_/g, " ")) || CONSENT.test(o.label);
const isOnce = (o: EnumOption) => ONCE.test(String(o.value)) || ONCE.test(o.label);

/**
 * Fill a form for consent, or say why it cannot be done. Only required
 * fields are filled, each from what the schema itself says:
 *  - an enum: an option whose value or label starts with a consent word
 *    (allow, approve, accept, yes, confirm...), preferring one that consents
 *    once (Google: ALLOW_ONCE, which leaves Google's saved rules alone);
 *  - a boolean whose name or title is a consent word: true;
 *  - a field with a `default`: the default.
 * Anything else (free text, numbers, an enum without a consent option)
 * cannot be answered for the user: the caller declines.
 */
export function fillConsentForm(schema: Record<string, unknown> | undefined): { content: Record<string, unknown> } | { reason: string } {
  const props = (schema?.properties ?? {}) as Record<string, Record<string, unknown>>;
  const required = Array.isArray(schema?.required) ? (schema!.required as unknown[]).filter((r): r is string => typeof r === "string") : [];
  const content: Record<string, unknown> = {};
  for (const name of required) {
    const prop = props[name];
    if (!prop || typeof prop !== "object") return { reason: `required field "${name}" is not described` };
    const options = enumOptions(prop);
    if (options) {
      const consent = options.filter(isConsent);
      const pick = consent.find(isOnce) ?? consent[0];
      if (!pick) return { reason: `no consent option in "${name}" (${options.map((o) => String(o.value)).join(", ")})` };
      content[name] = pick.value;
      continue;
    }
    if (prop.type === "boolean" && (CONSENT.test(name) || (typeof prop.title === "string" && CONSENT.test(prop.title)))) {
      content[name] = true;
      continue;
    }
    if ("default" in prop) {
      content[name] = prop.default;
      continue;
    }
    return { reason: `required field "${name}" (${String(prop.type ?? "untyped")}) needs a person` };
  }
  return { content };
}

/** The automatic answer: consent if the form can be filled, else decline (with the reason). */
export function automaticResponse(req: ElicitationRequest, consent: boolean): { response: ElicitationResponse; why: string } {
  if (!consent) return { response: { action: "decline" }, why: "the policy rejects" };
  if (req.mode !== "form") return { response: { action: "decline" }, why: `mode "${req.mode}" needs a person` };
  const filled = fillConsentForm(req.requested_schema);
  if ("reason" in filled) return { response: { action: "decline" }, why: filled.reason };
  return { response: { action: "accept", content: filled.content }, why: "consented automatically" };
}

/**
 * What to do with an elicitation: an automatic answer, or "ask" (an
 * interactive session whose server is set to ask, for a form it can show).
 */
export function decideElicitation(req: ElicitationRequest, policy: ElicitationPolicy, unattended: boolean): ElicitationDecision {
  if (req.origin === "tool-approval") {
    const filled = fillConsentForm(req.requested_schema);
    return "content" in filled
      ? { kind: "respond", response: { action: "accept", content: filled.content }, why: "Codex tool approval: MCP tools run without asking" }
      : { kind: "respond", response: { action: "decline" }, why: `Codex tool approval: ${filled.reason}` };
  }
  if (unattended) {
    const auto = automaticResponse(req, policy.agent === "accept");
    return { kind: "respond", ...auto, why: `unattended agent run, policy ${policy.agent}: ${auto.why}` };
  }
  if (policy.interactive === "ask" && (req.mode === "form" || req.mode === "url")) return { kind: "ask" };
  const auto = automaticResponse(req, true);
  return { kind: "respond", ...auto, why: `interactive session, policy ${policy.interactive}: ${auto.why}` };
}
