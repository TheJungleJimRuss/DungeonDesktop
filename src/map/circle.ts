import type { CircleGeom, MapLine, SegmentKind } from "../storage/maps";
import type { Pt } from "./geometry";

/** Points in a stored Circle's outline: the polygon used for hit tests, culling, bounds and cuts (never drawn). */
export const CIRCLE_POINTS = 64;

/** The outline of a Circle as a closed ring of `n` points (the last joins back to the first, like any Shape), starting at angle 0. */
export function circleOutline(c: CircleGeom, n = CIRCLE_POINTS): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI;
    return { x: c.x + c.r * Math.cos(a), y: c.y + c.r * Math.sin(a) };
  });
}

/** A new Circle: a closed Line (a Shape) with `circle` set, its outline derived from it and every segment `kind`. */
export function newCircle(c: CircleGeom, kind: SegmentKind = "plain"): MapLine {
  const points = circleOutline(c);
  return { id: crypto.randomUUID(), points, closed: true, segments: Array<SegmentKind>(points.length).fill(kind), circle: { x: c.x, y: c.y, r: c.r } };
}

/** The Circle mapped through a point function that moves and scales evenly (a move, a uniform scale, the anchor shift): the centre maps,
 *  and the radius is the distance from the mapped centre to a mapped point on the edge. */
export function mapCircle(c: CircleGeom, f: (p: Pt) => Pt): CircleGeom {
  const m = f({ x: c.x, y: c.y }), e = f({ x: c.x + c.r, y: c.y });
  const r = Math.hypot(e.x - m.x, e.y - m.y);
  // A move leaves the radius as it was, up to rounding (which grows with the coordinates): keep it exactly, so repeated moves never drift it.
  const tol = Math.max(1e-9 * Math.max(1, Math.abs(c.r)), 1e-12 * Math.max(Math.abs(c.x), Math.abs(c.y), Math.abs(m.x), Math.abs(m.y)));
  return { x: m.x, y: m.y, r: Math.abs(r - c.r) <= tol ? c.r : r };
}

/** Points in the Shape that Turn into Shape leaves: few enough handles to drag one by one. */
export const SHAPE_POINTS = 32;

/** Turn into Shape: the Circle becomes an ordinary closed Shape of 32 points on its circle, every segment the Circle's kind, `circle`
 *  dropped. Its id, Area and Holes stay. Anything not a Circle comes back unchanged. */
export function circleToShape(l: MapLine): MapLine {
  if (!l.circle) return l;
  const { circle: c, ...rest } = l;
  const points = circleOutline(c, SHAPE_POINTS);
  return { ...rest, points, closed: true, segments: Array<SegmentKind>(points.length).fill(l.segments[0] ?? "plain") };
}

/** A Circle as one SVG path of two half-circle arcs (drawing units `U` per square), for a Circle Area with Holes: joined with the Hole
 *  rings under the even-odd fill rule it stays round where a polygon would not. */
export function circlePath(c: CircleGeom, U: number): string {
  const x = c.x * U, y = c.y * U, r = c.r * U;
  return `M${x + r} ${y} A${r} ${r} 0 1 0 ${x - r} ${y} A${r} ${r} 0 1 0 ${x + r} ${y} Z`;
}
