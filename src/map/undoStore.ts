import { useSyncExternalStore } from "react";
import { getCampaign, setPartyLocation } from "../storage/campaigns";
import { updateMap, type MapRecord } from "../storage/maps";
import { diffMap, emptyUndo, endMerge, pushStep, redoStep, undoStep, withLocation, type Direction, type MapStep, type MergeKey, type UndoStacks } from "./undo";

/** Map undo, this window's steps per Map id (spec 0016): in memory only, so a reload clears them and another tab never sees them. */
const stores = new Map<string, UndoStacks>();
const listeners = new Set<() => void>();
const EMPTY = emptyUndo();
const get = (mapId: string) => stores.get(mapId) ?? EMPTY;
const set = (mapId: string, h: UndoStacks) => { stores.set(mapId, h); listeners.forEach((f) => f()); };

/** Records one Map panel write as a step (nothing when no Line, Marker, Token or the Party Token changed). A new step clears redo.
 *  With a merge key (fieldMergeKey, nudgeMergeKey) it merges into the newest step while writes with that key keep coming (see pushStep).
 *  Returns the newest undo step afterwards (the merged one), or null when nothing was recorded. */
export function recordStep(mapId: string, before: MapRecord, after: MapRecord, label?: string, mergeKey?: MergeKey): MapStep | null {
  const step = diffMap(before, after, label);
  if (!step) return null;
  const h = pushStep(get(mapId), mergeKey ? { ...step, merge: { key: mergeKey, at: Date.now() } } : step);
  set(mapId, h);
  return h.undo[h.undo.length - 1] ?? null;
}

/** A Map panel edit: `fn` runs on the stored Map and the difference becomes one undo step; resolves to that step (null: none). */
export async function editMap(mapId: string, fn: (m: MapRecord) => MapRecord, label?: string, mergeKey?: MergeKey): Promise<MapStep | null> {
  let step: MapStep | null = null;
  await updateMap(mapId, fn, (before, after) => { step = recordStep(mapId, before, after, label, mergeKey); });
  return step;
}

/** The field being written lost focus: its next write is a step of its own. */
export const endMapMerge = (mapId: string) => { const h = get(mapId); const next = endMerge(h); if (next !== h) set(mapId, next); };

/** Adds the party location change a Party Token move caused to that move's step (still the step on the undo stack). A step merged from
 *  several writes keeps the location from before the first one (see withLocation). */
export function noteLocation(mapId: string, step: MapStep, location: NonNullable<MapStep["location"]>): void {
  const h = get(mapId);
  if (h.undo.includes(step)) set(mapId, { ...h, undo: h.undo.map((s) => (s === step ? withLocation(s, location) : s)) });
}

async function applyNewestStep(mapId: string, dir: Direction): Promise<MapStep | null> {
  if (!(dir === "undo" ? get(mapId).undo : get(mapId).redo).length) return null; // nothing to do: no read, no write
  let done: MapStep | null = null;
  await updateMap(mapId, (m) => {
    const h = get(mapId), r = dir === "undo" ? undoStep(h, m) : redoStep(h, m);
    // None still applies: every remaining step was changed elsewhere, so they are all dropped (and the Map is left unwritten).
    if (!r) { set(mapId, dir === "undo" ? { ...h, undo: [] } : { ...h, redo: [] }); return m; }
    set(mapId, r.stacks);
    done = r.step;
    return r.map;
  });
  const loc = (done as MapStep | null)?.location;
  if (loc) {
    // The party location goes back only if nothing else moved the party since.
    const expect = dir === "undo" ? loc.after : loc.before, target = dir === "undo" ? loc.before : loc.after;
    if (((await getCampaign(loc.campaignId))?.partyLocationId ?? null) === expect) await setPartyLocation(loc.campaignId, target);
  }
  return done;
}
/** Undo the newest step on this Map that still applies; resolves to it (null: nothing to undo). Records no new step. */
export const undoMap = (mapId: string) => applyNewestStep(mapId, "undo");
export const redoMap = (mapId: string) => applyNewestStep(mapId, "redo");

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f); }; };
/** The labels of the next undo and redo on this Map (undefined: nothing to do). */
export function useMapUndo(mapId: string): { undo?: string; redo?: string } {
  const h = useSyncExternalStore(subscribe, () => get(mapId));
  return { undo: h.undo[h.undo.length - 1]?.label, redo: h.redo[h.redo.length - 1]?.label };
}
