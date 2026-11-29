import type { MapLine } from "../storage/maps";
import { boundsOf, filledArea, pointInArea, type Pt } from "./geometry";
import { INK_DEFAULTS } from "../theme/inks";

export const DEFAULT_AREA_KIND = "Area", DEFAULT_AREA_COLOR = INK_DEFAULTS.area;

/** The Area whose fill contains `p` (inside the outline and in none of its Holes); where several overlap, the smallest wins, counting each
 *  Area's size without its Holes. Only closed Lines with an `area` count. */
export function areaAt(lines: MapLine[], p: Pt): MapLine | undefined {
  let best: MapLine | undefined, bestSize = Infinity;
  for (const l of lines) {
    if (!l.area || !l.closed || !pointInArea(p, l.points, l.area.holes)) continue;
    const size = filledArea(l.points, l.area.holes);
    if (size < bestSize) { best = l; bestSize = size; }
  }
  return best;
}

/** What an Area is called on the Map: the linked Location's live name, else its own name, else its kind. */
export function areaLabel(area: NonNullable<MapLine["area"]>, locationName?: string): string {
  return locationName?.trim() || area.name?.trim() || area.kind;
}

/** Areas linked to a deleted Location become unlinked and keep the old name as their own (unless they had one). Returns the same array when nothing links. */
export function unlinkLocationFromLines(lines: MapLine[], locationId: string, oldName: string): MapLine[] {
  if (!lines.some((l) => l.area?.locationId === locationId)) return lines;
  return lines.map((l) => {
    if (l.area?.locationId !== locationId) return l;
    const { locationId: _gone, ...area } = l.area;
    return { ...l, area: { ...area, name: area.name?.trim() ? area.name : oldName } };
  });
}

/** The Line with one point moved to `at`: point `index` of the outline, or of Hole `hole` of its Area when given. */
export function movePoint(l: MapLine, hole: number | undefined, index: number, at: Pt): MapLine {
  const set = (pts: Pt[]) => pts.map((p, i) => (i === index ? at : p));
  if (hole === undefined) return { ...l, points: set(l.points) };
  if (!l.area?.holes) return l;
  return { ...l, area: { ...l.area, holes: l.area.holes.map((h, k) => (k === hole ? set(h) : h)) } };
}

/** The Line with `f` applied to every point: the outline's and, for an Area, its Holes' (used for drags and the anchor conversion). */
export function mapLinePoints(l: MapLine, f: (p: Pt) => Pt): MapLine {
  const points = l.points.map(f);
  if (!l.area?.holes) return { ...l, points };
  return { ...l, points, area: { ...l.area, holes: l.area.holes.map((h) => h.map(f)) } };
}

/** The Line scaled by `k` about `centre`: every outline point and, for an Area, every Hole point; everything else is kept. */
export function scaleLine(l: MapLine, centre: Pt, k: number): MapLine {
  return mapLinePoints(l, (p) => ({ x: centre.x + (p.x - centre.x) * k, y: centre.y + (p.y - centre.y) * k }));
}

/** The scale factor of a corner drag: the pointer's distance from `centre` over the press's (1 when the press was at the centre),
 *  clamped so a shape whose larger side is `size` never drops below `minSize` (1 when it has no size). A shape already below
 *  `minSize` can't shrink further, but is never pushed bigger by the clamp. */
export function scaleFactor(centre: Pt, from: Pt, to: Pt, size: number, minSize: number): number {
  const d0 = Math.hypot(from.x - centre.x, from.y - centre.y);
  if (!(d0 > 0) || !(size > 0)) return 1;
  return Math.max(Math.hypot(to.x - centre.x, to.y - centre.y) / d0, Math.min(1, minSize / size));
}

/** What a scale works about: the centre of the Line's outline box and its larger side (world space, from the stored points). */
export function scaleBasis(l: MapLine): { centre: Pt; size: number } {
  const b = boundsOf(l.points);
  return { centre: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, size: Math.max(b.x1 - b.x0, b.y1 - b.y0) };
}
