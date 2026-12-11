import { useCallback, useEffect, useRef, useState } from "react";
import { useStore } from "../store.js";

/** Where the button goes: under the selection, or above it near the bottom of the screen. */
interface Spot {
  top: number;
  left: number;
}

const BUTTON_WIDTH = 84;
const BUTTON_HEIGHT = 32;
/**
 * How long the button outlives its selection. On a phone the tap on the
 * button can clear the selection before the click arrives; the passage is
 * kept, so the click still quotes it.
 */
const LINGER_MS = 400;
/**
 * How long a selection must stay still before the button shows. While the
 * user drags (mouse, or a phone's selection handle) the button stays hidden:
 * shown under the selection it sat right in the path of the drag, which then
 * selected the button itself.
 */
const SETTLE_MS = 250;

/** The passage selected inside one assistant message, and where it is on screen. */
function readSelection(): { text: string; rect: DOMRect } | null {
  const sel = typeof window !== "undefined" ? window.getSelection() : null;
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  const range = sel.getRangeAt(0);
  const node = range.commonAncestorContainer;
  const el = node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement;
  if (!el?.closest("[data-quote-source]")) return null;
  const text = sel.toString().trim();
  if (!text) return null;
  return { text, rect: range.getBoundingClientRect() };
}

function spotFor(rect: DOMRect): Spot {
  const below = rect.bottom + 8;
  const top = below + BUTTON_HEIGHT > window.innerHeight - 8 ? Math.max(8, rect.top - BUTTON_HEIGHT - 8) : below;
  const center = rect.left + rect.width / 2 - BUTTON_WIDTH / 2;
  const left = Math.min(Math.max(8, center), Math.max(8, window.innerWidth - BUTTON_WIDTH - 8));
  return { top, left };
}

/**
 * "Quote" next to a passage selected in one of the assistant's answers.
 * A click hands the passage to the session's composer (addQuote), which puts
 * it in the draft as a blockquote for the user to comment; several passages
 * can be quoted in the same reply. Works the same for Claude Code and Codex:
 * it only reads the rendered chat.
 */
export function QuoteSelectionButton({ sessionId }: { sessionId: string }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const passage = useRef("");
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const showTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  /** A mouse button is held: a selection is being dragged. */
  const dragging = useRef(false);

  /** Show the button for the current selection, if it is in an answer. */
  const show = useCallback(() => {
    const found = readSelection();
    if (!found) return;
    passage.current = found.text;
    setSpot(spotFor(found.rect));
  }, []);

  const onSelectionChange = useCallback(() => {
    clearTimeout(showTimer.current);
    const found = readSelection();
    if (found) {
      clearTimeout(hideTimer.current);
      passage.current = found.text;
      // The selection is changing: out of the way until it stops.
      setSpot(null);
      if (!dragging.current) showTimer.current = setTimeout(show, SETTLE_MS);
      return;
    }
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      passage.current = "";
      setSpot(null);
    }, LINGER_MS);
  }, [show]);

  useEffect(() => {
    const down = (e: PointerEvent) => { if (e.pointerType === "mouse" && e.button === 0) dragging.current = true; };
    const up = () => {
      if (!dragging.current) return;
      dragging.current = false;
      clearTimeout(showTimer.current);
      show();
    };
    // The chat scrolls under a fixed button: follow the selection.
    const follow = () => setSpot((current) => {
      if (!current) return current;
      const found = readSelection();
      return found ? spotFor(found.rect) : current;
    });
    document.addEventListener("selectionchange", onSelectionChange);
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("pointerup", up, true);
    document.addEventListener("pointercancel", up, true);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      document.removeEventListener("selectionchange", onSelectionChange);
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("pointerup", up, true);
      document.removeEventListener("pointercancel", up, true);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
      clearTimeout(hideTimer.current);
      clearTimeout(showTimer.current);
    };
  }, [onSelectionChange, show]);

  if (!spot) return null;

  const quote = () => {
    const text = passage.current;
    clearTimeout(hideTimer.current);
    clearTimeout(showTimer.current);
    passage.current = "";
    setSpot(null);
    if (!text) return;
    useStore.getState().addQuote(sessionId, text);
    window.getSelection()?.removeAllRanges();
  };

  return (
    <button
      type="button"
      // Keep the selection on desktop: a mousedown on a button would clear it.
      onPointerDown={(e) => e.preventDefault()}
      onMouseDown={(e) => e.preventDefault()}
      onClick={quote}
      style={{ position: "fixed", top: spot.top, left: spot.left, width: BUTTON_WIDTH, height: BUTTON_HEIGHT }}
      className="z-50 select-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-cc-card border border-cc-border shadow-lg text-[12px] font-medium text-cc-fg hover:bg-cc-hover cursor-pointer animate-[fadeSlideIn_0.15s_ease-out]"
    >
      <svg viewBox="0 0 16 16" fill="currentColor" className="w-3.5 h-3.5 text-cc-primary" aria-hidden="true">
        <path d="M3 4.5A1.5 1.5 0 014.5 3h2A1.5 1.5 0 018 4.5v2.2c0 2.6-1.3 4.6-3.6 5.3a.5.5 0 01-.3-.95C5.3 10.6 6 9.6 6.1 8H4.5A1.5 1.5 0 013 6.5v-2zm6 0A1.5 1.5 0 0110.5 3h2A1.5 1.5 0 0114 4.5v2.2c0 2.6-1.3 4.6-3.6 5.3a.5.5 0 01-.3-.95c1.2-.45 1.9-1.45 2-3.05h-1.6A1.5 1.5 0 019 6.5v-2z" />
      </svg>
      Quote
    </button>
  );
}
