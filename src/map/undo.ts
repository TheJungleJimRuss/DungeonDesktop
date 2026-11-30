import type { MapLine, MapMarker, MapPoint, MapRecord, MapToken } from "../storage/maps";
import { lineNoun } from "./lines";

/** Map undo (spec 0016), the pure part: a step holds only the Lines, Markers and Tokens (by id) and the Party Token that one
 *  Map panel edit touched, before and after. Undo writes `before` back for those items only, redo `after`; a step whose items
 *  no longer look as it expects (changed by an Encounter or another tab) is skipped, never forced. */

export const UNDO_CAP = 100;
/** Consecutive writes with one merge key merge into one step while each comes within this many ms of the last. */
export const MERGE_MS = 1000;

/** What lets consecutive writes merge into one step: one editor field of one item, or one held arrow-key press nudging the Map selection. */
export type MergeKey = string & { readonly __mergeKey: true };
export const fieldMergeKey = (itemId: string, field: string) => `${itemId}:${field}` as MergeKey;
export const nudgeMergeKey = (press: number) => `nudge:${press}` as MergeKey;

/** One item's two sides; absent = the item did not exist. `*Index` is where it stood, so a deleted item comes back in place. */
export interface ItemChange<T> { id: string; before?: T; after?: T; beforeIndex: number; afterIndex: number; }
export interface MapStep {
  label: string;
  lines: ItemChange<MapLine>[];
  markers: ItemChange<MapMarker>[];
  tokens: ItemChange<MapToken>[];
  party?: { before?: MapPoint; after?: MapPoint };
  /** The Campaign's party location (a Location id, null = none) when a Party Token move changed it. */
  location?: { campaignId: string; before: string | null; after: string | null };
  /** The merge key of the newest write and when it came: the next write with the same key merges in. */
  merge?: { key: MergeKey; at: number };
}
export type Direction = "undo" | "redo";

/** Deep equality for stored records: key order and keys holding `undefined` do not matter. */
export function same(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === (b as unknown[]).length && a.every((v, i) => same(v, (b as unknown[])[i]));
  const ka = Object.keys(a).filter((k) => (a as Record<string, unknown>)[k] !== undefined);
  const kb = Object.keys(b).filter((k) => (b as Record<string, unknown>)[k] !== undefined);
  return ka.length === kb.length && ka.every((k) => same((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]));
}

function diffItems<T extends { id: string }>(before: T[], after: T[]): ItemChange<T>[] {
  const out: ItemChange<T>[] = [];
  const ids = [...new Set([...before.map((x) => x.id), ...after.map((x) => x.id)])];
  for (const id of ids) {
    const beforeIndex = before.findIndex((x) => x.id === id), afterIndex = after.findIndex((x) => x.id === id);
    const b = before[beforeIndex], a = after[afterIndex];
    if (!same(b, a)) out.push({ id, before: b, after: a, beforeIndex, afterIndex });
  }
  return out;
}

/** Equal up to rounding at the size of the coordinates involved (`scale`): far from the origin a move rounds by more than 1e-9 squares. */
const near = (a: number, b: number, scale: number) => Math.abs(a - b) <= Math.max(1e-9, 1e-12 * Math.abs(scale));

/** Every point moved by the same amount (and nothing else changed). */
const translated = (a: MapPoint[], b: MapPoint[]) => {
  if (a.length !== b.length || a.length === 0) return false;
  const dx = b[0].x - a[0].x, dy = b[0].y - a[0].y;
  return a.every((p, i) => near(b[i].x - p.x, dx, Math.max(Math.abs(p.x), Math.abs(b[i].x))) && near(b[i].y - p.y, dy, Math.max(Math.abs(p.y), Math.abs(b[i].y))));
};

function labelFor(s: Omit<MapStep, "label">): string {
  const n = s.lines.length + s.markers.length + s.tokens.length + (s.party ? 1 : 0);
  if (n !== 1) return `Edit ${n} items`;
  const verb = (c: { before?: unknown; after?: unknown }, add: string, del: string) => (!c.before ? add : !c.after ? del : null);
  if (s.party) return verb(s.party, "Add Party Token", "Remove Party Token") ?? "Move Party Token";
  if (s.lines[0]) {
    const c = s.lines[0], noun = lineNoun((c.after ?? c.before)!);
    const v = verb(c, "Draw", "Delete");
    if (v) return `${v} ${noun}`;
    const { points: pb, area: ab, circle: cb, ...rb } = c.before!, { points: pa, area: aa, circle: ca, ...ra } = c.after!;
    const circleKept = !cb === !ca && (!cb || near(cb.r, ca!.r, Math.max(Math.abs(cb.x), Math.abs(cb.y), Math.abs(ca!.x), Math.abs(ca!.y), cb.r))); // a Circle moves with its outline (points are regenerated from it)
    const { holes: hb, ...restB } = ab ?? {}, { holes: ha, ...restA } = aa ?? {};
    const holesMoved = !hb && !ha || (hb?.length === ha?.length && (hb ?? []).every((h, i) => translated(h, ha![i])));
    return same(rb, ra) && same(restB, restA) && translated(pb, pa) && holesMoved && circleKept ? `Move ${noun}` : `Edit ${noun}`;
  }
  const point = (c: ItemChange<MapMarker | MapToken>, noun: string, add: string) => {
    const v = verb(c, add, "Delete");
    if (v) return `${v} ${noun}`;
    const { x: _bx, y: _by, ...b } = c.before!, { x: _ax, y: _ay, ...a } = c.after!;
    return `${same(a, b) ? "Move" : "Edit"} ${noun}`;
  };
  return s.markers[0] ? point(s.markers[0], "Marker", "Place") : point(s.tokens[0], "Token", "Add");
}

/** The step from one write (`before` as read, `after` as stored), or null when no Line, Marker, Token or the Party Token changed. */
export function diffMap(before: MapRecord, after: MapRecord, label?: string): MapStep | null {
  const lines = diffItems(before.lines, after.lines), markers = diffItems(before.markers, after.markers), tokens = diffItems(before.tokens, after.tokens);
  const party = same(before.partyToken, after.partyToken) ? undefined : { before: before.partyToken, after: after.partyToken };
  if (!lines.length && !markers.length && !tokens.length && !party) return null;
  const step = { lines, markers, tokens, ...(party ? { party } : {}) };
  return { label: label ?? labelFor(step), ...step };
}

/** Writes one side of each change into `items`, or null when an item does not hold the value the step expects. */
function applyItems<T extends { id: string }>(items: T[], changes: ItemChange<T>[], dir: Direction): T[] | null {
  let out = items;
  for (const c of changes) {
    const expect = dir === "undo" ? c.after : c.before, target = dir === "undo" ? c.before : c.after;
    const i = out.findIndex((x) => x.id === c.id);
    if (!same(out[i], expect)) return null;
    if (!target) out = out.filter((x) => x.id !== c.id);
    else if (i >= 0) out = out.map((x) => (x.id === c.id ? target : x));
    else {
      const at = Math.min(Math.max(dir === "undo" ? c.beforeIndex : c.afterIndex, 0), out.length);
      out = [...out.slice(0, at), target, ...out.slice(at)];
    }
  }
  return out;
}

/** The Map with the step undone or redone, or null when the step no longer applies (any touched item was changed elsewhere). */
export function applyStep(map: MapRecord, step: MapStep, dir: Direction): MapRecord | null {
  // Restore deletes lowest index first, so each item lands back where it stood.
  const order = <T>(cs: ItemChange<T>[]) => [...cs].sort((a, b) => (dir === "undo" ? a.beforeIndex - b.beforeIndex : a.afterIndex - b.afterIndex));
  const lines = applyItems(map.lines, order(step.lines), dir);
  const markers = applyItems(map.markers, order(step.markers), dir);
  const tokens = applyItems(map.tokens, order(step.tokens), dir);
  if (!lines || !markers || !tokens) return null;
  const { partyToken: current, ...rest } = map;
  let party = current;
  if (step.party) {
    if (!same(current, dir === "undo" ? step.party.after : step.party.before)) return null;
    party = dir === "undo" ? step.party.before : step.party.after;
  }
  return { ...rest, lines, markers, tokens, ...(party ? { partyToken: party } : {}) };
}

function mergeItems<T>(older: ItemChange<T>[], newer: ItemChange<T>[]): ItemChange<T>[] {
  const out = older.map((o) => {
    const n = newer.find((x) => x.id === o.id);
    return n ? { ...o, after: n.after, afterIndex: n.afterIndex } : o;
  });
  return [...out, ...newer.filter((n) => !older.some((o) => o.id === n.id))].filter((c) => !same(c.before, c.after));
}

/** One step doing what `older` then `newer` did: the oldest `before`, the newest `after`. Null when together they changed nothing. */
export function mergeSteps(older: MapStep, newer: MapStep): MapStep | null {
  const lines = mergeItems(older.lines, newer.lines), markers = mergeItems(older.markers, newer.markers), tokens = mergeItems(older.tokens, newer.tokens);
  const p = older.party && newer.party ? { before: older.party.before, after: newer.party.after } : older.party ?? newer.party;
  const party = p && !same(p.before, p.after) ? p : undefined;
  const l = older.location && newer.location ? { ...older.location, after: newer.location.after } : older.location ?? newer.location;
  const location = l && l.before !== l.after ? l : undefined;
  if (!lines.length && !markers.length && !tokens.length && !party) return null;
  return { label: older.label, lines, markers, tokens, ...(party ? { party } : {}), ...(location ? { location } : {}), ...(newer.merge ? { merge: newer.merge } : {}) };
}

/** One Map's steps in this window: oldest first. */
export interface UndoStacks { undo: MapStep[]; redo: MapStep[]; }
export const emptyUndo = (): UndoStacks => ({ undo: [], redo: [] });

/** A new edit: added to undo (the oldest falls off past the cap); redo is cleared. A step with the same merge key as the newest one,
 *  written within MERGE_MS of it, merges into it instead (and the step goes when together they changed nothing). */
export function pushStep(h: UndoStacks, step: MapStep): UndoStacks {
  const top = h.undo[h.undo.length - 1];
  if (step.merge && top?.merge?.key === step.merge.key && step.merge.at - top.merge.at <= MERGE_MS) {
    const merged = mergeSteps(top, step), rest = h.undo.slice(0, -1);
    return { undo: merged ? [...rest, merged] : rest, redo: [] };
  }
  return { undo: [...h.undo, step].slice(-UNDO_CAP), redo: [] };
}

/** A step that merges with no later write. */
const unmerged = (s: MapStep): MapStep => { if (!s.merge) return s; const { merge: _done, ...rest } = s; return rest; };

/** Ends the newest step's merging (its field lost focus): the next write is a step of its own. */
export function endMerge(h: UndoStacks): UndoStacks {
  const top = h.undo[h.undo.length - 1];
  return top?.merge ? { ...h, undo: [...h.undo.slice(0, -1), unmerged(top)] } : h;
}

/** The step with the party location change a Party Token move caused. A step that already holds one (an earlier write merged into it) keeps
 *  its oldest `before`, so undo puts back the location from before the first write, not an intermediate one. No change at all drops it. */
export function withLocation(step: MapStep, location: NonNullable<MapStep["location"]>): MapStep {
  const next = step.location ? { ...location, before: step.location.before } : location;
  const { location: _old, ...rest } = step;
  return next.before === next.after ? rest : { ...rest, location: next };
}

/** What a step leaves on the Map after going `dir`: the touched items that then exist, and the Party Token if it was touched and exists. */
export function touched(step: MapStep, dir: Direction): { lines: MapLine[]; markers: MapMarker[]; tokens: MapToken[]; partyToken?: MapPoint } {
  const side = <T>(cs: ItemChange<T>[]) => cs.map((c) => (dir === "undo" ? c.before : c.after)).filter((x): x is T => !!x);
  const party = step.party && (dir === "undo" ? step.party.before : step.party.after);
  return { lines: side(step.lines), markers: side(step.markers), tokens: side(step.tokens), ...(party ? { partyToken: party } : {}) };
}

/** Undoes or redoes the newest step on `dir`'s stack that still applies, dropping the ones above it that no longer do. */
function applyNewest(h: UndoStacks, map: MapRecord, dir: Direction): { stacks: UndoStacks; map: MapRecord; step: MapStep } | null {
  const from = dir === "undo" ? [...h.undo] : [...h.redo], to = dir === "undo" ? h.redo : h.undo;
  while (from.length) {
    const step = from.pop()!, next = applyStep(map, step, dir);
    if (!next) continue; // changed elsewhere: dropped, try the one before
    const done = unmerged(step); // an undone or redone step never merges with a later write
    const moved = [...to, done].slice(-UNDO_CAP);
    return { map: next, step: done, stacks: dir === "undo" ? { undo: from, redo: moved } : { undo: moved, redo: from } };
  }
  return null;
}
/** Undo the newest step that still applies (dropping the ones that don't); null when none does. */
export const undoStep = (h: UndoStacks, map: MapRecord) => applyNewest(h, map, "undo");
export const redoStep = (h: UndoStacks, map: MapRecord) => applyNewest(h, map, "redo");
