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

  // The menu opens leftward from the ⋯; when that would leave the screen (the ⋯ near the left edge), it opens rightward.
  useLayoutEffect(() => {
    if (!open) { setFlip(false); return; }
    if ((menu.current?.getBoundingClientRect().left ?? 0) < 8) setFlip(true);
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
