import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { withViewTransition } from "../theme/motion";

export interface RowMenuItem {
  label: string;
  onSelect: () => void;
  /** Drawn in red (Delete, Remove). */
  danger?: boolean;
  /** Shown but can't be chosen; the arrow keys skip it. */
  disabled?: boolean;
}

/** Pixels between the ⋯ and its menu, and the least between the menu and the window's edge. */
const GAP = 6;
const EDGE = 8;

/** The ⋯ beside an item in a list, holding the item's other actions (GLOSSARY: Row menu). `label` is its accessible
 *  name, "Actions for <name>". Opening focuses the first enabled item; Up/Down cycle, Home/End jump; Esc closes and
 *  returns focus to the ⋯; a click outside or choosing an item closes it. While it is open, shortcuts pause
 *  (src/shortcuts/shortcuts.ts treats role="menu" like a dialog). */
export default function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const [flip, setFlip] = useState(false);
  // Every close fades the menu out (spec 0018): the menu leaves the DOM on the transition's next frame (at once in jsdom or
  // under reduced motion) while the browser fades its snapshot, so shortcuts resume without waiting for the fade.
  const close = () => withViewTransition(() => setOpen(false));
  const enabled = () => [...(menu.current?.querySelectorAll<HTMLElement>('[role="menuitem"]:not(:disabled)') ?? [])];

  // The menu is a popover (top layer), so the scrolling panel it belongs to can't clip it and no other panel covers it.
  // It hangs below the ⋯ and opens leftward; without room there it opens rightward, or above. It follows the ⋯ when
  // anything scrolls. Placed by hand because Firefox has no CSS anchor positioning.
  useLayoutEffect(() => {
    const list = menu.current;
    if (!open || !list) { setFlip(false); return; }
    if (typeof list.showPopover === "function") {
      list.setAttribute("popover", "manual"); // set here, not in JSX: without the API (jsdom) it stays a plain element
      list.showPopover();
    }
    const place = () => {
      const at = trigger.current?.getBoundingClientRect();
      if (!at) return;
      const width = list.offsetWidth, height = list.offsetHeight; // not the rect: the entrance animation shifts it
      const right = document.documentElement.clientWidth - EDGE, bottom = window.innerHeight - EDGE;
      const start = at.right - width < EDGE;
      const below = at.bottom + GAP, above = at.top - GAP - height;
      const top = below + height > bottom && above >= EDGE ? above : Math.min(below, bottom - height);
      list.style.left = `${Math.max(EDGE, Math.min(start ? at.left : at.right - width, right - width))}px`;
      list.style.top = `${Math.max(EDGE, top)}px`;
      setFlip(start);
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    enabled()[0]?.focus();
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!menu.current?.contains(t) && !trigger.current?.contains(t)) close();
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [open]);

  const onKey = (e: React.KeyboardEvent) => {
    const list = enabled();
    const i = list.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); list[n]?.focus(); };
    if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(); trigger.current?.focus(); }
    else if (e.key === "ArrowDown") go((i + 1) % list.length);
    else if (e.key === "ArrowUp") go(i <= 0 ? list.length - 1 : i - 1);
    else if (e.key === "Home") go(0);
    else if (e.key === "End") go(list.length - 1);
    else if (e.key === "Tab") close();
  };

  const choose = (item: RowMenuItem) => {
    close();
    trigger.current?.focus();
    item.onSelect();
  };

  return (
    <span className="row-menu">
      <button ref={trigger} type="button" className="text-action glyph row-menu-trigger" aria-label={label} aria-haspopup="menu"
        aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>⋯</button>
      {open && (
        <div ref={menu} role="menu" aria-label={label} className={flip ? "row-menu-list start" : "row-menu-list"} onKeyDown={onKey}>
          {items.map((item) => (
            <button key={item.label} type="button" role="menuitem" className={item.danger ? "danger" : undefined}
              disabled={item.disabled} onClick={() => choose(item)}>{item.label}</button>
          ))}
        </div>
      )}
    </span>
  );
}
