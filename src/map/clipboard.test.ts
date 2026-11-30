import { newMapRecord, type MapLine, type MapRecord } from "../storage/maps";
import { clearClip, copyItems, pasteClip, readClip, writeClip } from "./clipboard";
import { PARTY_ID, type SelItem } from "./selection";
import { circleOutline, newCircle } from "./circle";

const area = (id: string, pts: [number, number][], locationId?: string): MapLine => ({
  id, closed: true, points: pts.map(([x, y]) => ({ x, y })), segments: pts.map(() => "plain"),
  area: { kind: "room", color: "#123", name: "Hall", ...(locationId ? { locationId } : {}), holes: [[{ x: 1, y: 1 }, { x: 2, y: 1 }, { x: 2, y: 2 }]] },
});
const base = (): MapRecord => ({
  ...newMapRecord("c1", "One"),
  lines: [area("a1", [[0, 0], [4, 0], [4, 3], [0, 3]], "loc1")],
  markers: [{ id: "k1", x: 3.5, y: 2.25, name: "Door", color: "#000", icon: "pin", note: "n", locationId: "loc2", placedAt: 64, priority: "major" }],
  tokens: [{ id: "t1", name: "Old name", color: "#f00", x: 1, y: 1, combatantId: "c9" }, { id: "t2", name: "Guard", color: "#0f0", x: 2, y: 2 }],
  partyToken: { x: 5, y: 5 },
});
const all: SelItem[] = [{ kind: "line", id: "a1" }, { kind: "marker", id: "k1" }, { kind: "token", id: "t1" }, { kind: "token", id: "t2" }];
let n = 0;
const newId = () => `new${++n}`;
beforeEach(() => { n = 0; clearClip(); });

describe("copyItems", () => {
  it("holds deep copies relative to the selection's bounds centre, the zoom and the bounds; never the Party Token", () => {
    const m = base();
    const clip = copyItems(m, [...all, { kind: "party", id: PARTY_ID }], 32)!;
    expect(clip.pxPerSquare).toBe(32);
    expect(clip.bounds).toEqual({ x0: 0, y0: 0, x1: 4, y1: 3 }); // the Party Token's square is not in it
    expect(clip.lines[0].points[0]).toEqual({ x: -2, y: -1.5 });
    expect(clip.lines[0].area!.holes![0][0]).toEqual({ x: -1, y: -0.5 });
    expect(clip.markers[0]).toMatchObject({ x: 1.5, y: 0.75 });
    expect(clip.tokens.map((t) => [t.x, t.y])).toEqual([[-1, -0.5], [0, 0.5]]);
    m.lines[0].points[0].x = 99; // a deep copy: later edits never reach the clip
    expect(clip.lines[0].points[0].x).toBe(-2);
  });

  it("takes a linked Token's shown name and drops its link; Areas and Markers lose their Location", () => {
    const clip = copyItems(base(), all, 32, { token: (t) => (t.id === "t1" ? "Goblin 1" : t.name) })!;
    expect(clip.tokens[0]).toEqual({ id: "t1", name: "Goblin 1", color: "#f00", x: -1, y: -0.5 });
    expect(clip.lines[0].area).not.toHaveProperty("locationId");
    expect(clip.markers[0]).not.toHaveProperty("locationId");
  });

  it("names a copied linked Marker or Area after its Location, as they were shown", () => {
    const names: Record<string, string> = { loc1: "Riverton", loc2: "Old Mill" };
    const clip = copyItems(base(), all, 32, { location: (id) => names[id] })!;
    expect(clip.lines[0].area!.name).toBe("Riverton");
    expect(clip.markers[0].name).toBe("Old Mill");
  });

  it("is null when nothing copyable is selected (only the Party Token, or nothing)", () => {
    expect(copyItems(base(), [{ kind: "party", id: PARTY_ID }], 32)).toBeNull();
    expect(copyItems(base(), [], 32)).toBeNull();
  });
});

describe("pasteClip", () => {
  it("adds copies with new ids centred on `at`, keeping layout, Tokens on whole squares, and returns them as items", () => {
    const m = base();
    const clip = copyItems(m, [{ kind: "line", id: "a1" }, { kind: "token", id: "t2" }], 32)!;
    const { map, items } = pasteClip(newMapRecord("c2", "Two"), clip, { x: 10.3, y: 20.6 }, 32, newId);
    // centre (2, 1.5) moved to (10.3, 20.6), shift (8.3, 19.1) rounded to (8, 19) because a Token is in it
    expect(map.lines[0].points[0]).toEqual({ x: 8, y: 19 });
    expect(map.lines[0].area!.holes![0][0]).toEqual({ x: 9, y: 20 });
    expect(map.tokens[0]).toMatchObject({ x: 10, y: 21, name: "Guard" });
    expect(map.lines[0].id).toBe("new1");
    expect(map.tokens[0].id).toBe("new2");
    expect(items).toEqual([{ kind: "line", id: "new1" }, { kind: "token", id: "new2" }]);
  });

  it("without Tokens lands exactly on `at`", () => {
    const clip = copyItems(base(), [{ kind: "marker", id: "k1" }], 32)!;
    const { map } = pasteClip(newMapRecord("c2", "Two"), clip, { x: 0.3, y: -7.7 }, 32, newId);
    expect(map.markers[0]).toMatchObject({ x: 0.3, y: -7.7, name: "Door", priority: "major" });
  });

  it("keeps what was on the Map, never adds a Party Token, and pastes repeatedly with fresh ids", () => {
    const target = base();
    const clip = copyItems(target, all, 32)!;
    const once = pasteClip(target, clip, { x: 0, y: 0 }, 32, newId).map;
    const twice = pasteClip(once, clip, { x: 0, y: 0 }, 32, newId).map;
    expect(twice.lines.map((l) => l.id)).toEqual(["a1", "new1", "new5"]);
    expect(twice.tokens).toHaveLength(6);
    expect(twice.partyToken).toEqual({ x: 5, y: 5 });
    expect(twice.tokens.every((t) => !("combatantId" in t) || t.id === "t1")).toBe(true);
  });

  it("scales each Marker's placedAt by the zoom change so it fades as when copied (absent = 32)", () => {
    const m = base();
    m.markers.push({ id: "k2", x: 0, y: 0, name: "Pin", color: "#000", icon: "pin", note: "" });
    const clip = copyItems(m, [{ kind: "marker", id: "k1" }, { kind: "marker", id: "k2" }], 16)!;
    const { map } = pasteClip(newMapRecord("c2", "Two"), clip, { x: 0, y: 0 }, 4, newId);
    expect(map.markers.map((k) => k.placedAt)).toEqual([16, 8]);
  });
});

describe("the window's clip", () => {
  it("keeps the last copy until replaced", () => {
    expect(readClip()).toBeNull();
    const clip = copyItems(base(), all, 32)!;
    writeClip(clip);
    expect(readClip()).toBe(clip);
  });
});

describe("a Circle on the Map clipboard (spec 0017)", () => {
  it("copies and pastes as a Circle, repositioned with its outline regenerated, the radius kept", () => {
    const m: MapRecord = { ...newMapRecord("c1", "One"), lines: [{ ...newCircle({ x: 2, y: 3, r: 1 }, "wall"), id: "c1" }] };
    const clip = copyItems(m, [{ kind: "line", id: "c1" }], 32)!;
    expect(clip.lines[0].circle).toEqual({ x: 0, y: 0, r: 1 }); // relative to the box centre, which is the Circle's centre
    expect(clip.lines[0].points).toEqual(circleOutline(clip.lines[0].circle!));
    const { map: pasted } = pasteClip(m, clip, { x: 10, y: -4 }, 64, newId);
    const c = pasted.lines[1];
    expect(c).toMatchObject({ id: "new1", closed: true, circle: { x: 10, y: -4, r: 1 } });
    expect(c.points).toEqual(circleOutline(c.circle!));
    expect(c.segments.every((s) => s === "wall")).toBe(true);
    expect(m.lines[0].circle).toEqual({ x: 2, y: 3, r: 1 }); // the original is untouched
  });
});
