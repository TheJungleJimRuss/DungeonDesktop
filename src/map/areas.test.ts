import { describe, expect, it } from "vitest";
import type { MapLine } from "../storage/maps";
import { scaleBasis, scaleFactor, scaleLine } from "./areas";

const pts = (p: [number, number][]) => p.map(([x, y]) => ({ x, y }));

describe("scaleLine", () => {
  it("scales the outline and every Hole about the centre and keeps the other fields", () => {
    const l: MapLine = {
      id: "a", closed: true, segments: ["wall", "door", "plain", "plain"], points: pts([[0, 0], [4, 0], [4, 4], [0, 4]]),
      area: { kind: "Forest", color: "#0f0", name: "Wood", locked: true, holes: [pts([[1, 1], [2, 1], [2, 2]])] },
    };
    const s = scaleLine(l, { x: 2, y: 2 }, 2);
    expect(s.points).toEqual(pts([[-2, -2], [6, -2], [6, 6], [-2, 6]]));
    expect(s.area?.holes).toEqual([pts([[0, 0], [2, 0], [2, 2]])]);
    expect(s).toMatchObject({ id: "a", closed: true, segments: ["wall", "door", "plain", "plain"] });
    expect(s.area).toMatchObject({ kind: "Forest", color: "#0f0", name: "Wood", locked: true });
  });

  it("keeps a Route flag on an open Line", () => {
    const l: MapLine = { id: "r", closed: false, route: true, segments: ["plain"], points: pts([[0, 0], [2, 0]]) };
    expect(scaleLine(l, { x: 1, y: 0 }, 0.5)).toEqual({ ...l, points: pts([[0.5, 0], [1.5, 0]]) });
  });
});

describe("scaleFactor", () => {
  const c = { x: 0, y: 0 };
  it("is the pointer's distance from the centre over the press's distance", () => {
    expect(scaleFactor(c, { x: 2, y: 0 }, { x: 3, y: 4 }, 10, 1)).toBeCloseTo(2.5);
    expect(scaleFactor(c, { x: 4, y: 0 }, { x: 2, y: 0 }, 10, 1)).toBeCloseTo(0.5);
  });
  it("is clamped so the larger side never drops below minSize", () => {
    expect(scaleFactor(c, { x: 4, y: 0 }, { x: 0.1, y: 0 }, 10, 2)).toBeCloseTo(0.2);
    expect(scaleFactor(c, { x: 4, y: 0 }, { x: 0, y: 0 }, 10, 2)).toBeCloseTo(0.2);
  });
  it("never pushes a shape already below minSize bigger, but lets it grow", () => {
    expect(scaleFactor(c, { x: 4, y: 0 }, { x: 2, y: 0 }, 1, 2)).toBe(1);
    expect(scaleFactor(c, { x: 4, y: 0 }, { x: 8, y: 0 }, 1, 2)).toBeCloseTo(2);
  });
  it("is 1 when the press began at the centre or the size is zero", () => {
    expect(scaleFactor(c, c, { x: 5, y: 5 }, 10, 1)).toBe(1);
    expect(scaleFactor(c, { x: 1, y: 0 }, { x: 5, y: 0 }, 0, 1)).toBe(1);
  });
});

describe("scaleBasis", () => {
  it("is the centre of the outline's box and its larger side", () => {
    const l: MapLine = { id: "l", closed: false, segments: ["plain", "plain"], points: pts([[0, 0], [6, 1], [2, 3]]) };
    expect(scaleBasis(l)).toEqual({ centre: { x: 3, y: 1.5 }, size: 6 });
  });
});
