// @vitest-environment jsdom
/**
 * "Quote" on a passage selected in an assistant answer:
 *  - it appears only for a selection inside a message marked
 *    data-quote-source (not in the user's own messages or elsewhere), once
 *    the selection has stopped changing for a moment;
 *  - while a mouse drag is selecting it stays hidden (shown under the
 *    selection it sat in the drag's path, and the drag selected the button
 *    itself); it appears when the mouse button is released;
 *  - a click queues the passage for the session's composer
 *    (store.quoteDrafts) and clears the selection;
 *  - it outlives a collapsed selection briefly, because on a phone the tap on
 *    the button can clear the selection before the click arrives;
 *  - it follows the selection when the chat scrolls.
 * The store is the real one; timers are fake.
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

type Box = { top: number; bottom: number; left: number; width: number };
const box = ({ top, bottom, left, width }: Box) =>
  ({ top, bottom, left, right: left + width, width, height: bottom - top, x: left, y: top, toJSON: () => ({}) }) as DOMRect;

/** Select the text of an element, as a user would; jsdom has no layout, so the range gets a place on screen. */
function selectOnly(el: HTMLElement, where: Box = { top: 100, bottom: 120, left: 50, width: 200 }) {
  const range = document.createRange();
  range.selectNodeContents(el);
  range.getBoundingClientRect = () => box(where);
  const sel = window.getSelection()!;
  sel.removeAllRanges();
  sel.addRange(range);
  act(() => { document.dispatchEvent(new Event("selectionchange")); });
  return range;
}

/** Select and wait for the selection to settle. */
function select(el: HTMLElement, where?: Box) {
  const range = selectOnly(el, where);
  act(() => { vi.advanceTimersByTime(300); });
  return range;
}

function clearSelection() {
  window.getSelection()!.removeAllRanges();
  act(() => { document.dispatchEvent(new Event("selectionchange")); });
}

function pointer(type: "pointerdown" | "pointerup", init: { pointerType: string; button?: number }) {
  const event = new Event(type, { bubbles: true });
  Object.assign(event, { button: 0, ...init });
  act(() => { document.dispatchEvent(event); });
}

beforeEach(() => {
  vi.useFakeTimers();
  useStore.setState({ quoteDrafts: new Map() } as never);
  window.getSelection()?.removeAllRanges();
});
afterEach(() => vi.useRealTimers());

describe("QuoteSelectionButton", () => {
  it("renders nothing without a selection", () => {
    render(<Page />);
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("shows Quote under a settled selection in an answer and queues it on click", () => {
    render(<Page />);
    selectOnly(screen.getByTestId("answer"));
    // Still changing: not yet.
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
    act(() => { vi.advanceTimersByTime(300); });
    const button = screen.getByRole("button", { name: "Quote" });
    expect(button).toHaveStyle({ top: "128px" });
    // Its label can never join a selection.
    expect(button.className).toContain("select-none");
    fireEvent.click(button);
    expect(useStore.getState().quoteDrafts.get("s1")).toEqual(["The service listens on port 3456."]);
    expect(window.getSelection()!.toString()).toBe("");
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
  });

  it("stays hidden while a mouse drag selects and appears on release", () => {
    render(<Page />);
    pointer("pointerdown", { pointerType: "mouse" });
    select(screen.getByTestId("answer"));
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
    pointer("pointerup", { pointerType: "mouse" });
    expect(screen.getByRole("button", { name: "Quote" })).toBeInTheDocument();
  });

  it("hides while the selection changes again, then comes back", () => {
    render(<Page />);
    select(screen.getByTestId("answer"));
    expect(screen.getByRole("button", { name: "Quote" })).toBeInTheDocument();
    selectOnly(screen.getByTestId("answer"));
    expect(screen.queryByRole("button", { name: "Quote" })).toBeNull();
    act(() => { vi.advanceTimersByTime(300); });
    expect(screen.getByRole("button", { name: "Quote" })).toBeInTheDocument();
  });

  it("ignores a touch, which does not drag a selection the way a mouse does", () => {
    render(<Page />);
    pointer("pointerdown", { pointerType: "touch" });
    select(screen.getByTestId("answer"));
    expect(screen.getByRole("button", { name: "Quote" })).toBeInTheDocument();
    pointer("pointerup", { pointerType: "touch" });
    expect(screen.getByRole("button", { name: "Quote" })).toBeInTheDocument();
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
    select(screen.getByTestId("answer"), { top: window.innerHeight - 30, bottom: window.innerHeight - 10, left: 0, width: 10 });
    expect(screen.getByRole("button", { name: "Quote" })).toHaveStyle({ top: `${window.innerHeight - 70}px`, left: "8px" });
  });

  it("follows the selection when the chat scrolls", () => {
    render(<Page />);
    const range = select(screen.getByTestId("answer"));
    range.getBoundingClientRect = () => box({ top: 40, bottom: 60, left: 50, width: 200 });
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(screen.getByRole("button", { name: "Quote" })).toHaveStyle({ top: "68px" });
  });

  it("still quotes when the tap cleared the selection just before the click", () => {
    render(<Page />);
    select(screen.getByTestId("answer"));
    clearSelection();
    fireEvent.click(screen.getByRole("button", { name: "Quote" }));
    expect(useStore.getState().quoteDrafts.get("s1")).toEqual(["The service listens on port 3456."]);
  });

  it("goes away a moment after the selection does", () => {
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
    vi.useRealTimers();
    expect(await axe(container)).toHaveNoViolations();
  });
});
