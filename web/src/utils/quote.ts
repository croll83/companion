/**
 * Quotes of the assistant's answers in the composer: a passage picked with
 * "Quote" becomes a Markdown blockquote, so the sent message shows it apart
 * from the user's own words, and the composer can tell the two apart.
 */

/** The passage as a Markdown blockquote ("> " on every line). */
export function formatQuote(passage: string): string {
  const text = passage.replace(/\r\n?/g, "\n").trim();
  if (!text) return "";
  return text
    .replace(/\n{3,}/g, "\n\n")
    .split("\n")
    .map((line) => (line.trim() ? `> ${line}` : ">"))
    .join("\n");
}

/**
 * The draft with the quotes added at its end, each followed by an empty line
 * for the comment: quote, comment, quote, comment.
 */
export function appendQuotes(draft: string, passages: string[]): string {
  let text = draft;
  for (const passage of passages) {
    const quote = formatQuote(passage);
    if (!quote) continue;
    const gap = !text.trim() ? "" : text.endsWith("\n\n") ? "" : text.endsWith("\n") ? "\n" : "\n\n";
    text = `${text.trim() ? text : ""}${gap}${quote}\n\n`;
  }
  return text;
}

/** Whether a line of the draft belongs to a quote. */
export function isQuoteLine(line: string): boolean {
  return /^\s{0,3}>/.test(line);
}
