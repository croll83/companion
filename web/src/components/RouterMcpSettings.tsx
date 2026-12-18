import { useCallback, useEffect, useId, useState } from "react";
import { api, type RouterMcpView } from "../api.js";

const BUTTON = "px-3 py-1.5 text-xs font-medium rounded-lg bg-cc-hover hover:bg-cc-active text-cc-fg disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed";

const MODES: { value: RouterMcpView["mode"]; label: string; hint: string }[] = [
  { value: "off", label: "Off", hint: "The endpoint refuses every call." },
  { value: "read", label: "Read only", hint: "List domains and sessions, read chats and answers." },
  {
    value: "full",
    label: "Full",
    hint: "Also send messages, create sessions and stop turns. Sessions run tools without asking, so this lets the caller run commands on this host. Never deletes or archives.",
  },
];

/** MCP client config for the caller, with the token left as a secret reference. */
function clientSnippet(url: string): string {
  return [
    "mcp_servers:",
    "  companion:",
    `    url: ${url}`,
    "    headers:",
    '      Authorization: "Bearer ${COMPANION_ROUTER_TOKEN}"',
    "    timeout: 300",
  ].join("\n");
}

/**
 * Settings → Router MCP: the MCP endpoint an assistant on the tailnet uses
 * to route work to sessions (server/router-mcp/). Its mode, its address,
 * its own token (shown on request, copied, regenerated) and a client config.
 */
export function RouterMcpSettings() {
  const [view, setView] = useState<RouterMcpView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showToken, setShowToken] = useState(false);
  const [confirmRegenerate, setConfirmRegenerate] = useState(false);
  const [copied, setCopied] = useState("");
  const [caller, setCaller] = useState("");
  const groupName = useId();
  const callerId = useId();

  useEffect(() => {
    api
      .getRouterMcp()
      .then((v) => {
        setView(v);
        setCaller(v.caller);
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const act = useCallback(async (fn: () => Promise<RouterMcpView>) => {
    setBusy(true);
    setError("");
    try {
      setView(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, []);

  const copy = useCallback((what: string, text: string) => {
    navigator.clipboard?.writeText(text).then(
      () => {
        setCopied(what);
        setTimeout(() => setCopied(""), 1500);
      },
      () => setError("Copy failed: select the text and copy it by hand"),
    );
  }, []);

  if (!view) {
    return error ? <p role="alert" className="text-xs text-cc-error">{error}</p> : <p className="text-xs text-cc-muted">Loading…</p>;
  }

  return (
    <div className="space-y-4">
      <p className="text-xs text-cc-muted">
        An MCP server over HTTP that lets an assistant on your tailnet (for example a voice assistant) find sessions, send them
        messages, read their answers and create new ones. Forwarded messages are marked with the caller&apos;s name. It answers only
        on loopback and the tailnet, always with its own token: the main token is never needed and never accepted.
      </p>

      <fieldset className="space-y-1.5">
        <legend className="text-xs font-medium mb-1">Access</legend>
        {MODES.map((m) => (
          <label key={m.value} className="flex items-start gap-2 text-xs">
            <input
              type="radio"
              name={groupName}
              value={m.value}
              checked={view.mode === m.value}
              disabled={busy}
              onChange={() => void act(() => api.setRouterMcp({ mode: m.value }))}
            />
            <span>
              <span className="font-medium">{m.label}</span> <span className="text-cc-muted">{m.hint}</span>
            </span>
          </label>
        ))}
      </fieldset>

      <div className="space-y-1">
        <label htmlFor={callerId} className="block text-xs font-medium">
          Caller name
        </label>
        <div className="flex items-center gap-2">
          <input
            id={callerId}
            type="text"
            maxLength={40}
            value={caller}
            onChange={(e) => setCaller(e.target.value)}
            className="px-2 py-1.5 text-xs bg-cc-bg rounded-lg border border-cc-border text-cc-fg focus:outline-none focus:ring-1 focus:ring-cc-primary"
          />
          <button
            type="button"
            className={BUTTON}
            aria-label="Save caller name"
            disabled={busy || !caller.trim() || caller.trim() === view.caller}
            onClick={() => void act(() => api.setRouterMcp({ caller: caller.trim() }))}
          >
            Save
          </button>
        </div>
        <p className="text-[11px] text-cc-muted">Forwarded messages start with &quot;[message from {view.caller}, sent to this session through the Companion router]&quot;.</p>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium">Address</p>
        <div className="flex items-center gap-2">
          <code className="text-xs font-mono-code break-all">{view.url}</code>
          <button type="button" className={BUTTON} aria-label={copied === "url" ? "Copied router address" : "Copy router address"} onClick={() => copy("url", view.url)}>
            {copied === "url" ? "Copied" : "Copy"}
          </button>
        </div>
      </div>

      <div className="space-y-1">
        <p className="text-xs font-medium">Token</p>
        <div className="flex flex-wrap items-center gap-2">
          <code className="text-xs font-mono-code break-all" aria-label="Router token">
            {showToken ? view.token : "•".repeat(24)}
          </code>
          <button type="button" className={BUTTON} aria-label={showToken ? "Hide router token" : "Show router token"} onClick={() => setShowToken((v) => !v)}>
            {showToken ? "Hide" : "Show"}
          </button>
          <button type="button" className={BUTTON} aria-label={copied === "token" ? "Copied router token" : "Copy router token"} onClick={() => copy("token", view.token)}>
            {copied === "token" ? "Copied" : "Copy"}
          </button>
          {confirmRegenerate ? (
            <>
              <button
                type="button"
                className={BUTTON}
                disabled={busy}
                onClick={() => {
                  setConfirmRegenerate(false);
                  void act(() => api.regenerateRouterMcpToken());
                }}
              >
                Confirm: the old token stops working
              </button>
              <button type="button" className={BUTTON} onClick={() => setConfirmRegenerate(false)}>
                Cancel
              </button>
            </>
          ) : (
            <button type="button" className={BUTTON} aria-label="Regenerate router token" disabled={busy} onClick={() => setConfirmRegenerate(true)}>
              Regenerate
            </button>
          )}
        </div>
      </div>

      <details className="space-y-1">
        <summary className="cursor-pointer text-xs">Client configuration (Hermes style)</summary>
        <pre className="text-[11px] font-mono-code bg-cc-bg border border-cc-border rounded-lg p-2 overflow-x-auto">{clientSnippet(view.url)}</pre>
        <p className="text-[11px] text-cc-muted">Store the token as the secret COMPANION_ROUTER_TOKEN of the one profile that should use it.</p>
      </details>

      {error && <p role="alert" className="text-xs text-cc-error whitespace-pre-wrap">{error}</p>}
    </div>
  );
}
