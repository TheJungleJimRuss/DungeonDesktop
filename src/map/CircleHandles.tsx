import type { Pt } from "./geometry";
import type { CircleGeom } from "../storage/maps";
import { unitsPerSquare } from "./lines";
import { formatRadius } from "./scale";
import { ScreenSized } from "./ScreenSized";
import { useHandleDrag } from "./useHandleDrag";

export type CircleHandle = "centre" | "radius";

/** A lone selected Circle's handles (spec 0017), in place of the scale box: a dot at its centre (drag to move the Circle) and one handle on
 *  its edge, to the right of the centre (drag to change the radius). `circle` is anchor-relative and live. Dragging a handle (primary button)
 *  reports the pointer's svg point (`onStart` on press, `onMove` live, `onDrop` on release); a cancelled pointer or lost capture calls
 *  `onCancel`. While the radius handle is dragged (`resizing`), the radius is shown beside it. */
export function CircleHandles({ circle: c, label, resizing, pxPerSquare, svgPoint, onStart, onMove, onDrop, onCancel }: {
  circle: CircleGeom; label: string; resizing: boolean; pxPerSquare: number; svgPoint: (e: { clientX: number; clientY: number }) => Pt | null;
  onStart: (h: CircleHandle, at: Pt) => void; onMove: (h: CircleHandle, at: Pt) => void; onDrop: (h: CircleHandle, at: Pt) => void; onCancel: () => void;
}) {
  const drag = useHandleDrag<CircleHandle>(svgPoint, { onStart, onMove, onDrop, onCancel });
  const u = unitsPerSquare(pxPerSquare);
  const ex = (c.x + c.r) * u, cy = c.y * u;
  return (
    <g className="map-circle-ui">
      <ScreenSized x={c.x * u} y={cy}>
        <circle className="map-circle-centre" r={5} pointerEvents="all" role="button" tabIndex={-1} aria-label={`Move ${label} by its centre`} {...drag("centre")} />
      </ScreenSized>
      <ScreenSized x={ex} y={cy}>
        <rect className="map-scale-handle map-circle-radius-handle" x={-5} y={-5} width={10} height={10} pointerEvents="all" role="button" tabIndex={-1}
          aria-label={`Resize ${label} by its radius`} {...drag("radius")} />
        {resizing && <text className="map-circle-radius" x={10} y={4} pointerEvents="none" aria-label="Circle radius">{formatRadius(c.r)}</text>}
      </ScreenSized>
    </g>
  );
}
