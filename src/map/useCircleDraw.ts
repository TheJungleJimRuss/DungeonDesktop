import { useRef, useState } from "react";
import type { Pt } from "./geometry";
import type { CircleGeom } from "../storage/maps";

/** A Circle whose radius is under this many screen pixels on release is not made (a click, or a slip of the pointer). */
export const CIRCLE_MIN_PX = 4;

type ClientPoint = { clientX: number; clientY: number };
/** The Circle being dragged out: centre and radius in world squares; `edge` is the pointer (on the edge), for the radius line and label. */
export interface CircleDraft extends CircleGeom { edge: Pt }

/** The Circle tool's drag (spec 0017): the press fixes the centre, the drag sets the radius, the release hands `onDone` the Circle (world
 *  squares) unless its radius is under CIRCLE_MIN_PX on screen. Never snapped: `worldFree` is the free pointer in world squares.
 *  `cancel` (Esc, a cancelled pointer, lost capture) drops the drag; the release after it makes nothing. */
export function useCircleDraw(worldFree: (e: ClientPoint) => Pt | null, pxPerSquare: () => number, onDone: (c: CircleGeom, e: { shiftKey?: boolean }) => void) {
  // The gesture lives in a ref, so the release sees the last move; `draft` is the preview.
  const g = useRef<{ centre: Pt; draft: CircleDraft | null } | null>(null);
  const [draft, setDraft] = useState<CircleDraft | null>(null);
  const at = (centre: Pt, e: ClientPoint): CircleDraft | null => {
    const p = worldFree(e);
    return p && { x: centre.x, y: centre.y, r: Math.hypot(p.x - centre.x, p.y - centre.y), edge: p };
  };
  const start = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    const centre = worldFree(e);
    if (!centre) return;
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    g.current = { centre, draft: null };
  };
  const move = (e: ClientPoint) => {
    const cur = g.current;
    if (!cur) return;
    cur.draft = at(cur.centre, e) ?? cur.draft;
    setDraft(cur.draft);
  };
  const end = (e: ClientPoint & { shiftKey?: boolean }) => {
    const cur = g.current;
    if (!cur) return;
    g.current = null;
    setDraft(null);
    const d = at(cur.centre, e) ?? cur.draft;
    if (d && d.r * pxPerSquare() >= CIRCLE_MIN_PX) onDone({ x: d.x, y: d.y, r: d.r }, e);
  };
  const cancel = () => { g.current = null; setDraft(null); };
  return { draft, start, move, end, cancel, busy: () => !!g.current };
}
