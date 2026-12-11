import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";

/** Room kept between the menu and the screen's edges. */
const EDGE = 8;

interface ToolbarMenuProps {
  /** The element the menu opens from (the switcher's wrapper, with its button). */
  anchorRef: RefObject<HTMLElement | null>;
  onClose: () => void;
  label: string;
  className?: string;
  children: ReactNode;
}

/**
 * A menu that opens upward from a button of the composer's toolbar (model,
 * reasoning effort). It is drawn in document.body at a fixed position worked
 * out from the button, not inside the toolbar: on a phone the toolbar scrolls
 * sideways (overflow-x), and a scrolling box also clips what sticks out above
 * it, so a menu placed inside opened invisibly. Right-aligned with the button
 * and kept on screen; it follows the button when the page or the toolbar
 * scrolls. Closes on a click outside the button and the menu, and on Escape.
 */
export function ToolbarMenu({ anchorRef, onClose, label, className = "", children }: ToolbarMenuProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; bottom: number; maxHeight: number } | null>(null);

  useLayoutEffect(() => {
    const place = () => {
      const anchor = anchorRef.current;
      const menu = menuRef.current;
      if (!anchor || !menu) return;
      const rect = anchor.getBoundingClientRect();
      const width = menu.offsetWidth;
      const left = Math.max(EDGE, Math.min(rect.right - width, window.innerWidth - width - EDGE));
      setPos({ left, bottom: window.innerHeight - rect.top + 4, maxHeight: Math.max(120, rect.top - EDGE - 4) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [anchorRef]);

  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (anchorRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      onClose();
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [anchorRef, onClose]);

  return createPortal(
    <div
      ref={menuRef}
      role="listbox"
      aria-label={label}
      data-testid="toolbar-menu"
      style={pos ? { position: "fixed", left: pos.left, bottom: pos.bottom, maxHeight: pos.maxHeight } : { position: "fixed", visibility: "hidden" }}
      className={`z-50 rounded-lg border border-cc-separator bg-cc-bg shadow-lg overflow-y-auto ${className}`}
    >
      {children}
    </div>,
    document.body,
  );
}
