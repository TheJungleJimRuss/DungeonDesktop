import type { MapLine, MapRecord } from "../storage/maps";
import { mapLinePoints, scaleLine } from "./areas";
import { boundsOf, snapToStep, type Bounds, type Pt } from "./geometry";
import { idsByKind, pickItems, type MapItems, type SelItem } from "./selection";

/** Does the selection hold something that lives on whole squares (a Token or the Party Token)? */
const hasSquares = (items: readonly SelItem[]) => items.some((s) => s.kind === "token" || s.kind === "party");

/** The move a selection drag makes for a raw pointer move (squares). With a Token or the Party Token selected it snaps to whole squares,
 *  so every Token lands on a square and the selection's layout stays exact; otherwise like an Area drag: to the shown grid step `snap`
 *  (in squares) when snapping is on, else free. */
export function selectionDelta(raw: Pt, items: readonly SelItem[], snap: number | false): Pt {
  if (hasSquares(items)) return snapToStep(raw, 1);
  return snap ? snapToStep(raw, snap) : raw;
}

/** One arrow-key nudge of the selection, in squares: one shown-grid step (`gridSquares`), or one square with a Token or the Party Token in it. */
export const selectionNudgeStep = (items: readonly SelItem[], gridSquares: number): number => (hasSquares(items) ? 1 : gridSquares);

/** How each kind of selected item changes: a Line as a whole, a Marker by its point, a Token or the Party Token by its square. */
interface ItemMaps { line: (l: MapLine) => MapLine; point: <T extends Pt>(p: T) => T; square: <T extends Pt>(p: T) => T; }

/** Applies `f` to every selected item of `m`. Unselected items keep their objects. */
function mapItems(m: MapRecord, items: readonly SelItem[], f: ItemMaps): MapRecord {
  const ids = idsByKind(items);
  return {
    ...m,
    lines: m.lines.map((l) => (ids.lines.has(l.id) ? f.line(l) : l)),
    markers: m.markers.map((k) => (ids.markers.has(k.id) ? f.point(k) : k)),
    tokens: m.tokens.map((t) => (ids.tokens.has(t.id) ? f.square(t) : t)),
    ...(ids.party && m.partyToken ? { partyToken: f.square(m.partyToken) } : {}),
  };
}

/** Moves every selected item by `d` (squares): Lines by every point (an Area's Hole points too), Markers by their point, Tokens and the
 *  Party Token by their square, rounded to whole squares. Unselected items keep their objects; a zero move hands back `m` itself. */
export function moveItems(m: MapRecord, items: readonly SelItem[], d: Pt): MapRecord {
  if (!d.x && !d.y) return m;
  const by = <T extends Pt>(p: T): T => ({ ...p, x: p.x + d.x, y: p.y + d.y });
  return mapItems(m, items, {
    line: (l) => mapLinePoints(l, by),
    point: by,
    square: (p) => ({ ...p, x: Math.round(p.x + d.x), y: Math.round(p.y + d.y) }),
  });
}

/** A point scaled by `k` about `centre`. */
export const scalePoint = <T extends Pt>(p: T, centre: Pt, k: number): T => ({ ...p, x: centre.x + (p.x - centre.x) * k, y: centre.y + (p.y - centre.y) * k });

/** A Token's (or the Party Token's) square moved by scaling its centre by `k` about `centre`, then rounded to a whole square: it keeps its size. */
export function scaleSquare<T extends Pt>(sq: T, centre: Pt, k: number): T {
  const c = scalePoint({ x: sq.x + 0.5, y: sq.y + 0.5 }, centre, k);
  return { ...sq, x: Math.round(c.x - 0.5) + 0, y: Math.round(c.y - 0.5) + 0 }; // + 0: never -0
}

/** Selection scale (spec 0016): every selected Line scaled by `k` about `centre` (an Area's Hole points too, unsnapped, as Scale Lines and Areas),
 *  Markers' points moved about it (their icon keeps its size), Tokens and the Party Token moved by their square centre and rounded to a square.
 *  Unselected items keep their objects; a factor of 1 hands back `m` itself. */
export function scaleItems(m: MapRecord, items: readonly SelItem[], centre: Pt, k: number): MapRecord {
  if (k === 1) return m;
  return mapItems(m, items, { line: (l) => scaleLine(l, centre, k), point: (p) => scalePoint(p, centre, k), square: (p) => scaleSquare(p, centre, k) });
}

/** The union box of a selection (world squares): Line points (Holes too), Marker points, Token and Party Token squares. Null when none exists. */
export function selectionBounds(m: MapItems, items: readonly SelItem[]): Bounds | null {
  const picked = pickItems(m, items);
  const squares = [...picked.tokens, ...(picked.partyToken ? [picked.partyToken] : [])];
  const pts: Pt[] = [
    ...picked.lines.flatMap((l) => [...l.points, ...(l.area?.holes ?? []).flat()]),
    ...picked.markers,
    ...squares.flatMap((q) => [q, { x: q.x + 1, y: q.y + 1 }]),
  ];
  return pts.length ? boundsOf(pts) : null;
}
