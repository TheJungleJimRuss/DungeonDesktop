import { useRef, useState } from "react";
import type { MapLine } from "../storage/maps";
import { mapLinePoints, scaleFactor, scaleLine } from "./areas";
import type { Bounds, Pt } from "./geometry";
import { PARTY_ITEM, hasItem, type MapItems, type SelItem, type SelKind } from "./selection";
import { scalePoint, scaleSquare, selectionBounds, selectionDelta } from "./selectionMove";

const DRAG_SLOP_PX = 3; // a press that moves less than this is a click (the panel's PAN_SLOP_PX)
const SCALE_MIN_PX = 4; // a scale never shrinks the selection's larger side below this on screen

type ClientPoint = { clientX: number; clientY: number };
interface Options {
  map: MapItems;
  sel: SelItem[];
  /** Select tool, 2+ selected, and neither Subtract shape nor a Notch waiting. Read when a gesture starts and when the box is drawn. */
  enabled: () => boolean;
  pxPerSquare: number;
  /** The shown grid step to snap a drag to (squares), or false. */
  snap: () => number | false;
  svg: React.RefObject<SVGSVGElement | null>;
  worldFree: (e: ClientPoint) => Pt | null;
  toLocal: (p: Pt) => Pt;
  toWorld: (p: Pt) => Pt;
  /** Saves a drag (one undo step); resolves once written. */
  onMove: (items: SelItem[], by: Pt) => Promise<unknown>;
  /** Saves a scale by `k` about `centre` (one undo step); resolves once written. */
  onScale: (items: SelItem[], centre: Pt, k: number) => Promise<unknown>;
  /** A press on a selected item that never moved: a plain click on it. */
  onClick: (item: SelItem) => void;
}

/** The selected item an element belongs to (Area fill, Line, Marker, Token, Party Token), or null. */
function itemAt(target: EventTarget | null): SelItem | null {
  const el = target as Element | null, at = (q: string) => el?.closest?.(q);
  const id = (q: string, attr: string) => at(q)!.getAttribute(attr)!;
  return at("[data-area]") ? { kind: "line", id: id("[data-area]", "data-area") }
    : at("[data-line]") ? { kind: "line", id: id("[data-line]", "data-line") }
    : at("[data-marker]") ? { kind: "marker", id: id("[data-marker]", "data-marker") }
    : at("[data-token]") ? { kind: "token", id: id("[data-token]", "data-token") }
    : at(".party-token") ? PARTY_ITEM : null;
}

/** Selection drag and selection scale (spec 0016), with 2+ selected in the Select tool. A press on any selected item and a drag moves the
 *  whole selection by `by` (squares, snapped by selectionDelta); the scale box's corner handles scale it by `scale.k` about the stored union
 *  box's centre. Both are shown live (livePoint, liveLine, scaleBox) and saved on release as one step. */
export function useSelectionDrag(o: Options) {
  const { sel } = o;
  // The drag lives in a ref, so the release sees the last move.
  const press = useRef<{ sx: number; sy: number; from: Pt; item: SelItem; by: Pt | null; cancelled: boolean } | null>(null);
  const [by, setBy] = useState<Pt | null>(null);
  const swallowClick = useRef(false); // the click that ends a gesture is handled by the gesture
  const [scale, setScale] = useState<{ centre: Pt; size: number; from: Pt; k: number } | null>(null);
  const plus = (p: Pt, d: Pt) => ({ x: p.x + d.x, y: p.y + d.y });
  const picked = (kind: SelKind, id: string) => hasItem(sel, { kind, id });
  /** Where a selected Marker point (or Token square, `square`) is drawn mid drag or scale. */
  const livePoint = <T extends Pt>(kind: SelKind, id: string, p: T, square = false): T =>
    by && picked(kind, id) ? { ...p, ...plus(p, by) }
    : scale && picked(kind, id) ? (square ? scaleSquare : scalePoint)(p, scale.centre, scale.k) : p;
  /** A selected Line as drawn mid drag or scale; null when the gesture does not move it. */
  const liveLine = (l: MapLine): MapLine | null =>
    by && picked("line", l.id) ? mapLinePoints(l, (p) => plus(p, by))
    : scale && picked("line", l.id) ? scaleLine(l, scale.centre, scale.k) : null;
  const stored = () => (o.enabled() ? selectionBounds(o.map, sel) : null); // the selection's union box (world squares)
  /** The scale box as drawn mid gesture (anchor-relative); null when there is none. */
  const scaleBox = (): Bounds | null => {
    const b = stored();
    if (!b) return null;
    const f = (p: Pt) => (by ? plus(p, by) : scale ? scalePoint(p, scale.centre, scale.k) : p);
    const a = o.toLocal(f({ x: b.x0, y: b.y0 })), c = o.toLocal(f({ x: b.x1, y: b.y1 }));
    return { x0: a.x, y0: a.y, x1: c.x, y1: c.y };
  };

  const cancelDrag = () => { if (press.current) press.current.cancelled = true; setBy(null); };
  const cancelScale = () => setScale(null);
  // Capture phase on the canvas, so the item's own press (select, single drag, pan) never starts. Without pointer geometry (jsdom) it never starts.
  const canvas = {
    onPointerDownCapture: (e: React.PointerEvent) => {
      swallowClick.current = false;
      if (!o.enabled() || e.shiftKey || e.button !== 0) return;
      const hit = itemAt(e.target), item = hit && hasItem(sel, hit) ? hit : null, from = item && o.worldFree(e);
      if (!item || !from) return;
      e.stopPropagation();
      o.svg.current?.setPointerCapture?.(e.pointerId);
      press.current = { sx: e.clientX, sy: e.clientY, from, item, by: null, cancelled: false };
    },
    onPointerMoveCapture: (e: React.PointerEvent) => {
      const g = press.current;
      if (!g) return;
      e.stopPropagation();
      if (g.cancelled || (!g.by && Math.hypot(e.clientX - g.sx, e.clientY - g.sy) < DRAG_SLOP_PX)) return;
      const p = o.worldFree(e);
      if (!p) return;
      g.by = selectionDelta({ x: p.x - g.from.x, y: p.y - g.from.y }, sel, o.snap());
      setBy(g.by);
    },
    onPointerUpCapture: (e: React.PointerEvent) => {
      const g = press.current;
      if (!g) return;
      e.stopPropagation();
      press.current = null;
      swallowClick.current = true;
      if (g.cancelled) return; // Esc mid-drag: nothing moves, nothing is clicked
      if (!g.by) { o.onClick(g.item); return; } // a press that never moved is a plain click on that item: it alone becomes the selection
      if (!g.by.x && !g.by.y) { setBy(null); return; }
      void o.onMove(sel, g.by).then(() => setBy(null));
    },
    onPointerCancelCapture: (e: React.PointerEvent) => { if (press.current) { e.stopPropagation(); cancelDrag(); press.current = null; } },
    onClickCapture: (e: React.MouseEvent) => { if (swallowClick.current) { swallowClick.current = false; e.stopPropagation(); } },
  };
  const factor = (s: NonNullable<typeof scale>, at: Pt) => scaleFactor(s.centre, s.from, o.toWorld(at), s.size, SCALE_MIN_PX / o.pxPerSquare);
  /** Props for the selection's ScaleHandles (points anchor-relative). */
  const handles = {
    onStart: (at: Pt) => {
      const b = stored();
      if (!b) return;
      setScale({ centre: { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }, size: Math.max(b.x1 - b.x0, b.y1 - b.y0), from: o.toWorld(at), k: 1 });
    },
    onMove: (at: Pt) => { if (scale) setScale({ ...scale, k: factor(scale, at) }); },
    onCancel: cancelScale,
    onDrop: (at: Pt) => {
      if (!scale) return; // cancelled with Esc
      const k = factor(scale, at);
      if (k === 1) { setScale(null); return; }
      void o.onScale(sel, scale.centre, k).then(() => setScale(null));
    },
  };
  /** A drag pressed or a scale running (arrow-key nudges wait). Read at render. */
  const busy = !!press.current || !!scale;
  return { by, scale, livePoint, liveLine, scaleBox, busy, cancelDrag, cancelScale, canvas, handles };
}
