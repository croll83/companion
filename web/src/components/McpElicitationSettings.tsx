import { useId, useState } from "react";
import { api, type DomainSummary, type McpElicitationChoice } from "../api.js";

type Field = keyof McpElicitationChoice;

const LABELS = {
  interactive: { approve: "Approve automatically", ask: "Ask me" },
  agent: { accept: "Accept everything", reject: "Reject everything" },
} as const;
const DEFAULTS = { interactive: "approve", agent: "accept" } as const;

/**
 * "When the server asks": what sessions of the domain answer when this MCP
 * server asks something during a tool call (an MCP elicitation, e.g. Google
 * Drive's "allow reading a file of an external owner?"). Interactive
 * sessions approve automatically (default) or show the question; unattended
 * agent runs accept (default) or reject, never asking. A domain's choice
 * overrides GLOBAL's; "As in GLOBAL" removes it. Saved at once.
 */
export function McpElicitationSettings({
  domain,
  global,
  server,
  onSaved,
}: {
  domain: DomainSummary;
  /** GLOBAL's summary (its choices are the domain's defaults); undefined when this is GLOBAL. */
  global?: DomainSummary;
  server: string;
  onSaved: () => void;
}) {
  const ids = { interactive: useId(), agent: useId() };
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const own = domain.mcpElicitation?.[server] ?? {};
  const inherited = global?.mcpElicitation?.[server] ?? {};
  const isGlobal = !global;

  const save = async (field: Field, value: string) => {
    setSaving(true);
    setError("");
    try {
      await api.updateDomain(domain.slug, { mcpElicitation: { [server]: { [field]: value === "" ? null : value } } });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setSaving(false);
    }
  };

  const select = (field: Field, title: string) => {
    const fallback = (inherited[field] ?? DEFAULTS[field]) as keyof (typeof LABELS)[typeof field];
    const options = Object.entries(LABELS[field]) as [string, string][];
    return (
      <div>
        <label htmlFor={ids[field]} className="block text-cc-muted">{title}</label>
        <select
          id={ids[field]}
          value={own[field] ?? ""}
          disabled={saving}
          onChange={(e) => void save(field, e.target.value)}
          className="mt-0.5 w-full px-2 py-1.5 rounded-md bg-cc-input-bg border border-cc-border text-[12px] focus:outline-none focus:ring-1 focus:ring-cc-primary"
        >
          <option value="">
            {isGlobal ? `Default (${(LABELS[field] as Record<string, string>)[fallback]})` : `As in GLOBAL (${(LABELS[field] as Record<string, string>)[fallback]})`}
          </option>
          {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </div>
    );
  };

  return (
    <div role="group" aria-label={`When ${server} asks`} className="space-y-1.5">
      <p className="text-cc-muted">
        When the server asks something during a tool call (e.g. Google's "allow reading a file of an external owner?"):
      </p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {select("interactive", "Sessions you use")}
        {select("agent", "Unattended agent runs")}
      </div>
      <p className="text-[10px] text-cc-muted">
        "Ask me" shows the question in the session; with no answer in 5 minutes it is declined and the session goes on. Agent runs never ask.
      </p>
      {error && <p role="alert" className="text-cc-error">{error}</p>}
    </div>
  );
}
