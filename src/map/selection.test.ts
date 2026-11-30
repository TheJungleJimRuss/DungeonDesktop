import { addItems, deleteItems, existing, itemsInBox, selectionSummary, toggleItem, type SelItem } from "./selection";
import type { MapLine, MapRecord } from "../storage/maps";

const line = (id: string, extra: Partial<MapLine> = {}): MapLine => ({ id, closed: false, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], segments: ["plain"], ...extra });
const area = (id: string) => line(id, { closed: true, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 1, y: 1 }], segments: ["plain", "plain", "plain"], area: { kind: "Forest", color: "#000" } as MapLine["area"] });
const map = (): MapRecord => ({
  id: "m", campaignId: "c", name: "M", showGrid: true, lines: [line("l1"), area("a1"), area("a2"), line("r1", { route: true })],
  markers: [{ id: "k1", x: 0, y: 0, name: "Inn", color: "#000", icon: "pin", note: "" }],
  tokens: [{ id: "t1", x: 0, y: 0, name: "Orc", color: "#000" }], partyToken: { x: 2, y: 2 },
} as MapRecord);

describe("Map selection", () => {
  it("toggles an item in and out, keeping order", () => {
    let s: SelItem[] = [{ kind: "line", id: "a" }];
    s = toggleItem(s, { kind: "marker", id: "b" });
    expect(s).toEqual([{ kind: "line", id: "a" }, { kind: "marker", id: "b" }]);
    s = toggleItem(s, { kind: "line", id: "a" });
    expect(s).toEqual([{ kind: "marker", id: "b" }]);
    expect(toggleItem(s, { kind: "token", id: "b" })).toHaveLength(2); // same id, other kind: a different item
  });

  it("counts by kind in glossary nouns", () => {
    const m = map();
    const s: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "marker", id: "k1" }, { kind: "line", id: "a2" }];
    expect(selectionSummary(s, m.lines)).toBe("3 selected (2 Areas, 1 Marker)");
    expect(selectionSummary([{ kind: "token", id: "t1" }, { kind: "party", id: "party-token" }, { kind: "line", id: "r1" }, { kind: "line", id: "l1" }], m.lines))
      .toBe("4 selected (1 Line, 1 Route, 1 Token, 1 Party Token)");
    const c = line("c1", { closed: true, circle: { x: 0, y: 0, r: 1 } });
    expect(selectionSummary([{ kind: "line", id: "c1" }, { kind: "line", id: "l1" }], [...m.lines, c])).toBe("2 selected (1 Line, 1 Circle)");
  });

  it("keeps only items that exist and deletes all selected at once", () => {
    const m = map();
    const s: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "line", id: "gone" }, { kind: "token", id: "t1" }, { kind: "party", id: "party-token" }];
    expect(existing(s, m)).toHaveLength(3);
    const d = deleteItems(m, s);
    expect(d.lines.map((l) => l.id)).toEqual(["l1", "a2", "r1"]);
    expect(d.tokens).toEqual([]);
    expect(d.markers).toHaveLength(1);
    expect(d.partyToken).toBeUndefined();
    expect(existing(s, d)).toEqual([]);
  });
});

describe("itemsInBox", () => {
  const sq = (id: string, x: number, y: number, w: number, extra: Partial<MapLine> = {}): MapLine => line(id, {
    closed: true, points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + w }, { x, y: y + w }], segments: ["plain", "plain", "plain", "plain"], ...extra,
  });
  const room = (): MapRecord => ({
    id: "m", campaignId: "c", name: "M", showGrid: true,
    lines: [
      sq("big", -50, -50, 100, { area: { kind: "Plains", color: "#0a0" } as MapLine["area"] }), // the background, never fully inside
      sq("wall", 1, 1, 4), // a Shape inside
      line("path", { points: [{ x: 2, y: 2 }, { x: 4, y: 3 }], route: true }), // a Route inside
      sq("half", 4, 4, 4), // crosses the box edge
      sq("holey", 1, 6, 2, { area: { kind: "Pond", color: "#00a", holes: [[{ x: 1.2, y: 6.2 }, { x: 1.8, y: 6.2 }, { x: 1.8, y: 6.8 }]] } as MapLine["area"] }),
      sq("locked", 2, 2, 1, { area: { kind: "Rock", color: "#555", locked: true } as MapLine["area"] }),
    ],
    markers: [{ id: "k-in", x: 3, y: 3, name: "Inn", color: "#000", icon: "pin", note: "" }, { id: "k-out", x: 9, y: 3, name: "Far", color: "#000", icon: "pin", note: "" }],
    tokens: [{ id: "t-in", x: 2, y: 2, name: "Orc", color: "#000" }, { id: "t-edge", x: 6, y: 6, name: "Rat", color: "#000" }], // t-edge's square ends at 7,7
    partyToken: { x: 3, y: 4 },
  } as MapRecord);
  const box = { x0: 0, y0: 0, x1: 6.5, y1: 9 };

  it("takes only what lies fully inside: Line points, Marker points, Token squares; locked Areas skipped", () => {
    const got = itemsInBox(room(), box, 32);
    expect(got).toEqual([
      { kind: "line", id: "wall" }, { kind: "line", id: "path" }, { kind: "line", id: "holey" },
      { kind: "marker", id: "k-in" }, { kind: "token", id: "t-in" }, { kind: "party", id: "party-token" },
    ]);
  });

  it("an Area is taken only when its Hole points are inside too", () => {
    const m = room();
    m.lines = m.lines.map((l) => (l.id === "holey" ? { ...l, area: { ...l.area!, holes: [[{ x: 1.2, y: 6.2 }, { x: 1.8, y: 9.5 }, { x: 1.2, y: 6.8 }]] } } : l));
    expect(itemsInBox(m, box, 32).some((s) => s.id === "holey")).toBe(false);
  });

  it("skips what is not drawn at this zoom: faded Lines, Areas, Markers and Tokens (the Party Token never fades)", () => {
    const got = itemsInBox(room(), box, 0.5); // a 4-square Shape is 2 px, a Token square half a pixel, Markers placed at 32 px are far past 10x
    expect(got).toEqual([{ kind: "party", id: "party-token" }]);
  });
});

describe("addItems", () => {
  it("adds without removing or repeating", () => {
    expect(addItems([{ kind: "line", id: "a" }], [{ kind: "line", id: "a" }, { kind: "token", id: "t" }])).toEqual([{ kind: "line", id: "a" }, { kind: "token", id: "t" }]);
  });
});
