import { useCallback, useEffect, useId, useState } from "react";
import { api, type CodexCliView } from "../api.js";

const BUTTON = "px-3 py-1.5 text-xs font-medium rounded-lg bg-cc-hover hover:bg-cc-active text-cc-fg disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed";

function when(ms: number | undefined): string {
  return ms ? new Date(ms).toLocaleString() : "";
}

/** One group of methods the installed CLI offers and Companion does not use yet. */
function NewsGroup({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <p className="text-[11px] text-cc-muted">{title} ({items.length})</p>
      <ul className="mt-0.5 flex flex-wrap gap-1">
        {items.map((m) => (
          <li key={m} className="px-1.5 py-0.5 rounded bg-cc-bg border border-cc-border text-[11px] font-mono-code">{m}</li>
        ))}
      </ul>
    </div>
  );
}

/**
 * Settings → Updates → Codex CLI: the installed and latest version, the daily
 * auto-update switch, "Check now" / "Update now", the last update, and what
 * the installed CLI offers that Companion was not built against (new
 * notifications and requests: candidates for new Companion features).
 */
export function CodexCliSettings() {
  const [view, setView] = useState<CodexCliView | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toggleId = useId();

  useEffect(() => {
    api.getCodexCli().then(setView).catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const act = useCallback(async (fn: () => Promise<CodexCliView>) => {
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

  if (!view) {
    return <div className="space-y-2">{error ? <p role="alert" className="text-xs text-cc-error">{error}</p> : <p className="text-xs text-cc-muted">Loading…</p>}</div>;
  }

  const news = view.news;
  const newsCount = news ? news.notifications.length + news.requests.length + news.clientRequests.length : 0;
  return (
    <div role="group" aria-label="Codex CLI" className="space-y-2 pt-3 border-t border-cc-separator">
      <p className="text-sm font-medium">Codex CLI</p>
      <p className="text-xs text-cc-muted">
        Companion runs the Codex CLI without its terminal UI, so it never updates itself, and Codex only offers the models its version
        supports. Companion checks every day and updates it (new sessions use the new version; running ones keep theirs). If the new
        version does not start with Companion, it goes back to the previous one.
      </p>
      <p className="text-xs">
        Installed: <span className="font-mono-code">{view.installed ?? "not found"}</span>
        {view.latest && <> · latest: <span className="font-mono-code">{view.latest}</span></>}
        {view.lastCheck && <span className="text-cc-muted"> · checked {when(view.lastCheck.at)}</span>}
      </p>
      {view.lastCheck?.error && <p className="text-xs text-cc-warning">Last check failed: {view.lastCheck.error}</p>}
      <div className="flex items-center gap-2">
        <input
          id={toggleId}
          type="checkbox"
          checked={view.autoUpdate}
          disabled={busy || !view.canUpdate}
          onChange={(e) => void act(() => api.setCodexAutoUpdate(e.target.checked))}
        />
        <label htmlFor={toggleId} className="text-xs">Update the Codex CLI automatically</label>
      </div>
      {!view.canUpdate && view.installed && (
        <p className="text-xs text-cc-muted">
          This install is not the standalone one, so Companion cannot update it: run <code className="font-mono-code">{view.manualCommand}</code>.
        </p>
      )}
      <div className="flex gap-2">
        <button type="button" className={BUTTON} disabled={busy || view.checking || view.updating} onClick={() => void act(() => api.checkCodexCli())}>
          {view.checking ? "Checking…" : "Check now"}
        </button>
        {view.canUpdate && view.updateAvailable && (
          <button type="button" className={BUTTON} disabled={busy || view.updating} onClick={() => void act(() => api.updateCodexCli())}>
            {view.updating || busy ? "Updating…" : `Update to ${view.latest}`}
          </button>
        )}
      </div>
      {view.lastUpdate && (
        <p className={`text-xs ${view.lastUpdate.ok ? "text-cc-muted" : "text-cc-error"}`}>
          {view.lastUpdate.ok
            ? `Updated ${view.lastUpdate.from ?? "?"} → ${view.lastUpdate.to ?? "?"} on ${when(view.lastUpdate.at)}.${view.lastUpdate.error ? ` Its start check failed: ${view.lastUpdate.error}` : ""}`
            : view.lastUpdate.refused
              ? `${view.lastUpdate.refused} did not start with Companion on ${when(view.lastUpdate.at)}: it went back to ${view.lastUpdate.to ?? "?"}. Codex said: ${view.lastUpdate.error ?? "nothing"}`
              : `Update failed on ${when(view.lastUpdate.at)}: ${view.lastUpdate.error ?? "unknown error"}`}
        </p>
      )}
      {error && <p role="alert" className="text-xs text-cc-error whitespace-pre-wrap">{error}</p>}
      {news && (
        <details className="space-y-1">
          <summary className="cursor-pointer text-xs">
            {newsCount
              ? `New in Codex ${news.version} since ${news.since}, the version Companion was built against (${newsCount})`
              : `Nothing new in Codex ${news.version} since ${news.since}, the version Companion was built against`}
          </summary>
          <div className="space-y-1.5 pt-1">
            <NewsGroup title="Requests Companion could send" items={news.clientRequests} />
            <NewsGroup title="Notifications Codex sends" items={news.notifications} />
            <NewsGroup title="Requests Codex sends (they need an answer)" items={news.requests} />
          </div>
        </details>
      )}
    </div>
  );
}
