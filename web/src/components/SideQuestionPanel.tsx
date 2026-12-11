import { useEffect, useId, useRef, useState } from "react";
import { useStore } from "../store.js";
import type { SideQuestion } from "../store/chat-slice.js";
import { MarkdownContent } from "./MessageBubble.js";

const EMPTY: SideQuestion[] = [];

/**
 * The question of a "/btw ..." message (a shortcut, as in Claude Code: the
 * panel has its own field), or null for an ordinary message.
 */
export function sideQuestionText(text: string): string | null {
  const m = /^\/btw(?:\s+|$)([\s\S]*)$/i.exec(text.trim());
  if (!m) return null;
  return m[1].trim();
}

/**
 * Side questions of a session, above the composer, apart from the
 * conversation: its own field ("Ask aside…"), each question with its answer
 * (streamed for Codex), "Thinking…" while it comes, or the reason there is
 * none. They never enter the conversation and do not stop the agent. Shown
 * while open (the btw button) or while it holds questions; "Close" clears
 * them and closes it.
 */
export function SideQuestionPanel({
  sessionId,
  open,
  canAsk,
  onAsk,
  onClose,
}: {
  sessionId: string;
  open: boolean;
  /** The session is connected: a question can go now. */
  canAsk: boolean;
  onAsk: (question: string) => void;
  onClose: () => void;
}) {
  const questions = useStore((s) => s.sideQuestions.get(sessionId)) ?? EMPTY;
  const clear = useStore((s) => s.clearSideQuestions);
  const [draft, setDraft] = useState("");
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const listEnd = useRef<HTMLLIElement>(null);

  useEffect(() => {
    if (open) inputRef.current?.focus();
  }, [open]);
  useEffect(() => {
    listEnd.current?.scrollIntoView?.({ block: "nearest" });
  }, [questions.length]);

  if (!open && questions.length === 0) return null;
  const ask = () => {
    const q = draft.trim();
    if (!q || !canAsk) return;
    onAsk(q);
    setDraft("");
  };
  return (
    <section aria-label="Side questions" className="mx-2 sm:mx-0 mb-2 rounded-xl border border-cc-primary/30 bg-cc-primary/5 flex flex-col max-h-[45vh]">
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-cc-primary/20 shrink-0">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-cc-primary">Side question · not in the chat</span>
        <button
          type="button"
          onClick={() => {
            clear(sessionId);
            onClose();
          }}
          className="text-[12px] text-cc-muted hover:text-cc-fg cursor-pointer"
        >
          Close
        </button>
      </div>
      {questions.length > 0 && (
        <ol className="divide-y divide-cc-border overflow-y-auto min-h-0">
          {questions.map((q, i) => (
            <li key={q.id} ref={i === questions.length - 1 ? listEnd : undefined} className="px-3 py-2 space-y-1">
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
      )}
      <form
        className="flex items-center gap-2 px-2 py-1.5 border-t border-cc-primary/20 shrink-0"
        onSubmit={(e) => {
          e.preventDefault();
          ask();
        }}
      >
        <label htmlFor={inputId} className="sr-only">Side question</label>
        <input
          id={inputId}
          ref={inputRef}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={canAsk ? "Ask aside…" : "The session is not running"}
          enterKeyHint="send"
          className="flex-1 min-w-0 px-2 py-1.5 rounded-md bg-cc-input-bg border border-cc-border text-base sm:text-sm text-cc-fg placeholder:text-cc-muted outline-none focus:ring-1 focus:ring-cc-primary"
        />
        <button
          type="submit"
          disabled={!draft.trim() || !canAsk}
          className="shrink-0 px-3 py-1.5 rounded-md text-[12px] font-medium bg-cc-primary text-white disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
        >
          Ask
        </button>
      </form>
    </section>
  );
}
