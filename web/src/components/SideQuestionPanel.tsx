import { useStore } from "../store.js";
import type { SideQuestion } from "../store/chat-slice.js";
import { MarkdownContent } from "./MessageBubble.js";

const EMPTY: SideQuestion[] = [];

/** The prefix that turns a message into a side question, as in Claude Code. */
export const SIDE_QUESTION_PREFIX = "/btw ";

/** The question of a "/btw ..." message, or null for an ordinary message. */
export function sideQuestionText(text: string): string | null {
  const m = /^\/btw(?:\s+|$)([\s\S]*)$/i.exec(text.trim());
  if (!m) return null;
  return m[1].trim();
}

/**
 * Side questions of a session ("/btw ..."), above the composer: each question
 * with its answer (streamed for Codex), "Thinking…" while it comes, or the
 * reason there is none. They never enter the conversation and do not stop the
 * agent; "Close" clears them.
 */
export function SideQuestionPanel({ sessionId }: { sessionId: string }) {
  const questions = useStore((s) => s.sideQuestions.get(sessionId)) ?? EMPTY;
  const clear = useStore((s) => s.clearSideQuestions);
  if (questions.length === 0) return null;
  return (
    <section aria-label="Side questions" className="mx-2 sm:mx-0 mb-2 rounded-xl border border-cc-border bg-cc-card/80 max-h-[45vh] overflow-y-auto">
      <div className="sticky top-0 flex items-center justify-between px-3 py-1.5 bg-cc-card border-b border-cc-border">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-cc-muted">Side questions · not in the conversation</span>
        <button type="button" onClick={() => clear(sessionId)} className="text-[12px] text-cc-muted hover:text-cc-fg cursor-pointer">
          Close
        </button>
      </div>
      <ol className="divide-y divide-cc-border">
        {questions.map((q) => (
          <li key={q.id} className="px-3 py-2 space-y-1">
            <p className="text-[12px] text-cc-muted"><span className="font-semibold">btw:</span> {q.question}</p>
            {q.status === "error" ? (
              <p role="alert" className="text-[12px] text-cc-error">{q.error}</p>
            ) : q.answer ? (
              <MarkdownContent text={q.answer} showCursor={q.status === "pending"} />
            ) : (
              <p role="status" className="text-[12px] text-cc-muted animate-pulse">Thinking…</p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
