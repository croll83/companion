// @vitest-environment jsdom
/**
 * "Quote" on a passage selected in an assistant answer: it appears only for a
 * selection inside a message marked data-quote-source (not in the user's own
 * messages or elsewhere), a click queues the passage for the session's
 * composer (store.quoteDrafts) and clears the selection, and it outlives a
 * collapsed selection briefly, because on a phone the tap on the button can
 * clear the selection before the click arrives. The store is the real one.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { QuoteSelectionButton } from "./QuoteSelectionButton.js";
import { useStore } from "../store.js";

function Page() {
  return (
    <div>
      <div data-quote-source="">
        <p data-testid="answer">The service listens on port 3456.</p>
      </div>
      <p data-testid="mine">My own message</p>
      <QuoteSelectionButton sessionId="s1" />
    </div>
  );
}

/** Select the text of an element, as a user dragging over it would. */
function select(el: HTMLElement) {
  const range = document.createRange();
  range.selectNodeContents(el);
  // jsdom has no layout: give the range a place on screen.
  range.getBoundingClientRect = () => ({ top: 100, bottom: 120, left: 50, right: 250, width: 200, height: 20, x: 50, y: 100, toJSON: () => ({}) });
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
  act(() => { document.dispatchEvent(new Event("selectionchange")); });
}

function clearSelection() {
  window.getSelection()!.removeAllRanges();
  act(() => { document.dispatchEvent(new Event("selectionchange")); });
}

beforeEach(() => {
  useStore.setState({ quoteDrafts: new Map() } as never);
  window.getSelection()?.removeAllRanges();
});
afterEach(() => vi.useRealTimers());

describe("QuoteSelectionButton", () => {
  it("renders nothing without a selection", () => {
    render(<Page />);
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("shows Quote under a passage selected in an answer and queues it on click", () => {
    render(<Page />);
    select(screen.getByTestId("answer"));
    const button = screen.getByRole("button", { name: "Quote" });
    expect(button).toHaveStyle({ top: "128px" });
    fireEvent.click(button);
    expect(useStore.getState().quoteDrafts.get("s1")).toEqual(["The service listens on port 3456."]);
    expect(window.getSelection()!.toString()).toBe("");
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("queues several passages for the same reply", () => {
    render(<Page />);
    select(screen.getByTestId("answer"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    select(screen.getByTestId("answer"));
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(useStore.getState().quoteDrafts.get("s1")).toHaveLength(2);
  });

  it("ignores a selection outside the answers", () => {
    render(<Page />);
    select(screen.getByTestId("mine"));
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("goes above the selection near the bottom of the screen", () => {
    render(<Page />);
    const el = screen.getByTestId("answer");
    const range = document.createRange();
    range.selectNodeContents(el);
    range.getBoundingClientRect = () => ({ top: window.innerHeight - 30, bottom: window.innerHeight - 10, left: 0, right: 10, width: 10, height: 20, x: 0, y: 0, toJSON: () => ({}) });
    window.getSelection()!.addRange(range);
    act(() => { document.dispatchEvent(new Event("selectionchange")); });
    expect(screen.getByRole("button", { name: "Quote" })).toHaveStyle({ top: `${window.innerHeight - 70}px`, left: "8px" });
  });

  it("still quotes when the tap cleared the selection just before the click", () => {
    vi.useFakeTimers();
    render(<Page />);
    select(screen.getByTestId("answer"));
    clearSelection();
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(useStore.getState().quoteDrafts.get("s1")).toEqual(["The service listens on port 3456."]);
  });

  it("goes away a moment after the selection does", () => {
    vi.useFakeTimers();
    render(<Page />);
    select(screen.getByTestId("answer"));
    clearSelection();
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("passes axe accessibility scan", async () => {
    const { axe } = await import("vitest-axe");
    const { container } = render(<Page />);
    select(screen.getByTestId("answer"));
    expect(await axe(container)).toHaveNoViolations();
  });
});
