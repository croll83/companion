// @vitest-environment jsdom
/**
 * The upward menu of the composer's toolbar (model, reasoning effort):
 *  - it is drawn in document.body, not inside the toolbar: on a phone the
 *    toolbar scrolls sideways and clipped a menu placed inside it (the menus
 *    opened invisibly, 1.16.0-1.17.0);
 *  - it sits just above its button, right-aligned with it, never past the
 *    screen's edges, no taller than the room above the button, and follows
 *    the button when something scrolls;
 *  - a click inside the menu or on the button keeps it open (the item's own
 *    click decides), a click elsewhere or Escape closes it.
 * jsdom has no layout: the button's place and the menu's width are stubbed.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import "@testing-library/jest-dom";
import { useRef, useState } from "react";
import { ToolbarMenu } from "./ToolbarMenu.js";

let anchorBox = { top: 760, right: 171, bottom: 792, left: 91 };
const MENU_WIDTH = 160;

/** Like the switchers: the menu opens from a button already on screen. */
function Harness({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <div style={{ overflowX: "auto" }} data-testid="toolbar">
      <div ref={ref} data-testid="anchor">
        <button type="button" onClick={() => setOpen(true)}>Opus</button>
        {open && (
          <ToolbarMenu anchorRef={ref} onClose={onClose} label="Select model" className="min-w-[160px]">
            <button type="button" role="option" aria-selected="true">Fable</button>
          </ToolbarMenu>
        )}
      </div>
    </div>
  );
}

function renderOpen(onClose: () => void = () => {}, wrap = false) {
  const view = render(wrap ? <main><Harness onClose={onClose} /></main> : <Harness onClose={onClose} />);
  fireEvent.click(screen.getByRole("button", { name: "Opus" }));
  return view;
}

const original = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetWidth");
function stubLayout() {
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    return { ...anchorBox, width: anchorBox.right - anchorBox.left, height: anchorBox.bottom - anchorBox.top, x: anchorBox.left, y: anchorBox.top, toJSON: () => ({}) } as DOMRect;
  });
  Object.defineProperty(HTMLElement.prototype, "offsetWidth", { configurable: true, get: () => MENU_WIDTH });
}

afterEach(() => {
  vi.restoreAllMocks();
  if (original) Object.defineProperty(HTMLElement.prototype, "offsetWidth", original);
  anchorBox = { top: 760, right: 171, bottom: 792, left: 91 };
});

describe("ToolbarMenu", () => {
  it("renders in document.body, outside the scrolling toolbar, above its button", () => {
    stubLayout();
    renderOpen();
    const menu = screen.getByRole("listbox", { name: "Select model" });
    expect(screen.getByTestId("toolbar").contains(menu)).toBe(false);
    expect(menu.parentElement).toBe(document.body);
    expect(menu).toHaveStyle({ position: "fixed", left: "11px", bottom: `${window.innerHeight - 760 + 4}px`, maxHeight: "748px" });
    expect(menu).toBeVisible();
  });

  it("stays on screen near the left and right edges", () => {
    stubLayout();
    anchorBox = { top: 500, right: 60, bottom: 532, left: 10 };
    const { unmount } = renderOpen();
    expect(screen.getByRole("listbox")).toHaveStyle({ left: "8px" });
    unmount();
    anchorBox = { top: 500, right: window.innerWidth + 50, bottom: 532, left: window.innerWidth - 20 };
    renderOpen();
    expect(screen.getByRole("listbox")).toHaveStyle({ left: `${window.innerWidth - MENU_WIDTH - 8}px` });
  });

  it("follows its button when something scrolls", () => {
    stubLayout();
    renderOpen();
    anchorBox = { top: 700, right: 171, bottom: 732, left: 91 };
    act(() => { window.dispatchEvent(new Event("scroll")); });
    expect(screen.getByRole("listbox")).toHaveStyle({ bottom: `${window.innerHeight - 700 + 4}px` });
  });

  it("closes on a click elsewhere and on Escape, not on its button or items", () => {
    stubLayout();
    const onClose = vi.fn();
    renderOpen(onClose);
    fireEvent.mouseDown(screen.getByRole("option", { name: "Fable" }));
    fireEvent.mouseDown(screen.getByRole("button", { name: "Opus" }));
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.mouseDown(document.body);
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it("passes axe accessibility scan", async () => {
    stubLayout();
    const { axe } = await import("vitest-axe");
    renderOpen(() => {}, true);
    expect(await axe(document.body, { rules: { region: { enabled: false } } })).toHaveNoViolations();
  });
});
