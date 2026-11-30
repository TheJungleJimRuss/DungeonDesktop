import { useEffect, useRef, useState } from "react";
import type { MapRecord } from "../storage/maps";
import { useShortcutClaim } from "../shortcuts/shortcuts";
import { clipSize, copyItems, pasteClip, readClip, writeClip, type ShownNames } from "./clipboard";
import type { Pt } from "./geometry";
import { COPY_KEYS, CUT_KEYS, PASTE_KEYS } from "./keys";
import { deleteItems, hasItem, type SelItem } from "./selection";
import type { MapStep } from "./undo";

const NOTE_MS = 3000; // how long a Map clipboard message ("Copied 2 items", "Nothing copied") stays
export const itemCount = (n: number) => `${n} ${n === 1 ? "item" : "items"}`;

type ClientPoint = { clientX: number; clientY: number };
interface Options {
  map: MapRecord;
  sel: SelItem[];
  pxPerSquare: number;
  /** The view centre (world squares): where a paste lands when the pointer is off the Map. */
  centre: Pt;
  shown: ShownNames;
  worldFree: (e: ClientPoint) => Pt | null;
  /** A Map edit as one undo step (the panel's `change`). */
  edit: (fn: (m: MapRecord) => MapRecord, label: string) => Promise<MapStep | null>;
  /** After a cut: what stays selected (the Party Token is never cut). */
  onCut: (rest: SelItem[]) => void;
  /** Before a paste is written (the panel goes back to Select and drops a draft). */
  onPaste: () => void;
  /** The paste's step, once written (its items become the selection). */
  onPasted: (step: MapStep | null) => void;
}

/** The Map clipboard (spec 0016): Cmd/Ctrl+C copies the selection (never the Party Token), X cuts it (one undo step), V pastes the window's
 *  clip centred on the pointer (the view centre when the pointer is off the Map) as one undo step. `note` is the last message for the
 *  status line; `trackPointer` / `forgetPointer` follow the pointer over the canvas. */
export function useMapClipboard(o: Options) {
  const [note, setNote] = useState<string | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const showClipNote = (text: string) => { setNote(text); window.clearTimeout(noteTimer.current); noteTimer.current = window.setTimeout(() => setNote(null), NOTE_MS); };
  const copyToClip = (items: SelItem[]) => {
    const clip = copyItems(o.map, items, o.pxPerSquare, o.shown);
    if (!clip) { showClipNote("Nothing to copy"); return null; }
    writeClip(clip);
    return clip;
  };
  const copy = (items: SelItem[] = o.sel) => { const clip = copyToClip(items); if (clip) showClipNote(`Copied ${itemCount(clipSize(clip))}`); };
  const cut = (items: SelItem[] = o.sel) => {
    if (!copyToClip(items)) return;
    const gone = items.filter((s) => s.kind !== "party"); // the Party Token is never copied, so it stays
    o.onCut(o.sel.filter((s) => !hasItem(gone, s)));
    void o.edit((m) => deleteItems(m, gone), `Cut ${itemCount(gone.length)}`);
    showClipNote(`Cut ${itemCount(gone.length)}`);
  };
  const pointer = useRef<ClientPoint | null>(null); // the last pointer position over the canvas (client pixels)
  const paste = () => {
    const clip = readClip();
    if (!clip) { showClipNote("Nothing copied"); return; }
    const at = (pointer.current && o.worldFree(pointer.current)) ?? o.centre;
    o.onPaste();
    void o.edit((m) => pasteClip(m, clip, at, o.pxPerSquare).map, `Paste ${itemCount(clipSize(clip))}`).then(o.onPasted);
  };
  const any = o.sel.length > 0;
  for (const k of COPY_KEYS) useShortcutClaim(k, any, () => copy()); // fixed lists, so the hooks run in the same order every render
  for (const k of CUT_KEYS) useShortcutClaim(k, any, () => cut());
  for (const k of PASTE_KEYS) useShortcutClaim(k, true, paste);
  return {
    note, copy, cut, paste,
    trackPointer: (e: ClientPoint) => { pointer.current = { clientX: e.clientX, clientY: e.clientY }; },
    forgetPointer: () => { pointer.current = null; },
  };
}
