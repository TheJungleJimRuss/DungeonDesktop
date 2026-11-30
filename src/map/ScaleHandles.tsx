import { useRef } from "react";
import type { Bounds, Pt } from "./geometry";
import { unitsPerSquare } from "./lines";
import { ScreenSized } from "./ScreenSized";

/** Screen pixels between the points and the scale box, so a corner handle never sits on a point handle. */
const SCALE_PAD_PX = 10;
const CORNERS = ["top-left", "top-right", "bottom-left", "bottom-right"] as const;
type Corner = (typeof CORNERS)[number];

/** A scale box: a dashed box padded outside `bounds` (anchor-relative squares: the selected Line's points, or the whole selection's union box),
 *  with a handle at each corner, all of a constant screen size. Dragging a handle (primary button) reports the pointer's svg point (`onStart` on press, `onMove` live, `onDrop` on release); a
 *  cancelled pointer or lost capture calls `onCancel`.
 *  Nothing is drawn for a box with no size (its points all coincide). */
export function ScaleHandles({ bounds: b, label, pxPerSquare, svgPoint, onStart, onMove, onDrop, onCancel }: {
  bounds: Bounds; label: string; pxPerSquare: number; svgPoint: (e: { clientX: number; clientY: number }) => Pt | null;
  onStart: (at: Pt) => void; onMove: (at: Pt) => void; onDrop: (at: Pt) => void; onCancel: () => void;
}) {
  const active = useRef<Corner | null>(null); // a ref, so the lostpointercapture right after a release already sees it ended
  if (b.x1 - b.x0 <= 0 && b.y1 - b.y0 <= 0) return null;
  const u = unitsPerSquare(pxPerSquare), pad = SCALE_PAD_PX / pxPerSquare;
  const x0 = (b.x0 - pad) * u, y0 = (b.y0 - pad) * u, x1 = (b.x1 + pad) * u, y1 = (b.y1 + pad) * u;
  const at: Record<Corner, [number, number]> = { "top-left": [x0, y0], "top-right": [x1, y0], "bottom-left": [x0, y1], "bottom-right": [x1, y1] };
  return (
    <g className="map-scale-ui">
      <rect className="map-scale-box" x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" pointerEvents="none" />
      {CORNERS.map((c) => (
        <ScreenSized key={c} x={at[c][0]} y={at[c][1]}>
          <rect className={`map-scale-handle ${c}`} x={-5} y={-5} width={10} height={10} pointerEvents="all" role="button" tabIndex={-1} aria-label={`Scale ${label} from ${c} corner`}
            onPointerDown={(e) => { e.stopPropagation(); if (e.button !== 0) return; const q = svgPoint(e); if (!q) return; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); active.current = c; onStart(q); }}
            onPointerMove={(e) => { if (active.current === c) { const q = svgPoint(e); if (q) onMove(q); } }}
            onPointerUp={(e) => { if (active.current === c) { const q = svgPoint(e); active.current = null; if (q) onDrop(q); else onCancel(); } }}
            onPointerCancel={() => { if (active.current === c) { active.current = null; onCancel(); } }}
            onLostPointerCapture={() => { if (active.current === c) { active.current = null; onCancel(); } }} />
        </ScreenSized>
      ))}
    </g>
  );
}
