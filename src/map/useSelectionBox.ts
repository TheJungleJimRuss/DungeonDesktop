import { useRef, useState } from "react";
import type { Bounds, Pt } from "./geometry";

const BOX_SLOP_PX = 4; // a Shift-press that moves less than this is a Shift-click, not a selection box

type ClientPoint = { clientX: number; clientY: number };

/** The selection box (spec 0016): in the Select tool, Shift + press on empty Map or on an Area fill (where a plain press pans) and drag draws
 *  a box in screen space; on release `onBox` gets it (world squares) to add what lies inside. `worldFree` turns a pointer into world squares.
 *  A press that moves less than BOX_SLOP_PX is a Shift-click. `box` is the box being drawn (world corners), for the overlay. */
export function useSelectionBox(worldFree: (e: ClientPoint) => Pt | null, onBox: (bounds: Bounds) => void) {
  // The gesture lives in a ref, so the release sees the last move.
  const boxing = useRef<{ sx: number; sy: number; a: Pt | null; b: Pt | null; cancelled: boolean } | null>(null);
  const [box, setBox] = useState<{ a: Pt; b: Pt } | null>(null);
  const start = (e: React.PointerEvent) => {
    boxing.current = { sx: e.clientX, sy: e.clientY, a: worldFree(e), b: null, cancelled: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  /** A pointer move; false when no box is being drawn (the move is someone else's). */
  const move = (e: ClientPoint): boolean => {
    const g = boxing.current;
    if (!g) return false;
    if (g.cancelled || !g.a || (!g.b && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < BOX_SLOP_PX)) return true;
    g.b = worldFree(e) ?? g.b;
    if (g.b) setBox({ a: g.a, b: g.b });
    return true;
  };
  /** The release: null when no box was started, true when it was a box (or cancelled), false when it stayed a Shift-click. */
  const end = (): boolean | null => {
    const g = boxing.current;
    if (!g) return null;
    boxing.current = null;
    setBox(null);
    if (g.cancelled) return true; // Esc mid-box: the release is neither a box nor a click
    if (!g.a || !g.b) return false; // never left the slop (or no pointer geometry): a Shift-click
    onBox({ x0: Math.min(g.a.x, g.b.x), y0: Math.min(g.a.y, g.b.y), x1: Math.max(g.a.x, g.b.x), y1: Math.max(g.a.y, g.b.y) });
    return true;
  };
  const cancel = () => { if (boxing.current) boxing.current.cancelled = true; setBox(null); };
  return { box, start, move, end, cancel };
}
