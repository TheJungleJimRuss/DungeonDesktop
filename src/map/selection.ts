import type { MapLine, MapRecord } from "../storage/maps";
import { lineNoun } from "./lines";
import { AREA_MIN_PX, SEGMENT_MIN_PX, TOKEN_MIN_PX, boundsOf, fadeBySize, markerOpacity, polylineLength, type Bounds, type Pt } from "./geometry";
import { BATTLE_PX_PER_SQUARE } from "./scale";

/** One thing in the Map selection. The Party Token has the fixed id PARTY_ID (Token ids are UUIDs). */
export type SelKind = "line" | "marker" | "token" | "party";
export interface SelItem { kind: SelKind; id: string; }
export const PARTY_ID = "party-token";
export const PARTY_ITEM: SelItem = { kind: "party", id: PARTY_ID };

/** The items a Map can hold (a Map record, or the touched items of an undo step). */
export type MapItems = Pick<MapRecord, "lines" | "markers" | "tokens" | "partyToken">;

export const sameItem = (a: SelItem, b: SelItem) => a.kind === b.kind && a.id === b.id;
export const hasItem = (sel: readonly SelItem[], item: SelItem) => sel.some((s) => sameItem(s, item));

/** Every item of `m` as selection items: Lines, Markers, Tokens, then the Party Token, each in stored order. */
export const itemsOf = (m: Partial<MapItems>): SelItem[] => [
  ...(m.lines ?? []).map((l) => ({ kind: "line" as const, id: l.id })),
  ...(m.markers ?? []).map((k) => ({ kind: "marker" as const, id: k.id })),
  ...(m.tokens ?? []).map((t) => ({ kind: "token" as const, id: t.id })),
  ...(m.partyToken ? [PARTY_ITEM] : []),
];

/** The selected ids per kind, and whether the Party Token is selected. */
export function idsByKind(items: readonly SelItem[]): { lines: Set<string>; markers: Set<string>; tokens: Set<string>; party: boolean } {
  const of = (k: SelKind) => new Set(items.filter((s) => s.kind === k).map((s) => s.id));
  return { lines: of("line"), markers: of("marker"), tokens: of("token"), party: items.some((s) => s.kind === "party") };
}

/** Just the selected items of `m` (the Party Token only when it is selected and exists). */
export function pickItems(m: MapItems, items: readonly SelItem[]): MapItems {
  const ids = idsByKind(items);
  return {
    lines: m.lines.filter((l) => ids.lines.has(l.id)), markers: m.markers.filter((k) => ids.markers.has(k.id)), tokens: m.tokens.filter((t) => ids.tokens.has(t.id)),
    ...(ids.party && m.partyToken ? { partyToken: m.partyToken } : {}),
  };
}

/** Shift-click: adds `item`, or removes it when it is already selected. Order is kept (the first picked stays first). */
export const toggleItem = (sel: readonly SelItem[], item: SelItem): SelItem[] =>
  hasItem(sel, item) ? sel.filter((s) => !sameItem(s, item)) : [...sel, item];

/** Adds `items` to the selection (Shift-drag is additive: nothing already selected is removed or repeated). */
export const addItems = (sel: readonly SelItem[], items: readonly SelItem[]): SelItem[] => [...sel, ...items.filter((i) => !hasItem(sel, i))];

/** The selected items that still exist on `map` (a delete elsewhere drops them). */
export const existing = (sel: readonly SelItem[], map: MapItems): SelItem[] => { const all = itemsOf(map); return sel.filter((s) => hasItem(all, s)); };

const ORDER = ["Line", "Shape", "Circle", "Route", "Area", "Marker", "Token", "Party Token"] as const;

/** "3 selected (2 Areas, 1 Marker)": the count by kind, in glossary nouns, in a fixed order. */
export function selectionSummary(sel: readonly SelItem[], lines: readonly MapLine[]): string {
  const counts = new Map<string, number>();
  for (const s of sel) {
    const l = s.kind === "line" ? lines.find((x) => x.id === s.id) : undefined;
    const noun = s.kind === "line" ? (l ? lineNoun(l) : "Line") : s.kind === "marker" ? "Marker" : s.kind === "token" ? "Token" : "Party Token";
    counts.set(noun, (counts.get(noun) ?? 0) + 1);
  }
  const parts = ORDER.filter((n) => counts.has(n)).map((n) => `${counts.get(n)} ${n}${counts.get(n)! > 1 ? "s" : ""}`);
  return `${sel.length} selected (${parts.join(", ")})`;
}

/** Removes every selected item from the Map in one write (one undo step). */
export function deleteItems(m: MapRecord, sel: readonly SelItem[]): MapRecord {
  const ids = idsByKind(sel);
  const { partyToken, ...rest } = m;
  return {
    ...rest, lines: m.lines.filter((l) => !ids.lines.has(l.id)), markers: m.markers.filter((k) => !ids.markers.has(k.id)), tokens: m.tokens.filter((t) => !ids.tokens.has(t.id)),
    ...(partyToken && !ids.party ? { partyToken } : {}),
  };
}

/** Is a Line drawn at `pxPerSquare`? The same rule as LinesLayer: a Route fades by its length, an Area by its larger side (AREA_MIN_PX),
 *  any other Line by its larger side (SEGMENT_MIN_PX). */
export function lineDrawn(l: MapLine, pxPerSquare: number): boolean {
  if (l.route) return fadeBySize(polylineLength(l.points, false) * pxPerSquare, SEGMENT_MIN_PX) > 0;
  const b = boundsOf(l.points);
  return fadeBySize(Math.max(b.x1 - b.x0, b.y1 - b.y0) * pxPerSquare, l.area ? AREA_MIN_PX : SEGMENT_MIN_PX) > 0;
}

/** Box select: every item drawn at `pxPerSquare` that lies wholly inside `box` (world squares; touching the edge counts as inside).
 *  A Line needs all its points inside (an Area's Hole points too), a Marker its point, a Token and the Party Token their whole square.
 *  Locked Areas are skipped (Shift-click still adds them). Faded items are skipped; the Party Token never fades. Pass only the Tokens that
 *  are drawn (a defeated Combatant's Token may be hidden). Order: Lines, Markers, Tokens, Party Token, each in stored order. */
export function itemsInBox(map: MapItems, box: Bounds, pxPerSquare: number): SelItem[] {
  const inside = (p: Pt) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1;
  const square = (p: Pt) => inside(p) && inside({ x: p.x + 1, y: p.y + 1 });
  const tokensDrawn = fadeBySize(pxPerSquare, TOKEN_MIN_PX) > 0;
  return itemsOf({
    lines: map.lines.filter((l) => !l.area?.locked && lineDrawn(l, pxPerSquare) && l.points.every(inside) && (l.area?.holes ?? []).every((h) => h.every(inside))),
    markers: map.markers.filter((k) => inside(k) && markerOpacity(k.placedAt ?? BATTLE_PX_PER_SQUARE, pxPerSquare, k.priority ?? "normal") > 0),
    tokens: tokensDrawn ? map.tokens.filter(square) : [],
    partyToken: map.partyToken && square(map.partyToken) ? map.partyToken : undefined,
  });
}
