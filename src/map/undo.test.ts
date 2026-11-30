import { describe, expect, it } from "vitest";
import type { MapLine, MapMarker, MapRecord, MapToken } from "../storage/maps";
import { MERGE_MS, UNDO_CAP, applyStep, diffMap, emptyUndo, endMerge, fieldMergeKey, nudgeMergeKey, pushStep, redoStep, touched, undoStep, withLocation, type MapStep } from "./undo";
import { newCircle } from "./circle";
import { mapLinePoints, scaleLine } from "./areas";

const pts = (p: [number, number][]) => p.map(([x, y]) => ({ x, y }));
const line = (id: string, p: [number, number][], closed = false, extra: Partial<MapLine> = {}): MapLine =>
  ({ id, closed, points: pts(p), segments: Array(closed ? p.length : p.length - 1).fill("plain"), ...extra });
const marker = (id: string, x = 0, y = 0): MapMarker => ({ id, x, y, name: id, color: "#000", icon: "pin", note: "" });
const token = (id: string, x = 0, y = 0, extra: Partial<MapToken> = {}): MapToken => ({ id, name: id, color: "#f00", x, y, ...extra });
const rec = (p: Partial<MapRecord> = {}): MapRecord =>
  ({ id: "m", campaignId: "c", name: "M", showGrid: true, lines: [], markers: [], tokens: [], createdAt: 0, updatedAt: 0, ...p });

describe("diffMap", () => {
  it("is null when no Line, Marker, Token or the Party Token changed (settings and name are not steps)", () => {
    const a = rec({ lines: [line("a", [[0, 0], [1, 0]])] });
    expect(diffMap(a, { ...a, showGrid: false, name: "N", updatedAt: 5 })).toBeNull();
    // a copy that is equal but rebuilt (other key order, an undefined key) is no change
    expect(diffMap(rec({ tokens: [token("t", 1, 1)] }), rec({ tokens: [{ y: 1, x: 1, color: "#f00", name: "t", id: "t", combatantId: undefined }] }))).toBeNull();
  });

  it("holds only the touched items", () => {
    const before = rec({ lines: [line("a", [[0, 0], [1, 0]]), line("b", [[0, 1], [1, 1]])], markers: [marker("k")], tokens: [token("t")] });
    const after = { ...before, lines: [before.lines[0], { ...before.lines[1], segments: ["wall" as const] }] };
    const s = diffMap(before, after)!;
    expect(s.lines.map((c) => c.id)).toEqual(["b"]);
    expect(s.markers).toEqual([]);
    expect(s.tokens).toEqual([]);
    expect(s.party).toBeUndefined();
  });

  it("labels the step from what changed, unless given one", () => {
    const l = line("a", [[0, 0], [1, 0]]), shape = line("s", [[0, 0], [1, 0], [1, 1]], true);
    const area = line("ar", [[0, 0], [1, 0], [1, 1]], true, { area: { kind: "Forest", color: "#0f0" } });
    expect(diffMap(rec(), rec({ lines: [l] }))!.label).toBe("Draw Line");
    expect(diffMap(rec(), rec({ lines: [shape] }))!.label).toBe("Draw Shape");
    expect(diffMap(rec({ lines: [area] }), rec())!.label).toBe("Delete Area");
    expect(diffMap(rec({ lines: [area] }), rec({ lines: [{ ...area, points: pts([[2, 0], [3, 0], [3, 1]]) }] }))!.label).toBe("Move Area");
    expect(diffMap(rec({ lines: [area] }), rec({ lines: [{ ...area, points: pts([[0, 0], [2, 0], [2, 2]]) }] }))!.label).toBe("Edit Area");
    expect(diffMap(rec(), rec({ markers: [marker("k")] }))!.label).toBe("Place Marker");
    expect(diffMap(rec({ markers: [marker("k")] }), rec({ markers: [marker("k", 3, 4)] }))!.label).toBe("Move Marker");
    expect(diffMap(rec({ tokens: [token("t")] }), rec({ tokens: [token("t", 1, 0)] }))!.label).toBe("Move Token");
    expect(diffMap(rec({ tokens: [token("t")] }), rec({ tokens: [{ ...token("t"), color: "#00f" }] }))!.label).toBe("Edit Token");
    expect(diffMap(rec(), rec({ partyToken: { x: 1, y: 1 } }))!.label).toBe("Add Party Token");
    expect(diffMap(rec({ partyToken: { x: 0, y: 0 } }), rec({ partyToken: { x: 1, y: 1 } }))!.label).toBe("Move Party Token");
    expect(diffMap(rec({ partyToken: { x: 0, y: 0 } }), rec())!.label).toBe("Remove Party Token");
    expect(diffMap(rec(), rec({ markers: [marker("k")], tokens: [token("t")] }))!.label).toBe("Edit 2 items");
    expect(diffMap(rec(), rec({ lines: [l] }), "Cut Area")!.label).toBe("Cut Area");
  });
});

describe("applyStep", () => {
  it("undo writes the before side back, redo the after side, for the touched items only", () => {
    const before = rec({ lines: [line("a", [[0, 0], [1, 0]])], markers: [marker("k")] });
    const after = { ...before, markers: [marker("k", 5, 5)], partyToken: { x: 2, y: 2 } };
    const s = diffMap(before, after)!;
    // something else changed meanwhile: an untouched Line and a new Token (an Encounter's)
    const now = { ...after, lines: [line("a", [[9, 9], [1, 0]])], tokens: [token("enc", 3, 3, { combatantId: "c1" })] };
    const undone = applyStep(now, s, "undo")!;
    expect(undone.markers).toEqual([marker("k")]);
    expect(undone.partyToken).toBeUndefined();
    expect("partyToken" in undone).toBe(false);
    expect(undone.lines).toEqual(now.lines);
    expect(undone.tokens).toEqual(now.tokens);
    const redone = applyStep(undone, s, "redo")!;
    expect(redone.markers).toEqual([marker("k", 5, 5)]);
    expect(redone.partyToken).toEqual({ x: 2, y: 2 });
  });

  it("restores a deleted item at its old place and removes an added one", () => {
    const before = rec({ lines: [line("a", [[0, 0], [1, 0]]), line("b", [[0, 1], [1, 1]]), line("c", [[0, 2], [1, 2]])] });
    const after = { ...before, lines: [before.lines[0], before.lines[2]] };
    const s = diffMap(before, after)!;
    expect(applyStep(after, s, "undo")!.lines.map((l) => l.id)).toEqual(["a", "b", "c"]);
    const added = diffMap(rec(), rec({ lines: [line("n", [[0, 0], [1, 0]])] }))!;
    expect(applyStep(rec({ lines: [line("n", [[0, 0], [1, 0]])] }), added, "undo")!.lines).toEqual([]);
  });

  it("is null (a conflict) when a touched item no longer matches what the step expects", () => {
    const before = rec({ markers: [marker("k")] });
    const after = rec({ markers: [marker("k", 5, 5)] });
    const s = diffMap(before, after)!;
    expect(applyStep(rec({ markers: [marker("k", 6, 6)] }), s, "undo")).toBeNull(); // moved elsewhere
    expect(applyStep(rec(), s, "undo")).toBeNull(); // deleted elsewhere
    expect(applyStep(rec({ markers: [marker("k")] }), s, "redo")).not.toBeNull();
    const add = diffMap(rec(), rec({ partyToken: { x: 1, y: 1 } }))!;
    expect(applyStep(rec({ partyToken: { x: 4, y: 4 } }), add, "undo")).toBeNull();
  });
});

describe("undo stacks", () => {
  // step i places Marker k<i> after k0..k<i-1>
  const ks = (n: number) => Array.from({ length: n }, (_, i) => marker(`k${i}`));
  const steps = (n: number) => Array.from({ length: n }, (_, i) => diffMap(rec({ markers: ks(i) }), rec({ markers: ks(i + 1) }))!);

  it("a new step clears redo; undo moves a step to redo and back", () => {
    const [s1, s2] = steps(2);
    let h = pushStep(pushStep(emptyUndo(), s1), s2);
    const map = rec({ markers: [marker("k0"), marker("k1")] });
    const u = undoStep(h, map)!;
    expect(u.step).toBe(s2);
    expect(u.map.markers.map((k) => k.id)).toEqual(["k0"]);
    expect(u.stacks.redo).toEqual([s2]);
    const r = redoStep(u.stacks, u.map)!;
    expect(r.map.markers.map((k) => k.id)).toEqual(["k0", "k1"]);
    h = pushStep(u.stacks, steps(3)[2]);
    expect(h.redo).toEqual([]);
  });

  it("skips (drops) steps that conflict and undoes the next one; nothing applicable gives null", () => {
    const [s1, s2] = steps(2);
    const h = pushStep(pushStep(emptyUndo(), s1), s2);
    const map = rec({ markers: [marker("k0"), { ...marker("k1"), name: "changed elsewhere" }] });
    const u = undoStep(h, map)!;
    expect(u.step).toBe(s1);
    expect(u.map.markers.map((k) => k.id)).toEqual(["k1"]); // k1 kept its outside change
    expect(u.stacks.undo).toEqual([]);
    expect(u.stacks.redo).toEqual([s1]);
    expect(undoStep(u.stacks, u.map)).toBeNull();
    expect(undoStep(pushStep(emptyUndo(), s1), rec())).toBeNull();
  });

  it("keeps at most the last 100 steps", () => {
    let h = emptyUndo();
    const all = steps(UNDO_CAP + 5);
    for (const s of all) h = pushStep(h, s);
    expect(UNDO_CAP).toBe(100);
    expect(h.undo).toHaveLength(100);
    expect(h.undo[0]).toBe(all[5]);
  });
});

describe("merging writes", () => {
  const area = (name?: string) => line("a", [[0, 0], [4, 0], [4, 4]], true, { area: { kind: "Forest", color: "#0f0", ...(name !== undefined ? { name } : {}) } });
  const write = (from: string | undefined, to: string, at: number, key = fieldMergeKey("a", "name")): MapStep =>
    ({ ...diffMap(rec({ lines: [area(from)] }), rec({ lines: [area(to)] }))!, merge: { key, at } });

  it("merges writes with the same key within the pause into one step: oldest before, newest after", () => {
    let h = emptyUndo();
    h = pushStep(h, write(undefined, "G", 0));
    h = pushStep(h, write("G", "Gr", 300));
    h = pushStep(h, write("Gr", "Grove", 300 + MERGE_MS));
    expect(h.undo).toHaveLength(1);
    expect(h.undo[0].lines[0].before).toEqual(area());
    expect(h.undo[0].lines[0].after).toEqual(area("Grove"));
    // one undo restores the blank name
    expect(undoStep(h, rec({ lines: [area("Grove")] }))!.map.lines[0]).toEqual(area());
  });

  it("starts a new step after the pause, after a blur (endMerge), for another key or after any other step", () => {
    const late = pushStep(pushStep(emptyUndo(), write(undefined, "G", 0)), write("G", "Gr", MERGE_MS + 1));
    expect(late.undo).toHaveLength(2);
    const blurred = pushStep(endMerge(pushStep(emptyUndo(), write(undefined, "G", 0))), write("G", "Gr", 10));
    expect(blurred.undo).toHaveLength(2);
    const other = pushStep(pushStep(emptyUndo(), write(undefined, "G", 0)), write("G", "Gr", 10, fieldMergeKey("a", "kind")));
    expect(other.undo).toHaveLength(2);
    const between = [write(undefined, "G", 0), diffMap(rec(), rec({ markers: [marker("k")] }))!, write("G", "Gr", 10)].reduce(pushStep, emptyUndo());
    expect(between.undo).toHaveLength(3);
  });

  it("drops the step when the merged writes change nothing; an undone step never merges again", () => {
    const round = pushStep(pushStep(emptyUndo(), write("A", "B", 0)), write("B", "A", 10));
    expect(round.undo).toHaveLength(0);
    const h = pushStep(emptyUndo(), write("A", "B", 0));
    const r = redoStep(undoStep(h, rec({ lines: [area("B")] }))!.stacks, rec({ lines: [area("A")] }))!;
    expect(r.stacks.undo[0].merge).toBeUndefined();
    expect(pushStep(r.stacks, write("B", "C", 10)).undo).toHaveLength(2);
  });

  it("merges the party location too", () => {
    const loc = (b: string | null, a: string | null) => ({ campaignId: "c", before: b, after: a });
    const s1: MapStep = { ...diffMap(rec({ partyToken: { x: 0, y: 0 } }), rec({ partyToken: { x: 1, y: 0 } }))!, location: loc(null, "x"), merge: { key: nudgeMergeKey(1), at: 0 } };
    const s2: MapStep = { ...diffMap(rec({ partyToken: { x: 1, y: 0 } }), rec({ partyToken: { x: 2, y: 0 } }))!, location: loc("x", "y"), merge: { key: nudgeMergeKey(1), at: 5 } };
    const h = pushStep(pushStep(emptyUndo(), s1), s2);
    expect(h.undo[0].party).toEqual({ before: { x: 0, y: 0 }, after: { x: 2, y: 0 } });
    expect(h.undo[0].location).toEqual(loc(null, "y"));
  });
  it("a held nudge noting the party location on each write keeps the location from before the first write", () => {
    // The Party Token crosses two linked places in one held press: each write's location is noted after it merged into the step.
    const loc = (b: string | null, a: string | null) => ({ campaignId: "c", before: b, after: a });
    const move = (x: number, at: number): MapStep =>
      ({ ...diffMap(rec({ partyToken: { x, y: 0 } }), rec({ partyToken: { x: x + 1, y: 0 } }))!, merge: { key: nudgeMergeKey(1), at } });
    let h = pushStep(emptyUndo(), move(0, 0));
    h = { ...h, undo: [withLocation(h.undo[0], loc(null, "x"))] };
    h = pushStep(h, move(1, 5));
    h = { ...h, undo: [withLocation(h.undo[0], loc("x", "y"))] };
    expect(h.undo).toHaveLength(1);
    expect(h.undo[0].location).toEqual(loc(null, "y"));
    // back where it started: no location change left in the step
    expect(withLocation(h.undo[0], loc("y", null)).location).toBeUndefined();
  });
});

describe("touched", () => {
  it("gives the items the step leaves on the Map in that direction", () => {
    const before = rec({ lines: [line("a", [[0, 0], [1, 0]])], markers: [marker("k")] });
    const after = rec({ lines: [], markers: [marker("k", 5, 5)], tokens: [token("t")], partyToken: { x: 2, y: 2 } });
    const s = diffMap(before, after)!;
    expect(touched(s, "undo")).toEqual({ lines: [before.lines[0]], markers: [marker("k")], tokens: [] });
    expect(touched(s, "redo")).toEqual({ lines: [], markers: [marker("k", 5, 5)], tokens: [token("t")], partyToken: { x: 2, y: 2 } });
  });
});

describe("a Circle in undo steps (spec 0017)", () => {
  it("a moved Circle is labelled Move; a resized one Edit; undo and redo carry the circle field", () => {
    const c = { ...newCircle({ x: 1, y: 1, r: 2 }), id: "c" };
    const before = rec({ lines: [c] });
    const moved = rec({ lines: [mapLinePoints(c, (p) => ({ x: p.x + 2, y: p.y + 0.5 }))] });
    const s = diffMap(before, moved)!;
    expect(s.label).toBe("Move Circle");
    expect(diffMap(before, rec({ lines: [scaleLine(c, { x: 1, y: 1 }, 2)] }))!.label).toBe("Edit Circle");
    const back = applyStep(moved, s, "undo")!;
    expect(back.lines[0]).toEqual(c);
    expect(applyStep(back, s, "redo")!.lines[0].circle).toEqual({ x: 3, y: 1.5, r: 2 });
  });

  it("far from the origin a pure move is still Move (tolerances follow the coordinates' size); a small resize is still Edit", () => {
    for (const far of [1e6, 1e7]) {
      const c = { ...newCircle({ x: far + 0.3, y: -far - 0.7, r: 0.3 }), id: "c" };
      const before = rec({ lines: [c] });
      const step = (x: number, y: number) => mapLinePoints(c, (p) => ({ x: p.x + x, y: p.y + y }));
      expect(diffMap(before, rec({ lines: [step(0.137, -2.71)] }))!.label).toBe("Move Circle");
      const shape = line("s", [[far + 0.1, far + 0.2], [far + 3.3, far + 0.2], [far + 1.7, far + 4.9]], true);
      const movedShape = mapLinePoints(shape, (p) => ({ x: p.x + 0.137, y: p.y - 2.71 }));
      expect(diffMap(rec({ lines: [shape] }), rec({ lines: [movedShape] }))!.label).toBe("Move Shape");
      expect(diffMap(before, rec({ lines: [scaleLine(c, c.circle!, 1.01)] }))!.label).toBe("Edit Circle");
    }
  });
});
