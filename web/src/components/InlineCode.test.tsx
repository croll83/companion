// @vitest-environment jsdom
/**
 * Inline code in the chat (paths, addresses, commands) copies itself on a
 * click or tap, like in Telegram, with a short "Copied" state; also from the
 * keyboard. It does not copy when it is the text of a link (the link opens)
 * or when the click ends a text selection (the user is selecting, maybe to
 * quote). Code blocks keep their own Copy button. Real react-markdown.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";

vi.mock("../api.js", () => ({ api: { getFileBlob: vi.fn() } }));

import { MarkdownContent } from "./MessageBubble.js";

const writeText = vi.fn();
const originalClipboard = Object.getOwnPropertyDescriptor(window.navigator, "clipboard");

beforeEach(() => {
  writeText.mockReset().mockResolvedValue(undefined);
  Object.defineProperty(window.navigator, "clipboard", { configurable: true, value: { writeText } });
  window.getSelection()?.removeAllRanges();
});
afterEach(() => {
  vi.useRealTimers();
  if (originalClipboard) Object.defineProperty(window.navigator, "clipboard", originalClipboard);
});

describe("inline code", () => {
  it("copies its text on click and shows Copied for a moment", async () => {
    vi.useFakeTimers();
    render(<MarkdownContent text="Logs are in `~/.companion/logs/companion.log`." />);
    const code = screen.getByRole("button", { name: "~/.companion/logs/companion.log" });
    await act(async () => { fireEvent.click(code); });
    expect(writeText).toHaveBeenCalledWith("~/.companion/logs/companion.log");
    expect(code).toHaveAttribute("data-copied", "true");
    expect(code).toHaveAttribute("title", "Copied");
    act(() => { vi.advanceTimersByTime(1600); });
    expect(code).not.toHaveAttribute("data-copied");
  });

  it("copies from the keyboard", async () => {
    render(<MarkdownContent text="Run `bun run build` first." />);
    const code = screen.getByRole("button", { name: "bun run build" });
    await act(async () => { fireEvent.keyDown(code, { key: "Enter" }); });
    await act(async () => { fireEvent.keyDown(code, { key: " " }); });
    await act(async () => { fireEvent.keyDown(code, { key: "a" }); });
    expect(writeText).toHaveBeenCalledTimes(2);
  });

  it("lets a link open instead of copying", async () => {
    render(<MarkdownContent text="See [`docs`](https://example.com/docs)." />);
    const code = screen.getByText("docs");
    expect(code.tagName).toBe("CODE");
    // Not a button inside the link: one control, the link.
    expect(screen.queryByRole("button", { name: "docs" })).toBeNull();
    await act(async () => { fireEvent.click(code); });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("does not copy when the click ends a text selection", async () => {
    render(<MarkdownContent text="The command is `git status` here." />);
    const code = screen.getByRole("button", { name: "git status" });
    const range = document.createRange();
    range.selectNodeContents(code);
    window.getSelection()!.addRange(range);
    await act(async () => { fireEvent.click(code); });
    expect(writeText).not.toHaveBeenCalled();
  });

  it("leaves code blocks to their Copy code button", () => {
    render(<MarkdownContent text={"```bash\necho hi\n```"} />);
    expect(screen.getByRole("button", { name: "Copy code" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "echo hi" })).toBeNull();
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<MarkdownContent text="Open `/home/u/a.md` or run `ls -la`, see [`docs`](https://example.com)." />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
