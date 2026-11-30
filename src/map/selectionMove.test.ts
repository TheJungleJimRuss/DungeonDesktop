import { selectionDelta, selectionNudgeStep, moveItems, scaleItems, scaleSquare, selectionBounds } from "./selectionMove";
import type { MapLine, MapRecord } from "../storage/maps";
import { circleOutline, newCircle } from "./circle";
import type { SelItem } from "./selection";

const shape = (id: string): MapLine => ({
  id, closed: true, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }], segments: ["plain", "plain", "plain"],
  area: { kind: "Forest", color: "#000", holes: [[{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }]] },
});
const map = (): MapRecord => ({
  id: "m", campaignId: "c", name: "M", showGrid: true, createdAt: 0, updatedAt: 0,
  lines: [shape("a1"), { id: "l2", closed: false, points: [{ x: 9, y: 9 }, { x: 10, y: 9 }], segments: ["plain"] }],
  markers: [{ id: "k1", x: 0.5, y: 0.25, name: "Inn", color: "#000", icon: "pin", note: "" }, { id: "k2", x: 7, y: 7, name: "Well", color: "#000", icon: "pin", note: "" }],
  tokens: [{ id: "t1", x: 3, y: 3, name: "Orc", color: "#000" }, { id: "t2", x: 8, y: 8, name: "Elf", color: "#000" }],
  partyToken: { x: 5, y: 5 },
});
const all: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "marker", id: "k1" }, { kind: "token", id: "t1" }, { kind: "party", id: "party-token" }];

describe("moveItems", () => {
  it("moves every point of selected Lines (Hole points too), Markers by their point, Tokens and the Party Token by their square", () => {
    const m = moveItems(map(), all, { x: 2, y: -1 });
    expect(m.lines[0].points).toEqual([{ x: 2, y: -1 }, { x: 6, y: -1 }, { x: 6, y: 3 }]);
    expect(m.lines[0].area?.holes).toEqual([[{ x: 3, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 1 }]]);
    expect(m.markers[0]).toMatchObject({ x: 2.5, y: -0.75 });
    expect(m.tokens[0]).toMatchObject({ x: 5, y: 2 });
    expect(m.partyToken).toEqual({ x: 7, y: 4 });
  });

  it("leaves unselected items alone (same objects)", () => {
    const before = map(), m = moveItems(before, all, { x: 1, y: 1 });
    expect(m.lines[1]).toBe(before.lines[1]);
    expect(m.markers[1]).toBe(before.markers[1]);
    expect(m.tokens[1]).toBe(before.tokens[1]);
    expect(moveItems(before, [{ kind: "token", id: "t1" }], { x: 1, y: 0 }).partyToken).toBe(before.partyToken);
  });

  it("rounds Tokens and the Party Token to whole squares", () => {
    const m = moveItems(map(), all, { x: 0.4, y: 0.6 });
    expect(m.tokens[0]).toMatchObject({ x: 3, y: 4 });
    expect(m.partyToken).toEqual({ x: 5, y: 6 });
  });

  it("returns the same record for a zero move", () => {
    const before = map();
    expect(moveItems(before, all, { x: 0, y: 0 })).toBe(before);
  });
});

describe("selectionDelta", () => {
  const drawn: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "marker", id: "k1" }];
  it("snaps to whole squares when a Token or the Party Token is selected, so the layout stays exact", () => {
    expect(selectionDelta({ x: 1.4, y: -2.6 }, all, 4)).toEqual({ x: 1, y: -3 });
    expect(selectionDelta({ x: 1.4, y: 0.2 }, [...drawn, { kind: "party", id: "party-token" }], false)).toEqual({ x: 1, y: 0 });
  });
  it("snaps drawn things to the shown grid step when snapping is on, else leaves the move free", () => {
    expect(selectionDelta({ x: 3.1, y: -1.2 }, drawn, 2)).toEqual({ x: 4, y: -2 });
    expect(selectionDelta({ x: 3.1, y: -1.2 }, drawn, false)).toEqual({ x: 3.1, y: -1.2 });
  });
});

describe("selectionNudgeStep", () => {
  it("is one shown-grid step for drawn things, one square with a Token or the Party Token", () => {
    expect(selectionNudgeStep([{ kind: "line", id: "a1" }, { kind: "marker", id: "k1" }], 4)).toBe(4);
    expect(selectionNudgeStep(all, 4)).toBe(1);
  });
});

describe("scaleItems", () => {
  const c = { x: 2, y: 2 };
  it("scales every point of selected Lines (Hole points too) about the centre", () => {
    const m = scaleItems(map(), all, c, 2);
    expect(m.lines[0].points).toEqual([{ x: -2, y: -2 }, { x: 6, y: -2 }, { x: 6, y: 6 }]);
    expect(m.lines[0].area?.holes).toEqual([[{ x: 0, y: 0 }, { x: 2, y: 0 }, { x: 2, y: 2 }]]);
  });

  it("moves Markers' points about the centre and keeps everything else about them", () => {
    const m = scaleItems(map(), all, c, 2);
    expect(m.markers[0]).toEqual({ ...map().markers[0], x: -1, y: -1.5 });
  });

  it("moves Tokens and the Party Token by their square centre, then rounds them to a whole square (their size never changes)", () => {
    const m = scaleItems(map(), all, c, 2);
    expect(m.tokens[0]).toEqual({ ...map().tokens[0], x: 5, y: 5 }); // centre 3.5 -> 5.5: square 5
    expect(m.partyToken).toEqual({ x: 9, y: 9 }); // centre 5.5 -> 9.5: square 9
    const shrunk = scaleItems(map(), all, c, 0.3);
    expect(shrunk.tokens[0]).toMatchObject({ x: 2, y: 2 }); // centre 3.5 -> 2.45, minus 0.5 = 1.95: square 2
    expect(Number.isInteger(shrunk.partyToken!.x)).toBe(true);
  });

  it("leaves unselected items alone (same objects); a factor of 1 hands back the Map itself", () => {
    const before = map(), m = scaleItems(before, all, c, 3);
    expect(m.lines[1]).toBe(before.lines[1]);
    expect(m.markers[1]).toBe(before.markers[1]);
    expect(m.tokens[1]).toBe(before.tokens[1]);
    expect(scaleItems(before, [{ kind: "token", id: "t1" }], c, 2).partyToken).toBe(before.partyToken);
    expect(scaleItems(before, all, c, 1)).toBe(before);
  });

  it("scaleSquare keeps a square's other fields", () => {
    expect(scaleSquare({ x: 0, y: 0, name: "A" }, { x: 0.5, y: 0.5 }, 5)).toEqual({ x: 0, y: 0, name: "A" });
  });
});

describe("selectionBounds", () => {
  it("unions Line points (Holes too), Marker points and Token squares", () => {
    expect(selectionBounds(map(), all)).toEqual({ x0: 0, y0: 0, x1: 6, y1: 6 }); // Party Token square 5..6
    expect(selectionBounds(map(), [{ kind: "marker", id: "k1" }, { kind: "token", id: "t2" }])).toEqual({ x0: 0.5, y0: 0.25, x1: 9, y1: 9 });
  });

  it("is null for nothing that exists", () => {
    expect(selectionBounds(map(), [{ kind: "line", id: "gone" }])).toBeNull();
  });
});

describe("a Circle in a Map selection (spec 0017)", () => {
  const withCircle = (): MapRecord => ({ ...map(), lines: [...map().lines, { ...newCircle({ x: 6, y: 2, r: 2 }), id: "c1" }] });
  const sel: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "line", id: "c1" }];
  const circleOf = (m: MapRecord) => m.lines.find((l) => l.id === "c1")!;
  it("moveItems moves its centre, keeps its radius and regenerates its outline", () => {
    const c = circleOf(moveItems(withCircle(), sel, { x: -1, y: 3 }));
    expect(c.circle).toEqual({ x: 5, y: 5, r: 2 });
    expect(c.points).toEqual(circleOutline(c.circle!));
  });
  it("scaleItems scales it about the selection's centre, staying a Circle", () => {
    const c = circleOf(scaleItems(withCircle(), sel, { x: 4, y: 2 }, 0.5));
    expect(c.circle!.x).toBeCloseTo(5, 12);
    expect(c.circle!.y).toBeCloseTo(2, 12);
    expect(c.circle!.r).toBeCloseTo(1, 12);
    expect(c.points).toEqual(circleOutline(c.circle!));
  });
  it("selectionBounds includes its outline", () => {
    expect(selectionBounds(withCircle(), [{ kind: "line", id: "c1" }])).toEqual({ x0: 4, y0: 0, x1: 8, y1: 4 });
  });
});
