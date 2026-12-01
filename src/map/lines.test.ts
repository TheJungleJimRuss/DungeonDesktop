import { lineLabels, splitLineAt, splitSegment } from "./lines";
import { newCircle } from "./circle";
import type { MapLine } from "../storage/maps";

const line = (closed: boolean): MapLine => ({
  id: "a", closed, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }],
  segments: closed ? ["wall", "door", "plain"] : ["wall", "door"],
});

describe("splitSegment", () => {
  it("adds a point inside a segment; both halves keep its type", () => {
    const out = splitSegment(line(false), 1, { x: 4, y: 2 });
    expect(out.points).toEqual([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 2 }, { x: 4, y: 4 }]);
    expect(out.segments).toEqual(["wall", "door", "door"]);
  });
  it("splits the closing segment of a Shape by appending a point", () => {
    const out = splitSegment(line(true), 2, { x: 2, y: 2 });
    expect(out.points[3]).toEqual({ x: 2, y: 2 });
    expect(out.segments).toEqual(["wall", "door", "plain", "plain"]);
  });
  it("ignores an index that is not a segment", () => {
    expect(splitSegment(line(false), 5, { x: 0, y: 0 })).toEqual(line(false));
  });
});

describe("splitLineAt", () => {
  it("splits an open Line at an inner point into two that share it; segment types and fields stay", () => {
    const [a, b] = splitLineAt({ ...line(false), route: true }, 1, "b")!;
    expect(a).toEqual({ id: "a", closed: false, route: true, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }], segments: ["wall"] });
    expect(b).toEqual({ id: "b", closed: false, route: true, points: [{ x: 4, y: 0 }, { x: 4, y: 4 }], segments: ["door"] });
  });
  it("refuses an end point, a point that is not there, and a closed Shape", () => {
    expect(splitLineAt(line(false), 0, "b")).toBeNull();
    expect(splitLineAt(line(false), 2, "b")).toBeNull();
    expect(splitLineAt(line(false), 7, "b")).toBeNull();
    expect(splitLineAt(line(true), 1, "b")).toBeNull();
  });
});

describe("lineLabels", () => {
  it("numbers Circles apart from other Shapes", () => {
    const c1 = { ...newCircle({ x: 0, y: 0, r: 1 }), id: "c1" }, c2 = { ...newCircle({ x: 5, y: 0, r: 1 }), id: "c2" };
    const got = lineLabels([line(true), c1, { ...line(true), id: "b" }, c2, { ...line(false), id: "o" }]);
    expect([...got.values()]).toEqual(["Shape 1", "Circle 1", "Shape 2", "Circle 2", "Line 1"]);
  });
});
