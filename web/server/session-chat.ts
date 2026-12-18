/**
 * Text views of a session's history shared by the channels that are not the
 * web UI (the phone, the router MCP): only what a person would read, never
 * tool arguments, reasoning, attachments or subagent messages.
 */
import type { BrowserIncomingMessage } from "./session-types.js";

// Avoid sending link targets and code blocks to the lock screen. Keep emoji intact.
export function notificationParagraph(reply: string): string {
  const lines: string[] = [];
  for (const raw of reply.split(/\r?\n/)) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) break;
    if (!line && lines.length) break;
    const clean = line.replace(/^(?:#{1,6}\s+|>\s+|[-*]\s+)+/, "")
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
      .replace(/(\*\*|__|`)(.+?)\1/g, "$2").replace(/\s+/g, " ");
    if (clean) lines.push(clean);
  }
  const text = lines.join(" ");
  let length = 0;
  for (const { index } of new Intl.Segmenter().segment(text)) {
    if (++length > 500) {
      const prefix = text.slice(0, index);
      const space = prefix.lastIndexOf(" ");
      return (space > index * 0.8 ? prefix.slice(0, space) : prefix) + "…";
    }
  }
  return text;
}

export function chatText(entry: BrowserIncomingMessage): string {
  if (entry.type === "user_message") return entry.content.trim();
  if (entry.type !== "assistant" || entry.parent_tool_use_id) return "";
  return entry.message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n").trim();
}
