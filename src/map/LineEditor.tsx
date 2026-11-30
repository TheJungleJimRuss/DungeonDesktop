import type { MapLine, SegmentKind } from "../storage/maps";
import RowMenu from "../ui/RowMenu";
import { formatRadius } from "./scale";

const KINDS: [SegmentKind, string][] = [["plain", "Plain"], ["wall", "Wall"], ["door", "Door"]];

/** Under the canvas: one type for the whole Line (plain, Wall or Door), or, once a segment is clicked on the canvas, that segment's type alone.
 *  A Route has no types: it shows its length, and a clicked segment can be split. An open Line can be made a Route (Make route), and back
 *  (Unmake route; its segment types were kept). A Circle shows its radius and one outline type (plain or Wall, no doors, no segments);
 *  its Row menu adds Turn into Shape. Copy, Cut and Delete live in the Row menu. */
export function LineEditor({ line, label, length, segment, onSegment, onSplit, onKind, onRoute, onShape, onDelete, onCopy, onCut }: {
  line: MapLine; label: string; length?: string; segment: number | null; onSegment: (index: number | null) => void;
  /** Add a point in the middle of segment `index`. */
  onSplit: (index: number) => void;
  /** `index` null = every segment. */
  onKind: (index: number | null, kind: SegmentKind) => void;
  /** Make the open Line a Route (true) or a plain Line again (false). */
  onRoute: (route: boolean) => void;
  /** Turn a Circle into an ordinary Shape with points. */
  onShape: () => void; onDelete: () => void; onCopy: () => void; onCut: () => void;
}) {
  const kinds = new Set(line.segments);
  /** Plain / Wall / Door as text toggles; `value` null (a mixed Line) presses none. */
  const kindToggles = (name: string, value: SegmentKind | null, index: number | null, options = KINDS) => (
    <span className="row segment-kinds" role="group" aria-label={name}>
      {options.map(([v, t]) => <button key={v} type="button" className="text-toggle" aria-pressed={value === v} onClick={() => onKind(index, v)}>{t}</button>)}
    </span>
  );
  const circle = line.circle;
  const one = !circle && segment !== null && segment < line.segments.length ? segment : null;
  return (
    <div className="row map-line-editor" role="group" aria-label={`Edit ${label}`}>
      <strong>{label}</strong>
      {line.route && <span>{length}</span>}
      {line.route && one === null && <span className="muted">Click a segment on the map to pick it; double-click it to add a point.</span>}
      {line.route && one !== null && <>
        <span>Segment {one + 1}</span>
        <button className="text-action" onClick={() => onSplit(one)}>Split segment</button>
        <button className="text-action" onClick={() => onSegment(null)}>Deselect segment</button>
      </>}
      {circle && <>
        <span>Radius {formatRadius(circle.r)}</span>
        {kindToggles(`${label} outline`, kinds.size === 1 ? line.segments[0] : null, null, KINDS.filter(([v]) => v !== "door"))}
      </>}
      {!line.route && !circle && one === null && <>
        <span>All segments</span>
        {kindToggles(`${label} type`, kinds.size === 1 ? line.segments[0] : null, null)}
        <span className="muted">Click a segment on the map to change just that one; double-click it to add a point.</span>
      </>}
      {!line.route && one !== null && <>
        <span>Segment {one + 1}</span>
        {kindToggles(`Segment ${one + 1} type`, line.segments[one], one)}
        <button className="text-action" onClick={() => onSplit(one)}>Split segment</button>
        <button className="text-action" onClick={() => onSegment(null)}>All segments</button>
      </>}
      {!line.closed && <button className="text-action" onClick={() => onRoute(!line.route)} title={line.route ? "Turn this Route back into a Line" : "Turn this Line into a Route that shows its length"}>{line.route ? "Unmake route" : "Make route"}</button>}
      <RowMenu label={`Actions for ${label}`} items={[...(circle ? [{ label: "Turn into Shape", onSelect: onShape }] : []), { label: "Copy", onSelect: onCopy }, { label: "Cut", onSelect: onCut }, { label: "Delete", danger: true, onSelect: onDelete }]} />
    </div>
  );
}
