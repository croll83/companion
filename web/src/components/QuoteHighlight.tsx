import { forwardRef } from "react";
import { isQuoteLine } from "../utils/quote.js";

/**
 * Text classes the composer's textarea and this mirror share. The mirror sits
 * exactly under the textarea and must wrap its lines in the same places, so
 * font, size, padding and wrapping have to match.
 */
export const DRAFT_TEXT_CLASS = "px-1 py-1.5 text-base sm:text-sm font-sans-ui";

/**
 * A copy of the draft drawn under the composer's (then transparent) textarea,
 * with the quoted lines ("> ...") in another color on a tinted background, so
 * the quotes stand apart from the user's own words while typing. A textarea
 * cannot style part of its text; only colors change here, never the size of
 * the text, or the caret would drift from the letters. Decorative: hidden
 * from screen readers, which read the textarea itself.
 */
export const QuoteHighlight = forwardRef<HTMLDivElement, { text: string }>(function QuoteHighlight({ text }, ref) {
  const lines = text.split("\n");
  return (
    <div
      ref={ref}
      aria-hidden="true"
      data-testid="quote-highlight"
      className={`absolute inset-0 pointer-events-none overflow-hidden whitespace-pre-wrap [overflow-wrap:break-word] [scrollbar-gutter:stable] text-cc-fg ${DRAFT_TEXT_CLASS}`}
    >
      {lines.map((line, i) => (
        <span key={i}>
          {isQuoteLine(line) ? <span data-quote-line="" className="rounded-sm bg-cc-primary/10 text-cc-primary">{line}</span> : line}
          {i < lines.length - 1 ? "\n" : "​"}
        </span>
      ))}
    </div>
  );
});
