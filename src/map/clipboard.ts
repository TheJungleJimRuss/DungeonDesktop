import type { MapLine, MapMarker, MapRecord, MapToken } from "../storage/maps";
import { mapLinePoints } from "./areas";
import { snapToStep, type Bounds, type Pt } from "./geometry";
import { selectionBounds } from "./selectionMove";
import { BATTLE_PX_PER_SQUARE } from "./scale";
import { itemsOf, pickItems, type SelItem } from "./selection";
import { markerLabel } from "./markers";

/** The Map clipboard (spec 0016, GLOSSARY): free-standing deep copies of what was copied, every position relative to the centre of
 *  `bounds` (the selection's union box when copied, world squares), plus the px per square at copy time. Never holds the Party Token,
 *  a Combatant link or a Location link. */
export interface MapClip { lines: MapLine[]; markers: MapMarker[]; tokens: MapToken[]; bounds: Bounds; pxPerSquare: number; }

const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;
const centreOf = (b: Bounds): Pt => ({ x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 });

/** How copied things were shown: a linked Token shows its Combatant's name, a linked Marker or Area its Location's name. */
export interface ShownNames { token?: (t: MapToken) => string; location?: (id: string) => string | undefined; }

/** Copies the selected Lines, Markers and Tokens of `m` (the Party Token is skipped). Links are dropped, and a copy keeps the name it was
 *  shown with (see ShownNames) as its own name. Null when nothing copyable is selected. */
export function copyItems(m: MapRecord, items: readonly SelItem[], pxPerSquare: number, shown: ShownNames = {}): MapClip | null {
  const copyable = items.filter((s) => s.kind !== "party");
  const bounds = selectionBounds(m, copyable);
  if (!bounds) return null;
  const picked = pickItems(m, copyable);
  const located = (id: string | undefined) => (id ? shown.location?.(id)?.trim() || undefined : undefined);
  const c = centreOf(bounds), rel = (p: Pt) => ({ x: p.x - c.x, y: p.y - c.y });
  const lines = picked.lines.map((l) => {
    const copy = mapLinePoints(clone(l), rel);
    if (!copy.area?.locationId) return copy;
    const { locationId, ...area } = copy.area;
    const name = located(locationId);
    return { ...copy, area: name ? { ...area, name } : area };
  });
  const markers = picked.markers.map(({ locationId, ...k }) => ({ ...clone(k), ...rel(k), name: markerLabel(k, located(locationId)) }));
  const tokens = picked.tokens.map(({ combatantId: _link, ...t }) => ({ ...t, name: shown.token ? shown.token({ ...t }) : t.name, ...rel(t) }));
  return { lines, markers, tokens, bounds: clone(bounds), pxPerSquare };
}

/** Pastes `clip` onto `m` centred on `at` (world squares) at zoom `pxPerSquare`: new ids, the layout kept. With a Token in it the whole paste
 *  shifts by whole squares so every Token lands on a square (like a selection drag). Each Marker's placedAt (absent: battle scale) is scaled by
 *  the zoom change, so its Priority fading looks as it did when copied. Returns the new Map and the pasted items (for the selection). */
export function pasteClip(m: MapRecord, clip: MapClip, at: Pt, pxPerSquare: number, newId: () => string = () => crypto.randomUUID()): { map: MapRecord; items: SelItem[] } {
  const c = centreOf(clip.bounds);
  // The new centre: `at`, or with a Token in the clip the copy-time centre moved by whole squares (so Tokens land whole and the layout is exact).
  const d = snapToStep({ x: at.x - c.x, y: at.y - c.y }, 1);
  const o = clip.tokens.length ? { x: c.x + d.x, y: c.y + d.y } : at;
  const place = (p: Pt) => ({ x: p.x + o.x, y: p.y + o.y });
  const k = pxPerSquare / clip.pxPerSquare;
  const lines = clip.lines.map((l) => ({ ...mapLinePoints(clone(l), place), id: newId() }));
  const markers = clip.markers.map((x) => ({ ...clone(x), ...place(x), placedAt: (x.placedAt ?? BATTLE_PX_PER_SQUARE) * k, id: newId() }));
  const tokens = clip.tokens.map((t) => { const p = place(t); return { ...t, x: Math.round(p.x) + 0, y: Math.round(p.y) + 0, id: newId() }; });
  return { map: { ...m, lines: [...m.lines, ...lines], markers: [...m.markers, ...markers], tokens: [...m.tokens, ...tokens] }, items: itemsOf({ lines, markers, tokens }) };
}

/** How many things a clip holds. */
export const clipSize = (clip: MapClip) => clip.lines.length + clip.markers.length + clip.tokens.length;

// The window's clip: in memory only, survives Map and Campaign switches, gone on reload.
let current: MapClip | null = null;
export const readClip = () => current;
export const writeClip = (clip: MapClip) => { current = clip; };
export const clearClip = () => { current = null; };
