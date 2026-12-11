import { useEffect, useMemo, useRef, useState } from "react";
import { registerPanel, type PanelProps } from "./registry";
import { Loading, EmptyState } from "../ui/PanelStates";
import {
  createMap, deleteMap, freeSquare, readLastMapId, onMapViewWrite, readMapView, updateMap, useMaps, withCombatantTokens, writeLastMapId, writeMapView,
  type MapLine, type MapMarker, type MapRecord, type SegmentKind, type MapToken, type MapView,
} from "../storage/maps";
import { useActiveEncounter } from "../storage/encounters";
import { activeSlot, isDefeated, type Encounter } from "../combat/rules";
import { useTurnFade } from "../theme/motion";
import { pickCombatant, useCombatPick } from "../combat/combatSelection";
import { distanceSquares, formatDistance, type Square } from "../battle/measure";
import { tokenLabel } from "../battle/tokens";
import { reachArea } from "../battle/speed";
import { useCombatantSpeed } from "../battle/useCombatantSpeed";
import { usePanelMode } from "../ui/PanelMode";
import { createLocation, selectLocation, useLocations } from "../storage/locations";
import { getCampaign, setPartyLocation } from "../storage/campaigns";
import { useShortcutClaim } from "../shortcuts/shortcuts";
import { routeLength } from "../map/routes";
import { LabelLayer, ScreenSized } from "../map/ScreenSized";
import { partyLocationAt, partyLocationInSquare } from "../map/party";
import { BATTLE_PX_PER_SQUARE, battleView, FEET_PER_MILE, FEET_PER_SQUARE, MILES_FROM_FEET, clampPxPerSquare, fitView, formatSquares, gridLadder, mapBounds } from "../map/scale";
import { CELL, lineLabels, lineNoun, newLine, pointerSquare, segmentsOf, splitLineAt, splitSegment, unitsPerSquare, useCanvasSize } from "../map/lines";
import { TOKEN_MIN_PX, boundsIntersect, boundsOf, fadeBySize, labelPoint, pointInPolygon, projectOnSegment, ringPath, snapToHalf, snapToStep, type Pt } from "../map/geometry";
import { anchorFor, toLocal, toWorld } from "../map/anchor";
import { LinesLayer, PointHandles } from "../map/LinesLayer";
import { DrawLayer } from "../map/DrawLayer";
import { CircleDrawLayer } from "../map/CircleDrawLayer";
import { useCircleDraw } from "../map/useCircleDraw";
import { circleToShape, newCircle } from "../map/circle";
import { LineEditor } from "../map/LineEditor";
import { AreasLayer, HoleEdges } from "../map/AreasLayer";
import { AreaEditor } from "../map/AreaEditor";
import { applyAreaCut, areaLabel, dragRadius, mapLinePoints, movePoint, scaleBasis, scaleFactor, scaleLine, withRadius } from "../map/areas";
import { CircleHandles, type CircleHandle } from "../map/CircleHandles";
import { ScaleHandles } from "../map/ScaleHandles";
import { cutArea, normaliseArea } from "../map/cut";
import { MarkersLayer } from "../map/MarkersLayer";
import { MarkerEditor } from "../map/MarkerEditor";
import { markerLabel, newMarker } from "../map/markers";
import { commitOnEnter } from "../map/fields";
import { findTargets, findView, lineBounds, lineCentre, type FindTarget } from "../map/find";
import { BATTLE_KEY, FIND_KEY, FIT_KEY, GRID_KEY, REDO_KEYS, SNAP_KEY, TOOL_KEYS, UNDO_KEYS, ariaKeys, shownKeys, type Tool } from "../map/keys";
import { INK_DEFAULTS } from "../theme/inks";
import { InkSwatches } from "../ui/InkSwatches";
import RowMenu from "../ui/RowMenu";
import { editMap, endMapMerge, noteLocation, redoMap, undoMap, useMapUndo } from "../map/undoStore";
import { fieldMergeKey, nudgeMergeKey, touched, type Direction, type MapStep, type MergeKey } from "../map/undo";
import { moveItems, scaleItems, selectionBounds, selectionNudgeStep } from "../map/selectionMove";
import { PARTY_ID, addItems, deleteItems, existing, hasItem, itemsInBox, itemsOf, selectionSummary, toggleItem, type SelItem, type SelKind } from "../map/selection";
import { useSelectionBox } from "../map/useSelectionBox";
import { useSelectionDrag } from "../map/useSelectionDrag";
import { useMapClipboard } from "../map/useMapClipboard";

const SCALE_MIN_PX = 4; // a scale never shrinks a Line's larger side below this on screen (it would become unreachable)
const PAN_SLOP_PX = 3; // a press that moves less than this is a click, not a pan (or a Token drag)
const MAX_RULER_SQUARES = 4000; // labelled ruler squares are drawn only while this few are in view; the overlay measures the rest
/** Zoom as a multiplier of battle scale: 0.5x, 1.43x, 100x. */
export const formatZoom = (pxPerSquare: number) => `${+(pxPerSquare / BATTLE_PX_PER_SQUARE).toPrecision(3)}x`;
const ZOOM_STEP = 1.5; // each click multiplies/divides the zoom
const ZOOM_MS = 150; // how long a +/- step takes
/** Animate +/- only where frames are timed and motion is allowed. jsdom has no matchMedia, so tests get the instant path. */
const canAnimate = () => typeof window.matchMedia === "function" && typeof requestAnimationFrame === "function" && !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
/** The Party Token is never drawn smaller than this on screen (px across), however far out the view is. */
export const PARTY_MIN_PX = 14;
const KEYS: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const TOOLS: [Tool, string, string][] = [
  ["select", "Select", "Select, move and edit"], ["draw", "Draw", "Draw Lines and Shapes"],
  ["circle", "Circle", "Draw a Circle: press at its centre and drag out the radius"],
  ["marker", "Marker", "Place a Marker"], ["ruler", "Ruler", "Measure a distance"],
];
const TOOL_HINTS: Record<Exclude<Tool, "select">, string> = {
  draw: "Click to add points", circle: "Press at the centre and drag out the radius", marker: "Click to place a Marker", ruler: "Press and drag, or click start then end",
};

/** One Map: toolbar, Tokens and the endless zoomable canvas. Keyed by Map id, so each Map keeps its own view.
 *  `enc` is the running Encounter when it is played on this Map: its Combatants can be linked to Tokens. */
function MapView_({ map, enc, head }: { map: MapRecord; enc?: Encounter; head?: React.ReactNode }) {
  const campaignId = map.campaignId;
  // Ids of the Combatants acting this turn (the active one, or its whole Monster group), computed once per Encounter.
  const activeIds = useMemo(() => new Set(enc ? activeSlot(enc)?.members.map((m) => m.id) : []), [enc]);
  const svg = useRef<SVGSVGElement>(null);
  const [labelLayer, setLabelLayer] = useState<SVGGElement | null>(null);
  const panning = useRef<{ x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const justPanned = useRef(false); // the click that ends a drag-pan must not select what lay under it
  // The view is where the DM is looking: centre in squares, on-screen pixels per square. A new Map opens at battle scale at (0, 0).
  const [view, setViewRaw] = useState<MapView>(() => readMapView(map.id) ?? (enc?.spot ? { centre: enc.spot, pxPerSquare: BATTLE_PX_PER_SQUARE } : battleView()));
  const anim = useRef<{ id: number; to: number; timer?: number } | null>(null); // a running +/- zoom animation and the zoom it is heading for
  const stopAnim = () => { if (anim.current) { cancelAnimationFrame(anim.current.id); clearTimeout(anim.current.timer); } anim.current = null; };
  useEffect(() => stopAnim, []);
  const setView = (v: MapView) => { stopAnim(); setViewRaw({ centre: v.centre, pxPerSquare: clampPxPerSquare(v.pxPerSquare) }); };
  useEffect(() => { writeMapView(map.id, view); }, [map.id, view]);
  // A view written from outside (starting an Encounter zoomed out sets battle scale at its spot) is adopted; our own writes are equal and change nothing.
  useEffect(() => onMapViewWrite((id, v) => {
    if (id === map.id) setViewRaw((p) => (p.pxPerSquare === v.pxPerSquare && p.centre.x === v.centre.x && p.centre.y === v.centre.y ? p : v));
  }), [map.id]);
  // Every edit made here goes through `change`: each write becomes one Map undo step (src/map/undoStore.ts), named by `label` or by what changed.
  /** Every Map edit made here: one undo step. `mergeKey` (fieldMergeKey, nudgeMergeKey) merges rapid writes into one step until they blur or pause. */
  const change = (fn: (m: MapRecord) => MapRecord, label?: string, mergeKey?: MergeKey) => editMap(map.id, fn, label, mergeKey);

  const size = useCanvasSize(svg);
  const { centre, pxPerSquare } = view;
  const livePx = useRef(pxPerSquare);
  livePx.current = anim.current ? livePx.current : pxPerSquare; // mid-animation the frames own it
  // The SVG draws in U units per square (CELL, or fewer when zoomed far out: see unitsPerSquare); its viewBox is exactly the canvas at this
  // zoom, so the Map has no edge.
  const U = unitsPerSquare(pxPerSquare);
  const vw = size.w / pxPerSquare, vh = size.h / pxPerSquare;
  // Precision: everything is drawn relative to an anchor near the view centre (squares from the anchor, never the huge world numbers), so the
  // browser's single-precision transforms stay exact however far from (0, 0) the view is. Stored data stays absolute; `L` and `W` convert.
  const A = anchorFor(centre, pxPerSquare, size.w);
  const anchorRef = useRef(A);
  anchorRef.current = A;
  const L = (p: Pt) => toLocal(p, A), W = (p: Pt) => toWorld(p, A);
  const box = { x: (centre.x - A.x - vw / 2) * U, y: (centre.y - A.y - vh / 2) * U, w: vw * U, h: vh * U };
  // Zoom is continuous (no snapping). Keeps `anchor` (a point in squares; default the centre) where it is on screen.
  const zoomTo = (px: number, from: MapView, anchor: Pt = from.centre) => {
    const next = clampPxPerSquare(px), k = next / from.pxPerSquare;
    setView({ pxPerSquare: next, centre: { x: anchor.x + (from.centre.x - anchor.x) / k, y: anchor.y + (from.centre.y - anchor.y) / k } });
  };
  // The +/- buttons and keys: a fixed step, eased over ZOOM_MS about the centre; instant when motion is reduced or frames can't be timed.
  // `livePx` is the zoom on screen right now (a frame may have moved it since this closure's render), so a step always starts from it.
  const zoomBy = (k: number) => {
    const px0 = livePx.current, from = anim.current?.to ?? px0, to = clampPxPerSquare(from * k);
    if (!canAnimate()) return zoomTo(to, { ...view, pxPerSquare: px0 });
    const start = performance.now();
    stopAnim();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ZOOM_MS), e = 1 - (1 - t) ** 3;
      const px = clampPxPerSquare(px0 * (to / px0) ** e);
      livePx.current = px;
      setViewRaw((v) => ({ centre: v.centre, pxPerSquare: px }));
      if (t < 1) anim.current = { ...anim.current!, id: requestAnimationFrame(tick) };
      else stopAnim();
    };
    // Frames stall in a hidden or throttled tab; the timer lands the step on its target anyway.
    anim.current = { id: requestAnimationFrame(tick), to, timer: window.setTimeout(() => tick(start + ZOOM_MS), ZOOM_MS + 100) };
  };
  // Cmd/Ctrl + scroll wheel (and trackpad pinch, which arrives as Ctrl + wheel) zooms about the pointer: the point under it stays put.
  // A plain wheel or trackpad swipe pans; Shift + wheel pans sideways.
  // A native listener, because React's wheel listener is passive and could not stop the page from zooming or scrolling.
  const wheelView = useRef(view);
  wheelView.current = view;
  useEffect(() => {
    const el = svg.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const cur = wheelView.current;
      // A plain wheel (or trackpad swipe) pans; Shift turns a vertical wheel sideways (some browsers already swap it into deltaX).
      if (!(e.metaKey || e.ctrlKey)) {
        const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? el.clientHeight || 500 : 1;
        let dx = e.deltaX * unit, dy = e.deltaY * unit;
        if (e.shiftKey && !dx) [dx, dy] = [dy, 0];
        if (!dx && !dy) return;
        e.preventDefault();
        setView({ pxPerSquare: cur.pxPerSquare, centre: { x: cur.centre.x + dx / cur.pxPerSquare, y: cur.centre.y + dy / cur.pxPerSquare } });
        return;
      }
      if (!e.deltaY) return;
      e.preventDefault();
      const k = Math.exp(-Math.max(-100, Math.min(100, e.deltaY)) * 0.005);
      const ctm = el.getScreenCTM?.();
      const p = ctm ? new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse()) : null;
      zoomTo(cur.pxPerSquare * k, cur, p ? toWorld({ x: p.x / unitsPerSquare(cur.pxPerSquare), y: p.y / unitsPerSquare(cur.pxPerSquare) }, anchorRef.current) : cur.centre);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  // Two neighbouring steps of the 1, 2, 5 ladder are drawn at once, crossfaded by zoom. The label, scale bar and snapping follow the
  // dominant (more visible) one, so they are always a round value. Tokens and the Party Token still sit on the base squares.
  const ladder = gridLadder(pxPerSquare);
  const gridFt = ladder.dominant;
  const gridSquares = gridFt / FEET_PER_SQUARE; // one shown grid square, in base squares
  // It has no edge: lines cover whatever is in view.
  // Grid lines sit on world multiples of the step; the positions drawn are relative to the anchor.
  const gridAt = (fromSq: number, toSq: number, stepSquares: number, anchor: number) => {
    const out: number[] = [];
    for (let i = Math.ceil(fromSq / stepSquares); i * stepSquares <= toSq + 1e-6; i++) out.push((i * stepSquares - anchor) * U);
    return out;
  };
  const gridSteps = [{ ft: ladder.lo, w: ladder.wLo }, { ft: ladder.hi, w: ladder.wHi }].filter((g) => g.w > 0.03);
  const view_ = { x0: centre.x - vw / 2, y0: centre.y - vh / 2, x1: centre.x + vw / 2, y1: centre.y + vh / 2 }; // the view in world squares
  const cols = { lo: Math.floor(view_.x0), hi: Math.ceil(view_.x1) };
  const rows = { lo: Math.floor(view_.y0), hi: Math.ceil(view_.y1) };
  const visibleSquares = (cols.hi - cols.lo) * (rows.hi - rows.lo);

  // Selection box (src/map/useSelectionBox.ts): everything drawn and wholly inside joins the selection (itemsInBox), only the Tokens drawn
  // (a removed Combatant's is hidden).
  const selBox = useSelectionBox((e) => worldFree(e), (bounds) => {
    const inBox = itemsInBox({ ...map, tokens: shown.map((x) => x.t) }, bounds, pxPerSquare);
    if (inBox.length) { clearItemModes(); setSel(addItems(sel, inBox)); }
  });

  // Pan: press on empty map or on an Area fill and drag. A press that does not move is a click (deselects on empty map, selects the Area).
  const panStart = (e: React.PointerEvent) => {
    justPanned.current = false;
    if (isShiftAdd(e) && !pending && !sub) { selBox.start(e); return; }
    panning.current = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false };
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const panMove = (e: React.PointerEvent) => {
    if (selBox.move(e)) return;
    const last = panning.current, el = svg.current;
    if (!last || !el) return;
    if (!last.moved && Math.hypot(e.clientX - last.sx, e.clientY - last.sy) < PAN_SLOP_PX) return;
    setView({ pxPerSquare, centre: { x: centre.x - (e.clientX - last.x) / pxPerSquare, y: centre.y - (e.clientY - last.y) / pxPerSquare } });
    panning.current = { ...last, x: e.clientX, y: e.clientY, moved: true };
  };
  /** Ends a pan; true when the pointer moved (so the release is not a click). */
  const panEnd = () => { const moved = selBox.end() ?? !!panning.current?.moved; panning.current = null; justPanned.current = moved; return moved; };

  // Tokens. A linked Token is its Combatant: the name comes from there, defeat marks or hides it.
  const pick = useCombatPick(campaignId);
  const turnFade = useTurnFade(); // the active-turn ring fades between Tokens (instant under reduced motion)
  const selectedId = enc && pick && pick.activeId === enc.activeId ? pick.combatantId : undefined; // lapses when the turn moves, like the Stat Block panel
  const shown = map.tokens.flatMap((t) => {
    const c = enc && t.combatantId ? enc.combatants.find((x) => x.id === t.combatantId) : undefined;
    if (!c) return [{ t, name: t.name, defeated: false, selected: false, linked: false }];
    if (isDefeated(c) && enc!.defeatMode === "remove") return [];
    return [{ t, name: c.name, defeated: isDefeated(c), selected: c.id === selectedId, linked: true }];
  });
  // Speed ring: only the selected Token, drawn from where it stands (it stays put while dragging, so the drop can be judged). Needs a Map in feet.
  const selectedToken = shown.find((x) => x.selected && !x.defeated)?.t;
  const speedFeet = useCombatantSpeed(campaignId, enc?.combatants.find((c) => c.id === selectedToken?.combatantId));
  // The Map selection: Lines (every kind), Markers, Tokens and the Party Token, in the order picked. A click selects one thing; Shift-click
  // in the Select tool adds or removes one. With exactly one item, `selLine` / `selMarker` / `selToken` name it and every single-item editor
  // and tool works as it always has; with more, those are null and the side editor shows the "N selected" summary.
  const [selRaw, setSel] = useState<SelItem[]>([]);
  const sel = existing(selRaw, map); // a delete elsewhere drops items
  const single = sel.length === 1 ? sel[0] : null, multi = sel.length > 1;
  const selLine = single?.kind === "line" ? single.id : null, selMarker = single?.kind === "marker" ? single.id : null;
  const selToken = single?.kind === "token" ? single.id : null, selParty = single?.kind === "party";
  const selIds = new Set(sel.map((s) => s.id));
  const selectOnly = (kind: SelKind, id: string) => setSel([{ kind, id }]);
  /** The single-item states (segment, Hole, Subtract shape, Notch, a refused point drag) lapse; `keepSegment` keeps the selected segment. */
  const clearItemModes = (keepSegment = false) => {
    if (!keepSegment) setSelSeg(null);
    setSelPoint(null);
    setSelHole(null); setSubtract(null); setNotch(null); setDragRefused(null);
  };
  /** Shift-click in the Select tool: add or remove one item. Single-item states lapse. */
  const toggle = (kind: SelKind, id: string) => { clearItemModes(); setSel(toggleItem(sel, { kind, id })); };
  /** Shift held in the Select tool: a click adds to (or removes from) the selection instead of replacing it. */
  const isShiftAdd = (e?: { shiftKey?: boolean }) => !!e?.shiftKey && tool === "select";
  const select = (t: MapToken, e?: { shiftKey?: boolean }) => {
    if (isShiftAdd(e)) { toggle("token", t.id); return; }
    selectOnly("token", t.id);
    if (enc && t.combatantId) pickCombatant(campaignId, { combatantId: t.combatantId, activeId: enc.activeId });
  };
  const selectParty = (e?: { shiftKey?: boolean }) => (isShiftAdd(e) ? toggle("party", PARTY_ID) : selectOnly("party", PARTY_ID));
  const patchToken = (id: string, p: Partial<MapToken>, mergeKey?: MergeKey) => change((m) => ({ ...m, tokens: m.tokens.map((t) => (t.id === id ? { ...t, ...p } : t)) }), undefined, mergeKey);
  // A Token drag: (x, y) is the square shown; (sx, sy) where the press began on screen. Until the pointer moves PAN_SLOP_PX it is a click (selects, never moves).
  const [drag, setDrag] = useState<{ id: string; x: number; y: number; sx: number; sy: number; moved: boolean } | null>(null);
  const dragTo = (id: string, e: React.PointerEvent) => {
    if (drag?.id !== id) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < PAN_SLOP_PX) return;
    const q = square(e); if (q) setDrag({ ...drag, ...q, moved: true });
  };
  const [name, setName] = useState("");
  const [color, setColor] = useState<string>(INK_DEFAULTS.token);
  // New Tokens land in view, from the square at the view centre (scanning rightwards), not at (0, 0) miles away.
  const nearView = { x: Math.floor(centre.x), y: Math.floor(centre.y) };
  const addToken = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    void change((m) => ({ ...m, tokens: [...m.tokens, { id: crypto.randomUUID(), name: name.trim(), color, ...freeSquare(m, nearView) }] }));
    setName("");
  };
  const placed = new Set(map.tokens.map((t) => t.combatantId));
  /** Link a Token to a Combatant (it then follows that name), or unlink it (it keeps the name it showed as its own). */
  const relink = (t: MapToken, current: string, combatantId: string) => {
    const c = enc?.combatants.find((x) => x.id === combatantId);
    void patchToken(t.id, c ? { combatantId: c.id, name: c.name } : { combatantId: undefined, name: current });
  };
  const nudge = (t: MapToken, e: React.KeyboardEvent) => {
    const d = KEYS[e.key];
    if (!d || (multi && selIds.has(t.id))) return; // part of a Map selection: the selection nudge takes the key
    e.preventDefault();
    void change((m) => ({ ...m, tokens: m.tokens.map((k) => (k.id === t.id ? { ...k, x: k.x + d[0], y: k.y + d[1] } : k)) })); // deltas, so key repeats never lose a step
  };
  // Party Token: one per Map, in the Token layer. Arriving on a linked Marker or Area (after a drop or an arrow step) sets the party location; leaving it elsewhere or removing it changes nothing.
  // The move's undo step also records the party location it changed, so undo puts both back.
  const arrive = async (at: Square, step: MapStep | null) => {
    // Zoomed out a Marker icon covers many squares, so a drop anywhere on the icon (pixel hit radius) counts too.
    const loc = partyLocationInSquare(map, at) ?? partyLocationAt(map, { x: at.x + 0.5, y: at.y + 0.5 }, livePx.current);
    if (!loc) return;
    const before = (await getCampaign(campaignId))?.partyLocationId ?? null;
    if (before === loc) return;
    await setPartyLocation(campaignId, loc);
    if (step) noteLocation(map.id, step, { campaignId, before, after: loc });
  };
  const moveParty = async (to: (cur: Square) => Square) => {
    let at: Square | undefined;
    const step = await change((m) => { if (!m.partyToken) return m; at = to(m.partyToken); return { ...m, partyToken: at }; }); // from the stored square, so key repeats never lose a step
    if (at) await arrive(at, step);
  };
  const nudgeParty = (e: React.KeyboardEvent) => {
    const d = KEYS[e.key];
    if (!d || (multi && selIds.has(PARTY_ID))) return;
    e.preventDefault();
    void moveParty((c) => ({ x: c.x + d[0], y: c.y + d[1] }));
  };
  // Pointer to square through the SVG's own transform: the canvas is letterboxed, so the element box is not the drawing's box.
  const square = (e: React.PointerEvent): Square | null => {
    const el = svg.current, ctm = el?.getScreenCTM?.();
    if (!el || !ctm) return null;
    const pt = el.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const p = pt.matrixTransform(ctm.inverse());
    return { x: Math.floor(p.x / U + A.x), y: Math.floor(p.y / U + A.y) }; // snaps to squares, grid shown or not
  };
  // Ruler: transient, never saved, measures in the Map's unit. `locked` = the end is chosen. Ends are points in squares that snap to the
  // nearest centre, corner or edge midpoint of the shown grid's squares (unless Snap to grid is off); without pointer geometry (jsdom) a square's own target gives its centre.
  const [tool, setTool] = useState<Tool>("select");
  const ruler = tool === "ruler";
  const [rule, setRule] = useState<{ a: Pt; b: Pt; locked: boolean } | null>(null);
  const rulerAt = (e: { clientX: number; clientY: number }, q?: Square): Pt | null => {
    const p = worldFree(e);
    return p ? (map.snapToGrid !== false ? snapToHalf(p, gridSquares) : p) : q ? { x: q.x + 0.5, y: q.y + 0.5 } : null;
  };
  const same = (p: Pt, q: Pt) => p.x === q.x && p.y === q.y;
  // Click start then end, or press at one point and release at another.
  const rulerDown = (q: Pt | null) => { if (q && (!rule || rule.locked)) setRule({ a: q, b: q, locked: false }); };
  const rulerOver = (q: Pt | null) => { if (q && rule && !rule.locked && !same(q, rule.b)) setRule({ ...rule, b: q }); };
  const rulerEnd = (q: Pt | null, e?: { shiftKey?: boolean }) => { if (q && rule && !rule.locked && !same(q, rule.a)) { setRule({ ...rule, b: q, locked: true }); backToSelect(e); } };
  const pickTool = (t: Tool) => { setTool((cur) => (cur === t && t !== "select" ? "select" : t)); setRule(null); setDraft([]); circleDraw.cancel(); setSubtract(null); setSel([]); };
  // Finishing an action (a Line, a Marker, a measurement) goes back to Select, unless Shift is held: then the tool stays for another.
  const shiftHeld = useRef(false);
  useEffect(() => {
    const on = (e: KeyboardEvent) => { shiftHeld.current = e.shiftKey; };
    const off = () => { shiftHeld.current = false; };
    window.addEventListener("keydown", on); window.addEventListener("keyup", on); window.addEventListener("blur", off);
    return () => { window.removeEventListener("keydown", on); window.removeEventListener("keyup", on); window.removeEventListener("blur", off); };
  }, []);
  /** True when the action just finished should leave the tool (and the caller then selects what it made). */
  const backToSelect = (e?: { shiftKey?: boolean }) => {
    if (e?.shiftKey || shiftHeld.current) return false;
    setTool("select");
    return true;
  };
  const measured = rule && formatSquares(distanceSquares(rule.a, rule.b));

  // Lines and Shapes: drawn with the Draw tool, selected with Select. `draft` is the Line being drawn (not saved until finished).
  const labels = lineLabels(map.lines);
  const [draft, setDraft] = useState<Pt[]>([]);
  const [selSeg, setSelSeg] = useState<number | null>(null);
  // A Route's picked point (a click on its handle without a drag), where Split route here splits it in two.
  const [selPointRaw, setSelPoint] = useState<{ id: string; index: number } | null>(null);
  // Drags in progress, shown live and saved on release: one point of a Line or of an Area's Hole `hole` (`moved`), or a whole Area (`shift`).
  const [moved, setMoved] = useState<{ id: string; hole?: number; index: number; at: Pt } | null>(null);
  const [shift, setShift] = useState<{ id: string; by: Pt } | null>(null);
  // A corner-handle scale (`scaling`): factor `k` about `centre` (world space, the centre of the stored points' box); `from` is where the press began.
  const [scaling, setScaling] = useState<{ id: string; centre: Pt; size: number; from: Pt; k: number } | null>(null);
  // A lone Circle's handle drag (spec 0017): its centre handle moves it by `to - from`; its radius handle sets the radius to the pointer's
  // distance from the centre (never below half SCALE_MIN_PX across). World space, unsnapped; saved on release, Esc cancels.
  const [circleEdit, setCircleEdit] = useState<{ id: string; handle: CircleHandle; from: Pt; to: Pt } | null>(null);
  const circleEdited = (l: MapLine, e: NonNullable<typeof circleEdit>): MapLine => !l.circle ? l
    : e.handle === "centre" ? mapLinePoints(l, (p) => ({ x: p.x + e.to.x - e.from.x, y: p.y + e.to.y - e.from.y }))
    : withRadius(l, dragRadius(l.circle, e.to, SCALE_MIN_PX / 2 / pxPerSquare));
  // Selection drag and selection scale (2+ selected, Select tool): src/map/useSelectionDrag.ts. One undo step on release; a Party Token in the
  // selection that lands on a linked Marker or Area sets the party location.
  const transformSelection = (fn: (m: MapRecord) => MapRecord, label: string, mergeKey?: MergeKey) => {
    let at: Square | undefined;
    return change((m) => {
      const next = fn(m), p = next.partyToken, q = m.partyToken;
      at = p && (!q || p.x !== q.x || p.y !== q.y) ? p : undefined;
      return next;
    }, label, mergeKey).then((step) => (at ? arrive(at, step) : undefined));
  };
  const moveSelection = (items: SelItem[], by: Pt, mergeKey?: MergeKey) => transformSelection((m) => moveItems(m, items, by), `Move ${items.length} items`, mergeKey);
  const selDrag = useSelectionDrag({
    map, sel, enabled: () => tool === "select" && multi && !pending && !sub, pxPerSquare, snap: () => snapping && gridSquares, svg,
    worldFree: (e) => worldFree(e), toLocal: L, toWorld: W,
    onMove: (items, by) => moveSelection(items, by),
    onScale: (items, centre, k) => transformSelection((m) => scaleItems(m, items, centre, k), `Scale ${items.length} items`),
    onClick: ({ kind, id }) => {
      if (kind === "line") pickLine(id);
      else if (kind === "marker") pickMarker(id);
      else if (kind === "party") selectParty();
      else { const t = map.tokens.find((k) => k.id === id); if (t) select(t); }
    },
  });
  const plus = (p: Pt, by: Pt) => ({ x: p.x + by.x, y: p.y + by.y });
  const live = (l: MapLine): MapLine => moved?.id === l.id ? movePoint(l, moved.hole, moved.index, moved.at)
    : shift?.id === l.id ? mapLinePoints(l, (p) => plus(p, shift.by))
    : circleEdit?.id === l.id ? circleEdited(l, circleEdit)
    : selDrag.liveLine(l) ?? (scaling?.id === l.id ? scaleLine(l, scaling.centre, scaling.k) : l);
  // Only what meets the view is rendered (a margin covers strokes and badges, which are in screen pixels).
  const near = (px: number) => px / pxPerSquare; // a margin in screen pixels, in squares
  const worldLines = map.lines.map(live).filter((l) => l.points.length > 0 && boundsIntersect(boundsOf(l.points), view_, near(20)));
  const liveLines = worldLines.map((l) => mapLinePoints(l, L)); // handed to the layers relative to the anchor (an Area's Holes too)
  // An Area's label point, found on the stored (world) arrays so labelPoint's per-array cache hits on every render, then made anchor-relative.
  const worldById = new Map(worldLines.map((l) => [l.id, l]));
  const areaLabelAt = (id: string) => { const w = worldById.get(id)!; return L(labelPoint(w.points, w.area?.holes)); };
  const fullIds = new Set([...sel.filter((s) => s.kind === "line").map((s) => s.id), moved?.id, shift?.id, scaling?.id, circleEdit?.id].filter((x): x is string => !!x)); // selected or being dragged: never faded
  const selected = map.lines.find((l) => l.id === selLine);
  const selPoint = selected?.route && selPointRaw?.id === selected.id && selPointRaw.index < selected.points.length ? selPointRaw.index : null;
  const selLocal = selected && (() => { const l = live(selected); return mapLinePoints(l, L); })(); // the selected Line as drawn, anchor-relative
  const marker = map.markers.find((k) => k.id === selMarker);
  // A selected Marker never fades (like a selected Token), so zooming out keeps it selected.
  const locations = useLocations(campaignId) ?? [];
  const areaText = (a: NonNullable<MapLine["area"]>) => areaLabel(a, locations.find((l) => l.id === a.locationId)?.name);
  // Selecting a Shape that is an Area linked to a Location selects that Location too, so the Locations panel follows.
  const pickLine = (id: string) => {
    clearItemModes(id === selLine);
    selectOnly("line", id);
    const loc = map.lines.find((l) => l.id === id)?.area?.locationId;
    if (loc) selectLocation(campaignId, loc);
  };
  // Subtract shape: the selected Area waits for a cutter. Lapses when the selection or tool changes. `refused` is why the last click didn't cut.
  const [subtract, setSubtract] = useState<{ id: string; refused?: string } | null>(null);
  const sub = subtract && tool === "select" && selected?.id === subtract.id && selected.area ? subtract : null;
  const selLabel = selected?.area ? areaText(selected.area) : "", subLabel = sub ? selLabel : "";
  // A Notch waiting for "Cut notch?" (previewed dashed on the Map): from Subtract shape (`cutter`, cut again from stored data on Yes) or from a
  // point drag (saved as previewed on Yes; No leaves the pre-drag Area). While it waits, canvas clicks are ignored. Lapses like Subtract shape.
  const [notch, setNotch] = useState<{ id: string; cutter?: string; outline: Pt[]; segments: SegmentKind[]; holes: Pt[][] } | null>(null);
  const pending = notch && tool === "select" && selected?.id === notch.id && selected.area ? notch : null;
  const cancelNotch = () => { setNotch(null); setSubtract(null); };
  // Why the last point drag of the selected Area snapped back (split, erase, touch).
  const [dragRefused, setDragRefused] = useState<{ id: string; text: string } | null>(null);
  const refusedText = dragRefused && tool === "select" && selected?.id === dragRefused.id && !sub && !pending ? dragRefused.text : null;
  // A selected Hole of the selected Area (Select tool): picked by clicking its edge. It lapses when the Area is deselected or reselected,
  // while Subtract shape waits, or once the Area's Holes change (the index would point at another Hole).
  const holesKey = JSON.stringify(selected?.area?.holes ?? null);
  const [selHole, setSelHole] = useState<{ id: string; index: number; key: string } | null>(null);
  const hole = selHole && tool === "select" && !sub && selected?.id === selHole.id && selHole.key === holesKey ? selHole.index : null;
  /** Remove the selected Hole only (the Area stays selected); the last one drops `holes`. */
  const removeHole = () => {
    if (hole === null || !selected) return;
    setSelHole(null);
    void patchLine(selected.id, (l) => {
      if (!l.area?.holes) return l;
      const { holes, ...area } = l.area, rest = holes.filter((_, i) => i !== hole);
      return { ...l, area: rest.length ? { ...area, holes: rest } : area };
    }, "Remove Hole");
  };
  /** A click on Line or Area `id` while subtracting: cut it out of the selected Area (a Hole), or say why not. The cutter stays; the Area stays
   *  selected. The Area itself cancels; a Route or open Line is ignored with a hint. Cuts work on stored (world) points, never anchor-relative. */
  const cutWith = (id: string) => {
    const target = selected, cutter = map.lines.find((l) => l.id === id);
    if (pending) return; // waiting for Yes/No
    if (!sub || !target?.area || !cutter || id === target.id) { setSubtract(null); return; }
    if (cutter.route || !cutter.closed) { setSubtract({ id: target.id, refused: "Only a Shape or Area can cut" }); return; }
    const r = cutArea(target.points, target.area.holes ?? [], cutter.points, target.segments);
    if (r.kind === "hole") {
      setSubtract(null);
      void patchLine(target.id, (l) => applyAreaCut(l, { holes: r.holes }), "Cut Area"); // a Circle stays a Circle
      return;
    }
    if (r.kind === "notch") { setNotch({ id: target.id, cutter: id, outline: r.outline, segments: r.segments, holes: r.holes }); return; }
    setSubtract({ id: target.id, refused: refusal(r.kind) });
  };
  const refusal = (kind: "miss" | "erase" | "split" | "touch" | "hole") => ({
    miss: `That shape doesn't overlap ${subLabel}`, erase: `That cut would remove all of ${subLabel}`, split: `That cut would split ${subLabel} in two`,
    touch: `That cut touches the edge of ${subLabel}`, hole: `That cut no longer crosses the edge of ${subLabel}`,
  })[kind];
  /** Saves Holes, and a new outline with its segment kinds when given, on the Area's Line (see applyAreaCut: a new outline makes a Circle a Shape). */
  const saveArea = (id: string, r: { outline?: Pt[]; segments?: SegmentKind[]; holes: Pt[][] }, label?: string) => patchLine(id, (l) => applyAreaCut(l, r), label);
  /** "Cut notch?" Yes. From Subtract shape: cut again from what is stored now (the preview came from the same data); the cutter stays. From
   *  a point drag: save the previewed Area. The Area stays selected. */
  const confirmNotch = () => {
    const target = selected, cutter = map.lines.find((l) => l.id === pending?.cutter);
    if (!pending || !target?.area) { cancelNotch(); return; }
    setNotch(null);
    if (!pending.cutter) { void saveArea(target.id, pending, "Cut Area"); return; }
    if (!cutter) { setSubtract(null); return; }
    const r = cutArea(target.points, target.area.holes ?? [], cutter.points, target.segments);
    if (r.kind !== "notch") { setSubtract({ id: target.id, refused: refusal(r.kind) }); return; }
    setSubtract(null);
    void saveArea(target.id, r, "Cut Area");
  };
  /** A point drag released on the selected Area `l` (an outline point, or a Hole point when `hole` is set), when it has Holes: normalised
   *  (see normaliseArea). Merged Holes just save; a Notch waits for "Cut notch?"; a split, erase or touch saves nothing (it snaps back). */
  const dropAreaPoint = (l: MapLine, hole: number | undefined, index: number, at: Pt) => {
    const next = movePoint(l, hole, index, at), label = l.area ? areaText(l.area) : "";
    const r = normaliseArea(next.points, next.area?.holes ?? [], next.segments);
    if (r.kind === "ok") void saveArea(l.id, hole === undefined ? { outline: next.points, segments: next.segments, holes: r.holes } : { holes: r.holes });
    else if (r.kind === "notch") setNotch({ id: l.id, outline: r.outline, segments: r.segments, holes: r.holes });
    else setDragRefused({ id: l.id, text: {
      split: `That would split ${label} in two`, erase: `That would remove all of ${label}`, touch: `That would make the edge of ${label} touch a Hole or itself`,
    }[r.kind] });
  };
  type Shiftable = { shiftKey?: boolean };
  const onLine = (id: string, e?: Shiftable) => (pending ? undefined : sub ? cutWith(id) : isShiftAdd(e) ? toggle("line", id) : pickLine(id));
  const pickArea = (id: string, e?: Shiftable) => { if (justPanned.current) justPanned.current = false; else if (pending) return; else if (sub) cutWith(id); else if (isShiftAdd(e)) toggle("line", id); else pickLine(id); }; // the click ending a drag-pan selects nothing
  // A click on empty Map deselects; while subtracting it only cancels Subtract shape (the Area stays selected); a waiting Notch ignores it.
  // Shift on empty Map never clears (it may be the end of a tiny selection box).
  const clickEmpty = (e?: Shiftable) => { if (pending) return; if (sub) { setSubtract(null); return; } if (!isShiftAdd(e)) setSel([]); };
  // Markers: placed freely (unsnapped) with the Marker tool, dragged and selected with Select or Marker. A linked one shows its Location's live name.
  const markerText = (k: MapMarker) => markerLabel(k, locations.find((l) => l.id === k.locationId)?.name);
  // Pointer points: `localFree` is relative to the anchor (what the layers draw in), `worldFree` absolute.
  const localFree = (e: { clientX: number; clientY: number }) => pointerSquare(svg.current, e, false, U);
  const freePoint = localFree;
  const worldFree = (e: { clientX: number; clientY: number }) => { const p = localFree(e); return p && W(p); };
  const patchMarker = (id: string, fn: (k: MapMarker) => MapMarker) => change((m) => ({ ...m, markers: m.markers.map((k) => (k.id === id ? fn(k) : k)) }));
  const pickMarker = (id: string) => {
    selectOnly("marker", id);
    const loc = map.markers.find((k) => k.id === id)?.locationId;
    if (loc) selectLocation(campaignId, loc);
  };
  const placeMarker = (at: Pt, e?: { shiftKey?: boolean }) => {
    const k = newMarker(at, map.markers, pxPerSquare);
    selectOnly("marker", k.id);
    void change((m) => ({ ...m, markers: [...m.markers, k] }));
    backToSelect(e);
  };
  // The scale bar and grid label read in feet below 1000 ft and in miles from there.
  // The scale bar is always exactly one shown grid square long, so it never changes size on screen; its label follows zoom.
  const barUnit = gridFt >= MILES_FROM_FEET ? "mi" : "ft";
  const bar = { amount: barUnit === "mi" ? gridFt / FEET_PER_MILE : gridFt, px: gridSquares * pxPerSquare };
  // Drawing snaps to the grid as shown (its squares change with zoom), so points land on the lines the DM sees.
  // Snapped in world space (the grid is anchored at the world origin), then handed to the layers relative to the anchor.
  const snapping = map.showGrid && map.snapToGrid !== false; // the Snap to grid setting, only while the grid is shown
  const svgPoint = (e: { clientX: number; clientY: number }) => { const w = worldFree(e); return w && L(snapping ? snapToStep(w, gridSquares) : w); };
  const drawing = tool === "draw" && draft.length > 0;
  const finishLine = (closed: boolean, e?: { shiftKey?: boolean }) => {
    const points = draft;
    setDraft([]);
    if (points.length < (closed ? 3 : 2)) return;
    const l = newLine(points, closed), back = backToSelect(e); // the tool changes at once, so no click lands in a new draft
    void change((m) => ({ ...m, lines: [...m.lines, l] })).then(() => { if (back) pickLine(l.id); });
  };
  // The Circle tool (spec 0017): press at the centre, drag out the radius (never snapped); the release saves it as one undo step.
  const circleDraw = useCircleDraw((e) => worldFree(e), () => pxPerSquare, (c, e) => {
    const l = newCircle(c), back = backToSelect(e);
    void change((m) => ({ ...m, lines: [...m.lines, l] }), "Draw Circle").then(() => { if (back) pickLine(l.id); });
  });
  const patchLine = (id: string, fn: (l: MapLine) => MapLine, label?: string) => change((m) => ({ ...m, lines: m.lines.map((l) => (l.id === id ? fn(l) : l)) }), label);
  const tokenSel = map.tokens.find((t) => t.id === selToken);
  const deleteSelected = () => {
    if (multi || selParty) { const all = sel; setSel([]); void change((m) => deleteItems(m, all), multi ? `Delete ${all.length} items` : undefined); }
    else if (hole !== null) removeHole();
    else if (tokenSel && !marker && !selected) { setSel([]); void change((m) => ({ ...m, tokens: m.tokens.filter((k) => k.id !== tokenSel.id) })); }
    else if (marker) { setSel([]); void change((m) => ({ ...m, markers: m.markers.filter((k) => k.id !== marker.id) })); }
    else if (selected) { setSel([]); void change((m) => ({ ...m, lines: m.lines.filter((l) => l.id !== selected.id) })); }
  };
  // Arrow keys with 2+ selected (Select tool) nudge the whole selection: one shown-grid step, or one square with a Token in it. Each press is
  // one undo step; holding the key repeats, and its repeats merge into the press's step (each press has its own merge key).
  const nudgePress = useRef(0);
  const nudgeSelection = (d: [number, number], e: KeyboardEvent) => {
    if (!e.repeat) nudgePress.current++;
    const n = selectionNudgeStep(sel, gridSquares);
    void moveSelection(sel, { x: d[0] * n, y: d[1] * n }, nudgeMergeKey(nudgePress.current));
  };
  const nudging = tool === "select" && multi && !selDrag.busy;
  for (const [k, d] of Object.entries(KEYS)) useShortcutClaim(k, nudging, (e) => nudgeSelection(d, e), { repeat: true }); // a fixed list: same hook order every render

  // Esc cancels the Line being drawn (instead of leaving for the Dashboard); Enter finishes it; Delete/Backspace remove the selection.
  // "+" zooms in and "-" zooms out (claims, so a second Map panel never conflicts; ignored while typing like every shortcut).
  useShortcutClaim("Plus", true, () => zoomBy(ZOOM_STEP));
  useShortcutClaim("Minus", true, () => zoomBy(1 / ZOOM_STEP));
  // Esc steps back inside the Map before it ever leaves for the Dashboard: cancel a Circle being drawn, a scale drag or a Circle handle drag, a
  // selection drag or box, the Cut notch question, Subtract shape, the selected Hole, the Line being drawn, the measurement, else drop the
  // selection, else go back to the Select tool. Only with Select and nothing in progress does Esc reach the Dashboard.
  const escapable = !!circleDraw.draft || !!scaling || !!circleEdit || !!selDrag.scale || !!selDrag.by || !!selBox.box || !!pending || !!sub || drawing || !!rule || tool !== "select" || sel.length > 0;
  useShortcutClaim("Escape", escapable, () => {
    if (circleDraw.busy()) circleDraw.cancel();
    else if (scaling) setScaling(null);
    else if (circleEdit) setCircleEdit(null);
    else if (selDrag.scale) selDrag.cancelScale();
    else if (selDrag.by) selDrag.cancelDrag();
    else if (selBox.box) selBox.cancel();
    else if (pending) cancelNotch();
    else if (sub) setSubtract(null);
    else if (hole !== null) setSelHole(null);
    else if (drawing) setDraft([]);
    else if (rule) setRule(null);
    else if (sel.length) { setSel([]); setSelSeg(null); }
    else pickTool("select");
  });
  useShortcutClaim("Shift+Escape", !!selBox.box, selBox.cancel); // Shift is usually still held mid-box
  const enter = () => (draft.length >= 2 ? finishLine(false) : setDraft([]));
  useShortcutClaim("Enter", drawing, enter);
  useShortcutClaim("Shift+Enter", drawing, enter); // Shift keeps the tool (shiftHeld)
  // Not while "Cut notch?" or Subtract shape waits: Delete then neither removes the Area nor its Hole.
  const deletable = !pending && !sub && (!!selected || !!marker || !!tokenSel || ((multi || selParty) && tool === "select")) && (tool === "select" || (tool === "marker" && !!marker));
  useShortcutClaim("Delete", deletable, deleteSelected);
  useShortcutClaim("Backspace", deletable, deleteSelected);
  // Tool keys (see src/map/keys.ts). Switching tool mid-Line drops the draft, like the buttons do.
  useShortcutClaim(TOOL_KEYS.select, true, () => pickTool("select"));
  useShortcutClaim(TOOL_KEYS.draw, true, () => pickTool("draw"));
  useShortcutClaim(TOOL_KEYS.circle, true, () => pickTool("circle"));
  useShortcutClaim(TOOL_KEYS.marker, true, () => pickTool("marker"));
  useShortcutClaim(TOOL_KEYS.ruler, true, () => pickTool("ruler"));
  const toggleGrid = () => { const showGrid = !map.showGrid; void change((m) => ({ ...m, showGrid })); };
  const toggleSnap = () => { const snapToGrid = map.snapToGrid === false; void change((m) => ({ ...m, snapToGrid })); };
  useShortcutClaim(GRID_KEY, true, toggleGrid);
  useShortcutClaim(SNAP_KEY, true, toggleSnap);
  useShortcutClaim(FIT_KEY, true, () => setView(fitView(mapBounds(map), size)));
  useShortcutClaim(BATTLE_KEY, true, () => setView({ centre, pxPerSquare: BATTLE_PX_PER_SQUARE }));
  const findInput = useRef<HTMLInputElement>(null);
  useShortcutClaim(FIND_KEY, true, () => findInput.current?.focus());
  // Map undo: Cmd/Ctrl+Z takes back the last edit made here (mid-Line, the last point instead); redo puts it back. Typing keeps the field's own undo.
  const undoLabels = useMapUndo(map.id);
  // After an undo or redo (or a paste), what the step touched becomes the selection (everything it touched that still exists; a lone Line goes
  // through pickLine, so a linked Area's Location follows as on a click), and the view pans (never zooms) to it only when none of it is in view.
  const selectStepItems = (step: MapStep | null, dir: Direction) => {
    if (!step) return;
    const onMap = touched(step, dir), picks = itemsOf(onMap);
    clearItemModes(); setScaling(null); selDrag.cancelScale();
    if (picks.length === 1 && picks[0].kind === "line") pickLine(picks[0].id); else setSel(picks);
    const all = selectionBounds(onMap, picks);
    if (!all || picks.some((p) => { const b = selectionBounds(onMap, [p]); return !!b && boundsIntersect(b, view_, 0); })) return;
    setView({ pxPerSquare, centre: { x: (all.x0 + all.x1) / 2, y: (all.y0 + all.y1) / 2 } });
  };
  const undo = () => (drawing ? setDraft((d) => d.slice(0, -1)) : void undoMap(map.id).then((s) => selectStepItems(s, "undo")));
  const redo = () => { if (!drawing) void redoMap(map.id).then((s) => selectStepItems(s, "redo")); };
  for (const k of UNDO_KEYS) useShortcutClaim(k, true, undo); // fixed lists, so the hooks run in the same order every render
  for (const k of REDO_KEYS) useShortcutClaim(k, true, redo);

  // Map clipboard (src/map/useMapClipboard.ts): the pasted things become the selection. A copy keeps the names things were shown with.
  const clipboard = useMapClipboard({
    map, sel, pxPerSquare, centre, worldFree,
    shown: { token: (t) => shown.find((x) => x.t.id === t.id)?.name ?? t.name, location: (id) => locations.find((l) => l.id === id)?.name },
    edit: (fn, label) => change(fn, label),
    onCut: (rest) => { setSel(rest); clearItemModes(); },
    onPaste: () => { setTool("select"); setDraft([]); }, // the paste is selected, ready to drag
    onPasted: (step) => selectStepItems(step, "redo"),
  });
  const { copy, cut } = clipboard;

  // Find: type part of a name, pick a result, and the view goes to it (see findView for the zoom per kind) and selects it.
  const [findText, setFindText] = useState("");
  const targets: FindTarget[] = [
    ...map.markers.map((k): FindTarget => ({ kind: "marker", id: k.id, label: markerText(k), at: { x: k.x, y: k.y }, placedAt: k.placedAt })),
    ...map.lines.filter((l) => l.area && l.points.length).map((l): FindTarget => ({ kind: "area", id: l.id, label: areaText(l.area!), at: lineCentre(l.points), bounds: lineBounds(l.points) })),
    ...shown.map(({ t, name }): FindTarget => ({ kind: "token", id: t.id, label: name, at: { x: t.x + 0.5, y: t.y + 0.5 } })),
    ...(map.partyToken ? [{ kind: "party", id: PARTY_ID, label: "Party token", at: { x: map.partyToken.x + 0.5, y: map.partyToken.y + 0.5 } } as FindTarget] : []),
  ];
  const found = findTargets(targets, findText);
  const goTo = (f: FindTarget) => {
    setView(findView(f, size, pxPerSquare));
    if (f.kind === "marker") pickMarker(f.id);
    else if (f.kind === "area") pickLine(f.id);
    else if (f.kind === "token") { const t = map.tokens.find((k) => k.id === f.id); if (t) select(t); }
    setFindText("");
  };

  return (
    <div className="map-view">
      {/* The panel's Map controls and the zoom group share the top row, so the canvas sits higher. */}
      <div className="row map-head">
        {head}
        <span className="row zoom-ctl" role="group" aria-label="Zoom">
          <button className="text-action glyph" aria-label="Zoom out" title="Zoom out (-)" onClick={() => zoomBy(1 / ZOOM_STEP)}>−</button>
          <span className="muted" aria-live="polite">{formatZoom(pxPerSquare)}</span>
          <button className="text-action glyph" aria-label="Zoom in" title="Zoom in (+)" onClick={() => zoomBy(ZOOM_STEP)}>+</button>
          <button className="text-action" aria-keyshortcuts={FIT_KEY} onClick={() => setView(fitView(mapBounds(map), size))} title={`Zoom to everything drawn on the Map (battle scale at the start point when it is empty) (${FIT_KEY})`}>Fit all</button>
          {map.showGrid && <span className="muted" aria-label="Grid scale" title="What one grid square stands for at this zoom">1 square = {formatSquares(gridSquares)}</span>}
        </span>
      </div>
      <div className="row map-toolbar" role="toolbar" aria-label="Map tools">
        <span className="map-find">
          <input ref={findInput} type="search" role="combobox" aria-label="Find on map" aria-expanded={found.length > 0} placeholder="Find… (/)" value={findText}
            onChange={(e) => setFindText(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter" && found[0]) { e.preventDefault(); goTo(found[0]); } else if (e.key === "Escape" && findText) { e.stopPropagation(); setFindText(""); } }} />
          {findText.trim() !== "" && (
            <ul className="map-find-results" aria-label="Find results">
              {found.length === 0 ? <li className="muted">Nothing found</li> : found.slice(0, 12).map((f) => (
                <li key={f.kind + f.id}><button onClick={() => goTo(f)}>{f.label} <span className="muted">{f.kind === "party" ? "token" : f.kind}</span></button></li>
              ))}
            </ul>
          )}
        </span>
        {TOOLS.map(([t, label, help]) => (
          <button key={t} className="text-toggle" aria-pressed={tool === t} aria-keyshortcuts={TOOL_KEYS[t]} title={`${help} (${TOOL_KEYS[t]})`} onClick={() => pickTool(t)}>
            {label}<kbd className="tool-key" aria-hidden="true">{TOOL_KEYS[t]}</kbd>
          </button>
        ))}
        <span className="row" role="group" aria-label="Grid">
          <button className="text-toggle" aria-pressed={map.showGrid} aria-keyshortcuts={GRID_KEY} title={`Show the grid (${GRID_KEY})`} onClick={toggleGrid}>
            Grid<kbd className="tool-key" aria-hidden="true">{GRID_KEY}</kbd>
          </button>
          <button className="text-toggle" aria-pressed={map.snapToGrid !== false} aria-keyshortcuts={SNAP_KEY} title={`Snap to grid: drawing and Area drags snap to the shown grid, the ruler to its corners and centres (${SNAP_KEY})`} onClick={toggleSnap}>
            Snap<kbd className="tool-key" aria-hidden="true">{SNAP_KEY}</kbd>
          </button>
        </span>
        <span className="row" role="group" aria-label="Undo and redo">
          <button className="text-action" aria-keyshortcuts={ariaKeys(UNDO_KEYS)} disabled={!drawing && !undoLabels.undo} onClick={undo}
            title={drawing ? `Undo the last point (${shownKeys(UNDO_KEYS)})` : undoLabels.undo ? `Undo ${undoLabels.undo} (${shownKeys(UNDO_KEYS)})` : "Nothing to undo"}>Undo</button>
          <button className="text-action" aria-keyshortcuts={ariaKeys(REDO_KEYS)} disabled={drawing || !undoLabels.redo} onClick={redo}
            title={undoLabels.redo && !drawing ? `Redo ${undoLabels.redo} (${shownKeys(REDO_KEYS)})` : "Nothing to redo"}>Redo</button>
        </span>
        {rule && <button className="text-action" onClick={() => setRule(null)}>Clear measurement</button>}
      </div>
      {/* Always one line tall, so the canvas never shifts while drawing or measuring (a shift moves the next click). */}
      <div className="map-status">
        {drawing && <span className="muted" role="status" aria-label="Drawing" title="Enter or double-click to finish, Esc to cancel">Drawing {draft.length} {draft.length === 1 ? "point" : "points"}: click the first point to close, Enter or double-click to finish, Esc to cancel</span>}
        {!drawing && !rule && tool !== "select" && <span className="muted" aria-label="Tool hint">{TOOL_HINTS[tool]}; hold Shift to keep the tool, Esc for Select</span>}
        {pending && (
          <span role="group" aria-label="Cut notch" className="row">
            <span>Cut notch? The new outline of {selLabel} is shown dashed{map.lines.find((l) => l.id === pending.id)?.circle ? ". The Circle becomes a Shape." : ""}</span>
            <button className="danger" onClick={confirmNotch}>Yes</button>
            <button className="text-action" onClick={cancelNotch}>No</button>
          </span>
        )}
        {refusedText && <span role="status" aria-label="Point drag">{refusedText}</span>}
        {sub && !pending && <span role="status" aria-label="Subtract shape">{sub.refused ? `${sub.refused}. ` : ""}Click a Shape or Area to cut from {subLabel}, Esc to cancel</span>}
        {clipboard.note && <span role="status" aria-label="Map clipboard">{clipboard.note}</span>}
        {rule && <span role="status" aria-label="Measured distance">{+(distanceSquares(rule.a, rule.b) / gridSquares).toFixed(2)} squares, {measured}</span>}
      </div>
      <div className="map-scroll fit">
        <svg ref={svg} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} className="map-canvas" role="group" aria-label="Map canvas"
          {...selDrag.canvas} onPointerMoveCapture={(e) => { clipboard.trackPointer(e); selDrag.canvas.onPointerMoveCapture(e); }} onPointerLeave={clipboard.forgetPointer} style={{ "--ui": U / pxPerSquare } as React.CSSProperties}>
          <LabelLayer.Provider value={labelLayer}>
          {/* Drag the background to pan. */}
          <rect x={box.x} y={box.y} width={box.w} height={box.h} className="map-bg" data-testid="map-pan"
            onPointerDown={panStart} onPointerMove={panMove} onPointerUp={(e) => { if (!panEnd()) clickEmpty(e); }} onPointerCancel={selBox.cancel} />
          <AreasLayer lines={liveLines} pxPerSquare={pxPerSquare} full={fullIds} labelOf={areaText} labelAt={areaLabelAt} selectedId={selected?.id} picked={selIds} selectable={tool === "select"} onSelect={pickArea} onEmpty={clickEmpty} snap={snapping && gridSquares}
            fits={(l) => l.points.every((p) => p.x * U >= box.x && p.x * U <= box.x + box.w && p.y * U >= box.y && p.y * U <= box.y + box.h)}
            covers={(l) => [[box.x, box.y], [box.x + box.w, box.y], [box.x, box.y + box.h], [box.x + box.w, box.y + box.h]].every(([x, y]) => pointInPolygon({ x: x / U, y: y / U }, l.points))}
            onShift={(id, by) => setShift({ id, by })}
            onShiftEnd={(id, by) => { if (!by) { setShift(null); return; } void patchLine(id, (l) => mapLinePoints(l, (p) => ({ x: p.x + by.x, y: p.y + by.y }))).then(() => setShift(null)); }}
            pointAt={freePoint} onPanStart={panStart} onPanMove={panMove} onPanEnd={panEnd} />
          {/* Draw order, bottom to top: Area fills, grid, Lines (Shapes, walls, doors, then Routes), Markers, speed ring, Tokens, Party Token,
              editing overlays (draft, ruler, handles), and last the labels. */}
          {map.showGrid && gridSteps.map((g) => (
            <g key={g.ft} className="grid-step" opacity={+g.w.toFixed(3)} pointerEvents="none">
              {gridAt(view_.x0, view_.x1, g.ft / FEET_PER_SQUARE, A.x).map((x) => <line key={`v${x}`} x1={x} y1={box.y} x2={x} y2={box.y + box.h} className="grid-line" />)}
              {gridAt(view_.y0, view_.y1, g.ft / FEET_PER_SQUARE, A.y).map((y) => <line key={`h${y}`} x1={box.x} y1={y} x2={box.x + box.w} y2={y} className="grid-line" />)}
            </g>
          ))}
          <LinesLayer lines={liveLines} pxPerSquare={pxPerSquare} full={fullIds} labels={labels} selectedId={selected?.id} picked={selIds} selectable={tool === "select"} onSelect={onLine}
            selectedSegment={selSeg} onSegment={setSelSeg}
            onSplit={(i, e) => {
              const l = selected, q = worldFree(e);
              if (!l || !q) return;
              const [a, b] = segmentsOf(l)[i];
              void patchLine(l.id, (x) => splitSegment(x, i, projectOnSegment(q, a, b)));
              setSelSeg(null);
            }} />
          {tool === "select" && selected?.area?.holes && (
            <HoleEdges holes={(live(selected).area?.holes ?? []).map((h) => h.map(L))} label={areaText(selected.area)} pxPerSquare={pxPerSquare} selected={hole} inert={!!sub}
              onSelect={(index) => { setSelHole({ id: selected.id, index, key: holesKey }); setSelSeg(null); }} />
          )}
          {/* Under the Markers, so in the Marker tool a press on a Marker drags it rather than placing a new one. */}
          {tool === "marker" && <rect x={box.x} y={box.y} width={box.w} height={box.h} className="map-draw-surface" data-testid="map-marker-surface"
            onClick={(e) => { const p = worldFree(e); if (p) placeMarker(p, e); }} />}
          <MarkersLayer markers={map.markers.filter((k) => selIds.has(k.id) || boundsIntersect({ x0: k.x, y0: k.y, x1: k.x, y1: k.y }, view_, near(60))).map((k) => ({ ...k, ...L(selDrag.livePoint("marker", k.id, k)) }))} labelOf={markerText} pxPerSquare={pxPerSquare} selectedIds={new Set(sel.filter((s) => s.kind === "marker").map((s) => s.id))} selectable={tool === "select" || tool === "marker"} svgPoint={freePoint}
            onSelect={(id, e) => (isShiftAdd(e) ? toggle("marker", id) : pickMarker(id))} onDrop={(id, at) => { const w = W(at); void patchMarker(id, (k) => ({ ...k, x: w.x, y: w.y })); }} />
          {selectedToken && speedFeet !== null && (() => {
            const r = reachArea(selectedToken, speedFeet);
            return (
              <g className="speed-ring" data-testid="speed-ring" pointerEvents="none" aria-label={`Speed ${speedFeet} ft, ${r.squares} squares`}>
                <circle cx={(r.x - A.x + r.w / 2) * U} cy={(r.y - A.y + r.h / 2) * U} r={Math.max(0, (r.w / 2) * U - 2)} />
                <text x={(r.x - A.x + r.w / 2) * U} y={(r.y - A.y) * U + 22} textAnchor="middle">{speedFeet} ft</text>
              </g>
            );
          })()}
          {shown.map(({ t, name: label, defeated, selected, linked }) => {
            const turn = linked && !!enc && !!t.combatantId && activeIds.has(t.combatantId);
            const p = drag?.id === t.id ? drag : selDrag.livePoint("token", t.id, t, true);
            const short = tokenLabel(label);
            // Culled off-screen; faded when its square is tiny (not rendered at 0, so not dragged or clicked). Selected or dragged ones stay full.
            if (!boundsIntersect({ x0: p.x, y0: p.y, x1: p.x + 1, y1: p.y + 1 }, view_, 1)) return null;
            const picked = hasItem(sel, { kind: "token", id: t.id }), forced = selected || picked || drag?.id === t.id, fade = forced ? 1 : fadeBySize(pxPerSquare, TOKEN_MIN_PX);
            if (fade <= 0) return null;
            return (
              <g key={t.id} opacity={fade} className={"map-token" + (selected || picked ? " selected" : "") + (defeated ? " defeated" : "")} tabIndex={0} role="button"
                aria-label={`Token ${label}${defeated ? ", defeated" : ""}`} aria-pressed={linked ? selected : undefined} aria-current={turn ? "true" : undefined}
                onClick={(e) => select(t, e)}
                data-col={p.x} data-row={p.y} data-token={t.id} transform={`translate(${(p.x - A.x) * U} ${(p.y - A.y) * U})${U < CELL ? ` scale(${U / CELL})` : ""}`}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); select(t); } else nudge(t, e); }}
                onPointerDown={(e) => { if (e.shiftKey) return; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); setDrag({ id: t.id, x: t.x, y: t.y, sx: e.clientX, sy: e.clientY, moved: false }); }}
                onPointerMove={(e) => dragTo(t.id, e)}
                onPointerUp={() => { if (drag?.id === t.id) { if (drag.moved) void patchToken(t.id, { x: drag.x, y: drag.y }); setDrag(null); } }}>
                <circle cx={CELL / 2} cy={CELL / 2} r={CELL / 2 - 2} fill={t.color} />
                <text x={CELL / 2} y={CELL / 2 + (short.length > 2 ? 5 : 6)} textAnchor="middle" className={"token-label" + (short.length > 2 ? " long" : "")}>{short}</text>
                <title>{label}</title>
                {/* The active combatant's ember ring: kept on every linked Token so the turn fades from one to the next. */}
                {linked && <circle cx={CELL / 2} cy={CELL / 2} r={CELL / 2 + 1} className="token-turn" fill="none" opacity={turn ? 1 : 0} style={turnFade} pointerEvents="none" aria-hidden="true" />}
                {(selected || picked) && <circle cx={CELL / 2} cy={CELL / 2} r={CELL / 2 - 1} className="token-selected" fill="none" />}
                {defeated && <path d={`M${CELL * 0.25} ${CELL * 0.25} L${CELL * 0.75} ${CELL * 0.75} M${CELL * 0.75} ${CELL * 0.25} L${CELL * 0.25} ${CELL * 0.75}`} className="token-defeated-mark" />}
              </g>
            );
          })}
          {map.partyToken && (() => {
            const p = drag?.id === PARTY_ID ? drag : selDrag.livePoint("party", PARTY_ID, map.partyToken, true);
            return (
              <g className={"map-token party-token" + (selIds.has(PARTY_ID) ? " selected" : "")} tabIndex={0} role="button" aria-label="Party token" aria-pressed={selIds.has(PARTY_ID)}
                onClick={(e) => selectParty(e)}
                data-col={p.x} data-row={p.y} transform={`translate(${(p.x - A.x + 0.5) * U} ${(p.y - A.y + 0.5) * U})`}
                onKeyDown={nudgeParty}
                onPointerDown={(e) => { if (e.shiftKey) return; (e.currentTarget as Element).setPointerCapture?.(e.pointerId); setDrag({ id: PARTY_ID, ...map.partyToken!, sx: e.clientX, sy: e.clientY, moved: false }); }}
                onPointerMove={(e) => dragTo(PARTY_ID, e)}
                onPointerUp={() => { if (drag?.id === PARTY_ID) { const to = { x: drag.x, y: drag.y }, moved = drag.moved; setDrag(null); if (moved) void moveParty(() => to); } }}>
                {/* Never fades. Drawn at its true square size, but never smaller than PARTY_MIN_PX on screen: below that it is scaled up about
                    its square's centre (like a Marker), so it stays visible and grabbable when zoomed far out. */}
                <g style={{ transform: `scale(${Math.max(1, PARTY_MIN_PX / pxPerSquare) * (U / CELL)})` }}>
                  <circle r={CELL / 2 - 2} fill={INK_DEFAULTS.partyToken} />
                  <circle r={CELL / 2 - 1} className="party-ring" fill="none" />
                  <text y={8} textAnchor="middle" className="party-star">★</text>
                </g>
                <title>Party</title>
              </g>
            );
          })()}
          {tool === "draw" && <DrawLayer box={box} points={draft.map(L)} pxPerSquare={pxPerSquare} svgPoint={svgPoint} freePoint={freePoint}
            onAdd={(p) => setDraft((d) => [...d, W(p)])} onClose={(e) => finishLine(true, e)} onFinish={(e) => finishLine(false, e)} onCancel={() => setDraft([])} />}
          {tool === "circle" && <CircleDrawLayer box={box} pxPerSquare={pxPerSquare}
            draft={circleDraw.draft && { ...circleDraw.draft, ...L(circleDraw.draft), edge: L(circleDraw.draft.edge) }}
            onDown={circleDraw.start} onMove={circleDraw.move} onUp={circleDraw.end} onCancel={circleDraw.cancel} />}
          {ruler && <rect x={box.x} y={box.y} width={box.w} height={box.h} className="ruler-square"
            onPointerDown={(e) => rulerDown(rulerAt(e))} onPointerMove={(e) => rulerOver(rulerAt(e))} onPointerUp={(e) => rulerEnd(rulerAt(e), e)} />}
          {ruler && visibleSquares <= MAX_RULER_SQUARES && Array.from({ length: visibleSquares }, (_, i) => {
            const w = cols.hi - cols.lo, q = { x: cols.lo + (i % w), y: rows.lo + Math.floor(i / w) };
            return <rect key={`${q.x},${q.y}`} x={(q.x - A.x) * U} y={(q.y - A.y) * U} width={U} height={U} className="ruler-square" aria-label={`Square ${q.x},${q.y}`}
              onPointerDown={(e) => rulerDown(rulerAt(e, q))} onPointerMove={(e) => rulerOver(rulerAt(e, q))} onPointerEnter={(e) => rulerOver(rulerAt(e, q))}
              onPointerUp={(e) => rulerEnd(rulerAt(e, q), e)} onClick={(e) => rulerEnd(rulerAt(e, q), e)} />;
          })}
          {rule && (() => {
            const a = L(rule.a), b = L(rule.b), c = (n: number) => n * U;
            return (
              <g className="ruler-mark" pointerEvents="none">
                <line data-testid="ruler-line" x1={c(a.x)} y1={c(a.y)} x2={c(b.x)} y2={c(b.y)} />
                <ScreenSized x={c(a.x)} y={c(a.y)}><circle r={5} /></ScreenSized><ScreenSized x={c(b.x)} y={c(b.y)}><circle r={5} /></ScreenSized>
                <ScreenSized x={(c(a.x) + c(b.x)) / 2} y={(c(a.y) + c(b.y)) / 2}><text y={-8} textAnchor="middle">{measured}</text></ScreenSized>
              </g>
            );
          })()}
          {pending && (
            <path className="map-notch-preview" data-testid="notch-preview" pointerEvents="none" fillRule="evenodd"
              d={[pending.outline, ...pending.holes].map((ring) => ringPath(ring.map(L), U)).join(" ")} />
          )}
          {selBox.box && (() => { // the selection box being drawn: dashed, a constant stroke on screen
            const a = L(selBox.box.a), b = L(selBox.box.b);
            return <rect className="map-select-box" data-testid="select-box" x={Math.min(a.x, b.x) * U} y={Math.min(a.y, b.y) * U} width={Math.abs(b.x - a.x) * U} height={Math.abs(b.y - a.y) * U} fill="none" pointerEvents="none" />;
          })()}
          {/* The scale box (not while Subtract shape or a Notch waits), before the point handles so they stay on top. The press fixes the centre. */}
          {/* A lone Circle has a centre handle and a radius handle instead (spec 0017); each drag is one undo step. */}
          {tool === "select" && selected?.circle && selLocal?.circle && !sub && !pending && <CircleHandles circle={selLocal.circle} label={labels.get(selected.id)!}
            resizing={circleEdit?.id === selected.id && circleEdit.handle === "radius"} pxPerSquare={pxPerSquare} svgPoint={freePoint}
            onStart={(handle, at) => { setDragRefused(null); setCircleEdit({ id: selected.id, handle, from: W(at), to: W(at) }); }}
            onMove={(handle, at) => { if (circleEdit?.id === selected.id && circleEdit.handle === handle) setCircleEdit({ ...circleEdit, to: W(at) }); }}
            onCancel={() => setCircleEdit(null)}
            onDrop={(handle, at) => {
              if (circleEdit?.id !== selected.id || circleEdit.handle !== handle) return; // cancelled with Esc
              const e = { ...circleEdit, to: W(at) }, noun = lineNoun(selected);
              if (e.to.x === e.from.x && e.to.y === e.from.y) { setCircleEdit(null); return; } // a click on a handle changes nothing
              void patchLine(selected.id, (l) => circleEdited(l, e), handle === "centre" ? `Move ${noun}` : `Resize ${noun}`).then(() => setCircleEdit(null));
            }} />}
          {tool === "select" && selected && !selected.circle && !sub && !pending && <ScaleHandles bounds={boundsOf(selLocal!.points)} label={labels.get(selected.id)!} pxPerSquare={pxPerSquare} svgPoint={freePoint}
            onStart={(at) => { setDragRefused(null); setScaling({ id: selected.id, ...scaleBasis(selected), from: W(at), k: 1 }); }}
            onMove={(at) => { if (scaling?.id === selected.id) setScaling({ ...scaling, k: scaleFactor(scaling.centre, scaling.from, W(at), scaling.size, SCALE_MIN_PX / pxPerSquare) }); }}
            onCancel={() => setScaling(null)}
            onDrop={(at) => {
              if (scaling?.id !== selected.id) return; // cancelled with Esc
              const { centre } = scaling, k = scaleFactor(centre, scaling.from, W(at), scaling.size, SCALE_MIN_PX / pxPerSquare);
              void patchLine(selected.id, (l) => scaleLine(l, centre, k), `Scale ${lineNoun(selected)}`).then(() => setScaling(null));
            }} />}
          {/* With 2+ selected: one scale box around the whole selection. Markers and Tokens move but keep their size; one undo step on release. */}
          {(() => { const b = selDrag.scaleBox(); return b && <ScaleHandles bounds={b} label="selection" pxPerSquare={pxPerSquare} svgPoint={freePoint} {...selDrag.handles} />; })()}
          {tool === "select" && selected && !selected.circle && !pending && <PointHandles line={selLocal!} label={labels.get(selected.id)!} pxPerSquare={pxPerSquare} svgPoint={svgPoint}
            picked={selPoint} onPick={selected.route ? (index) => { setSelSeg(null); setSelPoint({ id: selected.id, index }); } : undefined}
            onMove={(index, at) => { setDragRefused(null); setMoved({ id: selected.id, index, at: W(at) }); }}
            onDrop={(index, at) => {
              const w = W(at);
              setMoved(null);
              if (selected.area?.holes?.length) dropAreaPoint(selected, undefined, index, w);
              else void patchLine(selected.id, (l) => ({ ...l, points: l.points.map((p, i) => (i === index ? w : p)) }));
            }} />}
          {/* A selected Area's Hole points (not while Subtract shape or a Notch waits): dragged like outline points, normalised on release. */}
          {tool === "select" && selected?.area?.holes && !sub && !pending && (live(selected).area?.holes ?? []).map((h, k) => (
            <PointHandles key={k} line={{ ...selected, points: h.map(L) }} label={selLabel} pointLabel={(i) => `Point ${i + 1} of Hole ${k + 1} of ${selLabel}`}
              pxPerSquare={pxPerSquare} svgPoint={svgPoint}
              onMove={(index, at) => { setDragRefused(null); setMoved({ id: selected.id, hole: k, index, at: W(at) }); }}
              onDrop={(index, at) => { setMoved(null); dropAreaPoint(selected, k, index, W(at)); }} />
          ))}
          {/* Last, so Area, Route and Marker labels (portalled here by OnTop) draw above everything else on the map. */}
          <g ref={setLabelLayer} className="map-labels" pointerEvents="none" />
          </LabelLayer.Provider>
        </svg>
        {bar && (
          <div className="map-scale" role="img" aria-label={`Scale bar ${formatDistance(bar.amount, barUnit)}`}>
            {/* The bracket is as tall as it is wide (one shown grid square): the upright plus the 7px foot make bar.px. */}
            <span className="map-scale-bar map-scale-bar-v" style={{ height: Math.max(bar.px - 7, 0) }} />
            <span className="map-scale-foot">
              <span className="map-scale-bar" style={{ width: bar.px }} />
              <span>{formatDistance(bar.amount, barUnit)}</span>
            </span>
          </div>
        )}
      </div>
      {tool === "select" && selected && <LineEditor line={selected} label={labels.get(selected.id)!} length={routeLength(live(selected).points)} onDelete={deleteSelected} onCopy={() => copy()} onCut={() => cut()}
        segment={selSeg} onSegment={(i) => { setSelPoint(null); setSelSeg(i); }}
        point={selPoint} onPoint={() => setSelPoint(null)}
        onSplitAt={(i) => {
          const parts = splitLineAt(selected, i, crypto.randomUUID());
          if (!parts) return;
          setSelPoint(null);
          void change((m) => {
            const at = m.lines.findIndex((l) => l.id === selected.id);
            if (at < 0) return m;
            const fresh = splitLineAt(m.lines[at], i, parts[1].id); // from the stored Line
            if (!fresh) return m;
            const lines = [...m.lines];
            lines.splice(at, 1, ...fresh);
            return { ...m, lines };
          }, `Split ${lineNoun(selected)}`);
        }}
        onSplit={(i) => { const [a, b] = segmentsOf(selected)[i]; void patchLine(selected.id, (l) => splitSegment(l, i, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })); setSelSeg(null); }}
        onKind={(i, kind) => void patchLine(selected.id, (l) => ({ ...l, segments: l.segments.map((k, j) => (i === null || j === i ? kind : k)) }))}
        onRoute={(on) => { setSelSeg(null); void patchLine(selected.id, ({ route: _old, ...l }) => (on && !l.closed ? { ...l, route: true } : l)); }}
        onShape={() => { setSelSeg(null); void patchLine(selected.id, circleToShape, "Turn Circle into Shape"); }} />}
      {marker && (tool === "select" || tool === "marker") && <MarkerEditor marker={marker} label={markerText(marker)} locations={locations} pxPerSquare={pxPerSquare}
        onChange={(fn) => void patchMarker(marker.id, fn)} onDelete={deleteSelected} onCopy={() => copy()} onCut={() => cut()}
        onCreateLocation={() => void createLocation(campaignId, { name: marker.name.trim() || "Marker", notes: "" }).then((loc) => {
          selectLocation(campaignId, loc.id);
          return patchMarker(marker.id, (k) => ({ ...k, locationId: loc.id }));
        })} />}
      {tool === "select" && selected?.closed && !selected.route && <AreaEditor label={labels.get(selected.id)!} area={selected.area} locations={locations}
        subtracting={!!sub} onSubtract={() => { setSelHole(null); setNotch(null); setSubtract({ id: selected.id }); }} holeSelected={hole !== null} onRemoveHole={removeHole}
        onChange={(change) => void patchLine(selected.id, ({ area: old, ...l }) => { const area = change(old); return area ? { ...l, area } : l; })}
        onCreateLocation={() => {
          const a = selected.area;
          if (!a) return;
          void createLocation(campaignId, { name: a.name?.trim() || a.kind, notes: "" }).then((loc) => {
            selectLocation(campaignId, loc.id);
            return patchLine(selected.id, (l) => (l.area ? { ...l, area: { ...l.area, locationId: loc.id } } : l));
          });
        }} />}
      {tool === "select" && multi && (
        <div className="row map-selection" role="group" aria-label="Map selection">
          <span className="grow" role="status" aria-label="Selection summary">{selectionSummary(sel, map.lines)}</span>
          <RowMenu label="Actions for selection" items={[{ label: "Copy", onSelect: () => copy() }, { label: "Cut", onSelect: () => cut() }, { label: "Delete", danger: true, onSelect: deleteSelected }]} />
        </div>
      )}
      <form className="row" aria-label="Add token" onSubmit={addToken}>
        <input aria-label="Token name" placeholder="Token name" value={name} onChange={(e) => setName(e.target.value)} />
        <input aria-label="Token colour" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
        <InkSwatches value={color} label="Ink palette for the new Token" onPick={setColor} />
        <button type="submit" className="primary" disabled={!name.trim()}>Add token</button>
        {!map.partyToken && <button type="button" className="text-action" onClick={() => void change((m) => ({ ...m, partyToken: freeSquare(m, nearView) }))}>Add party token</button>}
        {enc && <button type="button" className="text-action" onClick={() => void change((m) => withCombatantTokens(m, enc.combatants, enc.spot))}>Add tokens for all combatants</button>}
      </form>
      {map.partyToken && (
        <div className="row" aria-label="Party token row">
          <span className="grow">★ Party token</span>
          <RowMenu label="Actions for Party token" items={[{ label: "Remove", danger: true, onSelect: () => void change(({ partyToken: _gone, ...m }) => m as MapRecord) }]} />
        </div>
      )}
      {shown.length > 0 && (
        <ul className="npc-items" aria-label="Tokens">
          {shown.map(({ t, name: label, linked }) => (
            <li key={t.id} className="row" aria-label={`Token row ${label}`}>
              <input aria-label={`Colour of ${label}`} type="color" value={t.color} onChange={(e) => void patchToken(t.id, { color: e.target.value }, fieldMergeKey(t.id, "color"))} onBlur={() => endMapMerge(map.id)} />
              {t.id === selToken && <InkSwatches value={t.color} label={`Ink palette for ${label}`} onPick={(color) => void patchToken(t.id, { color })} />}
              {linked ? <span className="grow" aria-label={`Name of ${label}`}>{label}</span> : <input aria-label={`Name of ${label}`} className="grow" defaultValue={t.name} key={t.name}
                onBlur={(e) => { const n = e.target.value.trim(); if (n && n !== t.name) void patchToken(t.id, { name: n }); }}
                onKeyDown={commitOnEnter} />}
              {enc && (
                <select aria-label={`Link to combatant for ${label}`} value={linked ? t.combatantId : ""} onChange={(e) => relink(t, label, e.target.value)}>
                  <option value="">None</option>
                  {enc.combatants.filter((c) => c.kind !== "lair" && (c.id === t.combatantId || !placed.has(c.id))).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              )}
              <RowMenu label={`Actions for ${label}`} items={[{ label: "Copy", onSelect: () => copy([{ kind: "token", id: t.id }]) }, { label: "Cut", onSelect: () => cut([{ kind: "token", id: t.id }]) }, { label: "Delete", danger: true, onSelect: () => void change((m) => ({ ...m, tokens: m.tokens.filter((k) => k.id !== t.id) })) }]} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MapPanel({ campaign }: PanelProps) {
  const maps = useMaps(campaign.id);
  const enc = useActiveEncounter(campaign.id);
  const mode = usePanelMode();
  const [chosen, setChosen] = useState<string | null>(() => readLastMapId(campaign.id));
  const [renaming, setRenaming] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // In Combat with an Encounter running, the panel shows the Encounter's Map and the picker is locked to it
  // (switching would hide the fight; the Encounter's Map is chosen when it starts).
  const encMap = enc?.mapId ? maps?.find((m) => m.id === enc.mapId) : undefined;
  const locked = mode === "combat" && !!encMap;
  const current = (locked ? encMap : undefined) ?? maps?.find((m) => m.id === chosen) ?? maps?.[0];
  const inUse = !!current && enc?.mapId === current.id; // the running Encounter stands on it
  const currentId = current?.id;
  useEffect(() => { if (currentId) writeLastMapId(campaign.id, currentId); }, [campaign.id, currentId]);
  useEffect(() => { setRenaming(false); setConfirming(false); }, [currentId]);

  if (!maps) return <Loading />;
  const add = () => void createMap(campaign.id).then((m) => setChosen(m.id));
  if (!current) return <EmptyState action={<button className="primary" onClick={add}>New map</button>}>No maps yet. Make one to start drawing.</EmptyState>;

  const rename = (v: string) => {
    setRenaming(false);
    const name = v.trim();
    if (name && name !== current.name) void updateMap(current.id, (m) => ({ ...m, name }));
  };
  const remove = () => {
    setConfirming(false);
    writeMapView(current.id, null);
    void deleteMap(current.id);
  };

  return (
    <div className="map-panel">
      <MapView_ key={current.id} map={current} enc={inUse ? enc! : undefined} head={<>
        {renaming ? (
          <input aria-label="Map name" autoFocus defaultValue={current.name}
            onBlur={(e) => rename(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); else if (e.key === "Escape") { e.stopPropagation(); setRenaming(false); } }} />
        ) : (
          <select aria-label="Map" value={current.id} disabled={locked} title={locked ? "The running Encounter's Map" : undefined} onChange={(e) => setChosen(e.target.value)}>
            {maps.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        )}
        <button className="text-action" onClick={add} disabled={locked}>New map</button>
        <button className="text-action" onClick={() => { setConfirming(false); setRenaming(true); }} disabled={renaming}>Rename</button>
        {confirming ? (
          <>
            <button className="danger" onClick={remove}>Yes, delete it</button>
            <button className="text-action" onClick={() => setConfirming(false)}>Cancel</button>
          </>
        ) : <button className="text-action danger" onClick={() => setConfirming(true)} disabled={inUse} title={inUse ? "The running Encounter is played on this Map" : undefined}>Delete map</button>}
      </>} />
    </div>
  );
}

export default registerPanel({ id: "map", title: "Map", component: MapPanel });
