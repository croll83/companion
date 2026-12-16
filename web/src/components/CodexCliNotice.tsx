import { useCallback, useEffect, useState } from "react";
import { api, type CodexCliView } from "../api.js";

/** localStorage key holding the notice the user dismissed (kind + id). */
export const CODEX_CLI_NOTICE_KEY = "companion_codex_cli_notice_dismissed";
const POLL_INTERVAL_MS = 30 * 60_000;

interface Notice {
  id: string;
  tone: "info" | "warning";
  title: string;
  text: string;
}

/** What to tell the user about the Codex CLI, if anything. */
export function codexCliNotice(view: CodexCliView): Notice | null {
  const u = view.lastUpdate;
  if (u?.refused && view.installed === u.refused) {
    // Put back by hand (`codex update` in a terminal).
    return {
      id: `refused-installed:${u.at}`,
      tone: "warning",
      title: `Codex CLI ${u.refused} did not start with Companion`,
      text: `It is installed again, so Codex sessions may not start. Codex said: ${u.error ?? "nothing"}`,
    };
  }
  if (u?.refused && view.installed === u.to && (!view.latest || view.latest === u.refused)) {
    return {
      id: `refused:${u.at}`,
      tone: "warning",
      title: `Codex CLI ${u.refused} does not start with Companion`,
      text: `Companion went back to ${u.to ?? u.from ?? "the previous version"}: Codex sessions keep working. Codex said: ${u.error ?? "nothing"}`,
    };
  }
  if (u && !u.ok && !u.refused) {
    return { id: `failed:${u.at}`, tone: "warning", title: "Codex CLI update failed", text: `${u.error ?? "Unknown error"}. Run ${view.manualCommand} by hand.` };
  }
  if (view.updateAvailable && (!view.canUpdate || !view.autoUpdate)) {
    return {
      id: `available:${view.latest}`,
      tone: "warning",
      title: `Codex CLI ${view.latest} is available`,
      text: `Installed: ${view.installed}. New models only show up with a recent CLI. Run ${view.manualCommand}${view.canUpdate ? " or update it from Settings → Updates" : ""}.`,
    };
  }
  if (u && u.ok && u.to && u.to !== u.from) {
    const news = view.news && view.news.version === u.to ? view.news.notifications.length + view.news.requests.length + view.news.clientRequests.length : 0;
    return {
      id: `updated:${u.at}`,
      tone: u.error ? "warning" : "info",
      title: `Codex CLI updated to ${u.to}`,
      text: `${u.error ? `Its start check failed, so Codex sessions may not start: ${u.error} ` : ""}From ${u.from ?? "?"}. New Codex sessions use it; running ones keep their version until they restart.${news ? ` It offers ${news} new protocol methods Companion does not use yet (Settings → Updates).` : ""}`,
    };
  }
  return null;
}

function readDismissed(): string | null {
  try {
    return localStorage.getItem(CODEX_CLI_NOTICE_KEY);
  } catch {
    return null;
  }
}

/**
 * App-wide notice about the Codex CLI: updated automatically (info), an
 * update failed, or a newer version Companion will not install itself
 * (warning). Dismissed per notice; polled every 30 minutes.
 */
export function CodexCliNotice({ fetcher }: { fetcher?: () => Promise<CodexCliView> }) {
  const [view, setView] = useState<CodexCliView | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(readDismissed);

  const load = useCallback(async () => {
    try {
      setView(await (fetcher ?? api.getCodexCli)());
    } catch {
      /* no notice when the check is unavailable */
    }
  }, [fetcher]);

  useEffect(() => {
    void load();
    const t = setInterval(() => void load(), POLL_INTERVAL_MS);
    return () => clearInterval(t);
  }, [load]);

  const notice = view ? codexCliNotice(view) : null;
  if (!notice || notice.id === dismissed) return null;
  const dismiss = () => {
    try {
      localStorage.setItem(CODEX_CLI_NOTICE_KEY, notice.id);
    } catch {
      /* this view only */
    }
    setDismissed(notice.id);
  };
  const warning = notice.tone === "warning";
  return (
    <div
      role={warning ? "alert" : "status"}
      className={`px-4 py-2.5 border-b text-cc-fg ${warning ? "bg-cc-warning/10 border-cc-warning/30" : "bg-cc-primary/5 border-cc-border"}`}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs">
          <strong className="font-semibold">{notice.title}.</strong> <span className="text-cc-muted">{notice.text}</span>
        </p>
        <button type="button" onClick={dismiss} aria-label="Dismiss Codex CLI notice" className="text-cc-muted hover:text-cc-fg cursor-pointer shrink-0">
          ×
        </button>
      </div>
    </div>
  );
}
