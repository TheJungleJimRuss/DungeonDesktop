import { useId, useRef, useState, type ReactNode } from "react";
import { foldMotion } from "../theme/motion";

/** Which sheet sections are folded, by title, on this device (shared by every party member's sheet). */
const KEY = "dungeon-desktop:sheet-collapsed";

function readCollapsed(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function writeCollapsed(title: string, collapsed: boolean) {
  const rest = readCollapsed().filter((t) => t !== title);
  try {
    localStorage.setItem(KEY, JSON.stringify(collapsed ? [...rest, title] : rest));
  } catch {
    /* storage full or blocked: the fold still works for this view */
  }
}

/** A character sheet section whose heading folds it away. The heading is a button (aria-expanded); the fold is
 *  remembered per section title, so collapsing Skills collapses it on every sheet. Opening and closing slide (spec 0018,
 *  foldMotion); the closed body keeps `hidden`. */
export default function SheetCard({ title, className, children }: { title: string; className?: string; children: ReactNode }) {
  const [open, setOpen] = useState(() => !readCollapsed().includes(title));
  const bodyId = useId();
  const ref = useRef<HTMLElement>(null);
  const toggle = () => {
    writeCollapsed(title, open);
    foldMotion(ref.current, !open, () => setOpen(!open));
  };
  return (
    <section ref={ref} className={["sheet-card", className, open ? "" : "collapsed"].filter(Boolean).join(" ")}>
      <h4>
        <button type="button" className="sheet-fold" aria-expanded={open} aria-controls={bodyId} onClick={toggle}>
          <span className="sheet-fold-mark fold-mark" aria-hidden>▾</span>{title}
        </button>
      </h4>
      <div id={bodyId} className="fold-body" hidden={!open}>{children}</div>
    </section>
  );
}
