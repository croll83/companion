import { describe, expect, it } from "vitest";
import { chatText, notificationParagraph } from "./session-chat.js";
import type { BrowserIncomingMessage } from "./session-types.js";

/**
 * The text views shared by the phone notifications and the router MCP:
 * notificationParagraph keeps only the first readable paragraph of a reply
 * (no markdown syntax, link targets or code), chatText keeps only what a
 * person reads in a history entry (no tools, reasoning or subagent text).
 */

describe("notificationParagraph", () => {
  // A lock screen shows plain text: headings, quotes, bullets, emphasis and
  // inline code lose their markers, links and images keep only their label.
  it("strips markdown markers and link targets", () => {
    expect(notificationParagraph("# Done **all** set")).toBe("Done all set");
    expect(notificationParagraph("> - quoted `code` and __bold__")).toBe("quoted code and bold");
    expect(notificationParagraph("See [the PR](https://example.com/pr/1) and ![shot](img.png)")).toBe("See the PR and shot");
  });

  // Only the first paragraph is kept: its lines are joined with one space,
  // and leading blank lines do not end it.
  it("keeps the first paragraph, joining its lines", () => {
    expect(notificationParagraph("\n\nfirst line\r\n  second   line\n\nnext paragraph")).toBe("first line second line");
  });

  // A code block is never sent to the lock screen, even mid-paragraph.
  it("stops at a code fence", () => {
    expect(notificationParagraph("Run this:\n```bash\nrm -rf /\n```")).toBe("Run this:");
    expect(notificationParagraph("~~~\ncode only\n~~~")).toBe("");
  });

  // Emoji are counted as one grapheme each and kept intact.
  it("keeps emoji intact", () => {
    expect(notificationParagraph("All green 👍🏽 ✅")).toBe("All green 👍🏽 ✅");
  });

  // Up to 500 graphemes pass unchanged.
  it("does not cut a paragraph of 500 graphemes", () => {
    const text = "a".repeat(500);
    expect(notificationParagraph(text)).toBe(text);
  });

  // Longer text is cut at the last space when that keeps most of it,
  // with an ellipsis, so words are not split.
  it("cuts long text at a word boundary", () => {
    const text = `${"word ".repeat(120)}end`;
    const out = notificationParagraph(text);
    expect(out.endsWith("word…")).toBe(true);
    expect(out.length).toBeLessThanOrEqual(501);
    expect(out.slice(0, -1).endsWith(" ")).toBe(false);
  });

  // With no space in the last fifth (one long token), the cut is hard at 500
  // graphemes, and a multi-unit emoji is not split in half.
  it("cuts hard when there is no late space, without splitting emoji", () => {
    expect(notificationParagraph("x".repeat(600))).toBe(`${"x".repeat(500)}…`);
    const emoji = "👍🏽".repeat(600);
    expect(notificationParagraph(emoji)).toBe(`${"👍🏽".repeat(500)}…`);
  });
});

describe("chatText", () => {
  // A user message is its trimmed text.
  it("returns the trimmed text of a user message", () => {
    expect(chatText({ type: "user_message", content: "  hello  ", timestamp: 1 } as BrowserIncomingMessage)).toBe("hello");
  });

  // An assistant message keeps only its text blocks (tool calls and
  // thinking are not something a person reads), joined by newlines.
  it("keeps only the text blocks of a top-level assistant message", () => {
    const entry = {
      type: "assistant",
      parent_tool_use_id: null,
      message: {
        content: [
          { type: "thinking", thinking: "secret reasoning" },
          { type: "text", text: " first " },
          { type: "tool_use", id: "t1", name: "Bash", input: { command: "ls" } },
          { type: "text", text: "second " },
        ],
      },
    } as unknown as BrowserIncomingMessage;
    expect(chatText(entry)).toBe("first \nsecond");
  });

  // Subagent output (an assistant message under a tool call) and every
  // other entry type are not part of the chat a person reads.
  it("returns empty text for subagent messages and other entries", () => {
    const sub = {
      type: "assistant",
      parent_tool_use_id: "task-1",
      message: { content: [{ type: "text", text: "inner" }] },
    } as unknown as BrowserIncomingMessage;
    expect(chatText(sub)).toBe("");
    expect(chatText({ type: "result", data: {} } as unknown as BrowserIncomingMessage)).toBe("");
  });
});
