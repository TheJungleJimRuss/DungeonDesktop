import { unitsPerSquare } from "./lines";
import { formatRadius } from "./scale";
import { ScreenSized } from "./ScreenSized";
import type { CircleDraft } from "./useCircleDraw";

/** The Circle tool's overlay (spec 0017): a surface over the whole view that takes the press (so it never pans), and the Circle being
 *  dragged out with its radius line and radius (ft, mi from 1,000 ft). `draft` is anchor-relative. */
export function CircleDrawLayer({ box, draft, pxPerSquare, onDown, onMove, onUp, onCancel }: {
  box: { x: number; y: number; w: number; h: number }; draft: CircleDraft | null; pxPerSquare: number;
  onDown: (e: React.PointerEvent) => void; onMove: (e: React.PointerEvent) => void; onUp: (e: React.PointerEvent) => void; onCancel: () => void;
}) {
  const u = unitsPerSquare(pxPerSquare);
  return (
    <g className="map-draw">
      <rect x={box.x} y={box.y} width={box.w} height={box.h} className="map-draw-surface" data-testid="map-circle-surface"
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onCancel} onLostPointerCapture={onCancel} />
      {draft && (
        <g className="map-draft" pointerEvents="none" data-testid="circle-preview">
          <circle cx={draft.x * u} cy={draft.y * u} r={draft.r * u} fill="none" className="map-draft-line" />
          <line x1={draft.x * u} y1={draft.y * u} x2={draft.edge.x * u} y2={draft.edge.y * u} className="map-draft-line preview" />
          <circle cx={draft.x * u} cy={draft.y * u} className="map-draft-point first" />
          <ScreenSized x={((draft.x + draft.edge.x) / 2) * u} y={((draft.y + draft.edge.y) / 2) * u}>
            <text className="map-circle-radius" y={-8} textAnchor="middle" aria-label="Circle radius">{formatRadius(draft.r)}</text>
          </ScreenSized>
        </g>
      )}
    </g>
  );
}
