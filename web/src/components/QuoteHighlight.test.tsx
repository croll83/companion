// @vitest-environment jsdom
/**
 * The colored copy of the draft under the composer's textarea: quoted lines
 * ("> ...") are marked, the user's own lines are plain text, the text is
 * the same character for character (or the caret would drift from it), and
 * it stays hidden from screen readers.
 */
import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QuoteHighlight } from "./QuoteHighlight.js";

describe("QuoteHighlight", () => {
  it("marks the quoted lines and keeps the text unchanged", () => {
    render(<QuoteHighlight text={"> port 3456\n>\n> second\n\nwhy this port?\n"} />);
    const mirror = screen.getByTestId("quote-highlight");
    expect(mirror).toHaveAttribute("aria-hidden", "true");
    const quoted = Array.from(mirror.querySelectorAll("[data-quote-line]")).map((n) => n.textContent);
    expect(quoted).toEqual(["> port 3456", ">", "> second"]);
    expect(mirror.textContent).toBe("> port 3456\n>\n> second\n\nwhy this port?\n​");
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<QuoteHighlight text={"> a\nb"} />);
    expect(await axe(container)).toHaveNoViolations();
  });
});
