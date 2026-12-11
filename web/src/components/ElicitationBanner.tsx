import { useId, useState } from "react";
import { sendToSession } from "../ws.js";
import { useStore } from "../store.js";
import type { PendingElicitation } from "../store/permissions-slice.js";
import { MarkdownContent } from "./MessageBubble.js";

interface Field {
  name: string;
  title: string;
  type: string;
  required: boolean;
  options?: { value: string | number | boolean; label: string }[];
}

/** The fields of a form-mode question, in the server's order, with their choices. */
export function elicitationFields(schema: Record<string, unknown> | undefined, order?: string[]): Field[] {
  const props = (schema?.properties ?? {}) as Record<string, Record<string, unknown>>;
  const required = new Set(Array.isArray(schema?.required) ? (schema!.required as string[]) : []);
  const names = [...(order ?? []).filter((n) => n in props), ...Object.keys(props).filter((n) => !(order ?? []).includes(n))];
  return names.map((name) => {
    const p = props[name] ?? {};
    let options: Field["options"];
    if (Array.isArray(p.enum)) {
      const labels = Array.isArray(p.enumNames) ? p.enumNames : [];
      options = (p.enum as (string | number | boolean)[]).map((value, i) => ({ value, label: typeof labels[i] === "string" ? labels[i] : String(value) }));
    } else if (Array.isArray(p.oneOf)) {
      options = (p.oneOf as { const?: string | number | boolean; title?: string }[]).filter((o) => o && "const" in o).map((o) => ({ value: o.const!, label: o.title ?? String(o.const) }));
    }
    return { name, title: typeof p.title === "string" ? p.title : name, type: typeof p.type === "string" ? p.type : "string", required: required.has(name), ...(options ? { options } : {}) };
  });
}

/**
 * An MCP server's question during a tool call, in a session whose server is
 * set to "Ask me" (Domains → MCP). A single multiple-choice field (Google:
 * "Allow once / Always allow for this owner / Always allow this tool / Don't
 * allow") answers in one tap; any other form shows its fields and Send; a
 * URL question opens the page. "Decline" refuses. Unanswered, Companion
 * declines it at expires_at and the session goes on.
 */
export function ElicitationBanner({ sessionId, request }: { sessionId: string; request: PendingElicitation }) {
  const remove = useStore((s) => s.removeElicitation);
  const fields = request.mode === "form" ? elicitationFields(request.requested_schema, request.property_order) : [];
  const [values, setValues] = useState<Record<string, unknown>>({});
  const baseId = useId();
  const single = fields.length === 1 && fields[0].options ? fields[0] : null;

  const answer = (action: "accept" | "decline", content?: Record<string, unknown>) => {
    sendToSession(sessionId, { type: "elicitation_response", request_id: request.request_id, action, ...(action === "accept" && content ? { content } : {}) });
    remove(sessionId, request.request_id);
  };
  const missing = fields.some((f) => f.required && (values[f.name] === undefined || values[f.name] === ""));
  const until = request.expires_at ? new Date(request.expires_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) : null;

  return (
    <section aria-label={`${request.server_name} asks`} className="px-3 sm:px-4 py-3 border-b border-cc-border space-y-2">
      <p className="text-[11px] font-semibold uppercase tracking-wider text-cc-warning">
        {request.server_name} asks{request.title ? ` · ${request.title}` : ""}
      </p>
      <MarkdownContent text={request.message} />
      {request.description && <p className="text-[12px] text-cc-muted">{request.description}</p>}

      {request.mode === "url" && request.url && (
        <a href={request.url} target="_blank" rel="noopener noreferrer" className="inline-block text-[13px] text-cc-primary hover:underline break-all">
          Open {request.url}
        </a>
      )}

      {single ? (
        <div role="group" aria-label={single.title} className="flex flex-wrap gap-2">
          {single.options!.map((o) => (
            <button
              key={String(o.value)}
              type="button"
              onClick={() => answer("accept", { [single.name]: o.value })}
              className="px-3 py-2 rounded-lg text-[13px] border border-cc-border bg-cc-hover hover:bg-cc-active cursor-pointer"
            >
              {o.label}
            </button>
          ))}
        </div>
      ) : (
        fields.map((f, i) => {
          const id = `${baseId}-${i}`;
          if (f.options) {
            return (
              <fieldset key={f.name} className="space-y-1">
                <legend className="text-[12px] text-cc-muted">{f.title}{f.required ? " *" : ""}</legend>
                <div className="flex flex-wrap gap-2">
                  {f.options.map((o) => (
                    <label key={String(o.value)} className="flex items-center gap-1.5 text-[13px]">
                      <input type="radio" name={id} checked={values[f.name] === o.value} onChange={() => setValues((v) => ({ ...v, [f.name]: o.value }))} />
                      {o.label}
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          }
          if (f.type === "boolean") {
            return (
              <label key={f.name} className="flex items-center gap-2 text-[13px]">
                <input type="checkbox" checked={values[f.name] === true} onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.checked }))} />
                {f.title}
              </label>
            );
          }
          return (
            <div key={f.name}>
              <label htmlFor={id} className="block text-[12px] text-cc-muted">{f.title}{f.required ? " *" : ""}</label>
              <input
                id={id}
                type={f.type === "number" || f.type === "integer" ? "number" : "text"}
                value={String(values[f.name] ?? "")}
                onChange={(e) => setValues((v) => ({ ...v, [f.name]: f.type === "number" || f.type === "integer" ? Number(e.target.value) : e.target.value }))}
                className="mt-0.5 w-full px-2 py-1.5 rounded-md bg-cc-input-bg border border-cc-border text-base sm:text-sm"
              />
            </div>
          );
        })
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!single && (
          <button
            type="button"
            disabled={missing}
            onClick={() => answer("accept", request.mode === "form" ? values : undefined)}
            className="px-3 py-1.5 rounded-lg text-[13px] font-medium bg-cc-primary text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
          >
            {request.mode === "url" ? "Done" : "Send"}
          </button>
        )}
        <button type="button" onClick={() => answer("decline")} className="px-3 py-1.5 rounded-lg text-[13px] text-cc-muted hover:bg-cc-hover cursor-pointer">
          Decline
        </button>
        {until && <span className="text-[11px] text-cc-muted">Declined automatically at {until} if nobody answers.</span>}
      </div>
    </section>
  );
}
