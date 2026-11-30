import { CIRCLE_POINTS, SHAPE_POINTS, circleOutline, circlePath, circleToShape, mapCircle, newCircle } from "./circle";
import { cutArea, normaliseArea } from "./cut";
import { applyAreaCut, dragRadius, mapLinePoints, scaleLine, withRadius } from "./areas";
import { lineNoun } from "./lines";

describe("circleOutline", () => {
  it("gives 64 distinct points, every one at radius r from the centre", () => {
    const pts = circleOutline({ x: 3, y: -2, r: 5 });
    expect(pts).toHaveLength(CIRCLE_POINTS);
    for (const p of pts) expect(Math.hypot(p.x - 3, p.y + 2)).toBeCloseTo(5, 10);
    expect(new Set(pts.map((p) => `${p.x.toFixed(6)},${p.y.toFixed(6)}`)).size).toBe(CIRCLE_POINTS);
  });

  it("is a ring: the first point is not repeated, the last sits one step before it", () => {
    const pts = circleOutline({ x: 0, y: 0, r: 1 }, 8);
    expect(pts[0]).toEqual({ x: 1, y: 0 });
    expect(pts[7].x).toBeCloseTo(Math.cos(-Math.PI / 4), 10);
    expect(pts[7].y).toBeCloseTo(Math.sin(-Math.PI / 4), 10);
  });
});

describe("newCircle", () => {
  it("is a closed Shape with the circle set, its outline as points and every segment plain", () => {
    const l = newCircle({ x: 1, y: 2, r: 3 });
    expect(l.closed).toBe(true);
    expect(l.circle).toEqual({ x: 1, y: 2, r: 3 });
    expect(l.points).toEqual(circleOutline({ x: 1, y: 2, r: 3 }));
    expect(l.segments).toHaveLength(l.points.length);
    expect(new Set(l.segments)).toEqual(new Set(["plain"]));
  });
});

describe("mapping a Circle", () => {
  it("moves its centre and scales its radius with the outline", () => {
    expect(mapCircle({ x: 1, y: 1, r: 2 }, (p) => ({ x: p.x + 4, y: p.y - 1 }))).toEqual({ x: 5, y: 0, r: 2 });
    const scaled = scaleLine(newCircle({ x: 2, y: 0, r: 1 }), { x: 0, y: 0 }, 3);
    expect(scaled.circle).toEqual({ x: 6, y: 0, r: 3 });
    for (const p of scaled.points) expect(Math.hypot(p.x - 6, p.y)).toBeCloseTo(3, 10);
  });

  it("keeps the radius exactly over many moves, even far from the origin (no drift)", () => {
    for (const far of [0, 1e6, 3e7]) {
      const start = { x: far + 0.3, y: -2 * far - 0.7, r: 0.1 + 0.2 };
      let c = start;
      for (let i = 0; i < 100; i++) c = mapCircle(c, (p) => ({ x: p.x + 0.37 * (i % 3 - 1), y: p.y - 0.11 }));
      expect(c.r).toBe(start.r);
      let l = newCircle(start);
      for (let i = 0; i < 100; i++) l = mapLinePoints(l, (p) => ({ x: p.x + 1.3, y: p.y + 0.7 }));
      expect(l.circle!.r).toBe(start.r);
    }
  });

  it("leaves Lines without a circle without one", () => {
    const l = mapLinePoints({ id: "a", closed: true, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }], segments: ["plain", "plain", "plain"] }, (p) => p);
    expect("circle" in l).toBe(false);
  });
});

describe("radius handle helpers (ticket 03)", () => {
  it("withRadius keeps the centre, sets r exactly and regenerates the outline", () => {
    const l = withRadius(newCircle({ x: 2, y: -1, r: 3 }), 5);
    expect(l.circle).toEqual({ x: 2, y: -1, r: 5 });
    expect(l.points).toHaveLength(CIRCLE_POINTS);
    for (const p of l.points) expect(Math.hypot(p.x - 2, p.y + 1)).toBeCloseTo(5, 10);
  });
  it("dragRadius is the pointer's distance, held at the minimum unless already smaller", () => {
    const c = { x: 0, y: 0, r: 2 };
    expect(dragRadius(c, { x: 3, y: 4 }, 0.1)).toBe(5);
    expect(dragRadius(c, { x: 0, y: 0 }, 0.1)).toBe(0.1);
    expect(dragRadius({ ...c, r: 0.05 }, { x: 0, y: 0 }, 0.1)).toBe(0.05);
  });
  it("lineNoun calls a Circle a Circle, and a Circle Area an Area", () => {
    const c = newCircle({ x: 0, y: 0, r: 1 });
    expect(lineNoun(c)).toBe("Circle");
    expect(lineNoun({ ...c, area: { kind: "water", color: "#00f" } })).toBe("Area");
  });
});

describe("circleToShape (Turn into Shape)", () => {
  it("gives a closed Shape of 32 points at radius r, every segment the Circle's kind, no circle; id, Area and Holes kept", () => {
    const hole = [{ x: 1, y: 1 }, { x: 1.5, y: 1 }, { x: 1, y: 1.5 }];
    const c = { ...newCircle({ x: 1, y: 2, r: 3 }, "wall"), area: { kind: "forest", color: "#000", holes: [hole] } };
    const s = circleToShape(c);
    expect(s.circle).toBeUndefined();
    expect("circle" in s).toBe(false);
    expect(s).toMatchObject({ id: c.id, closed: true, area: c.area });
    expect(s.points).toHaveLength(SHAPE_POINTS);
    for (const p of s.points) expect(Math.hypot(p.x - 1, p.y - 2)).toBeCloseTo(3, 10);
    expect(s.segments).toEqual(Array(SHAPE_POINTS).fill("wall"));
    expect(lineNoun(s)).toBe("Area");
    expect(lineNoun(circleToShape(newCircle({ x: 0, y: 0, r: 1 })))).toBe("Shape");
  });

  it("leaves an ordinary Line unchanged", () => {
    const l = { id: "l", closed: false, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }], segments: ["door" as const] };
    expect(circleToShape(l)).toBe(l);
  });
});

describe("Circle Areas and cuts", () => {
  const square = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
  const area = () => ({ ...newCircle({ x: 0, y: 0, r: 5 }, "wall"), area: { kind: "Lake", color: "#00f" } });

  it("a cut fully inside makes a Hole and the Circle stays a Circle (outline untouched)", () => {
    const l = area(), r = cutArea(l.points, [], square(-1, -1, 2), l.segments);
    expect(r.kind).toBe("hole");
    if (r.kind !== "hole") return;
    const next = applyAreaCut(l, { holes: r.holes });
    expect(next.circle).toEqual({ x: 0, y: 0, r: 5 });
    expect(next.points).toBe(l.points);
    expect(next.area?.holes).toHaveLength(1);
  });

  it("a cut across the edge makes a Notch, which drops `circle`: an ordinary Shape with the new outline", () => {
    const l = area(), r = cutArea(l.points, [], square(3, -1, 4), l.segments);
    expect(r.kind).toBe("notch");
    if (r.kind !== "notch") return;
    const next = applyAreaCut(l, r);
    expect(next.circle).toBeUndefined();
    expect(next.points).toEqual(r.outline);
    expect(next.segments).toEqual(r.segments);
    expect(next.area).toEqual({ kind: "Lake", color: "#00f" }); // no Holes: `holes` dropped
  });

  it("a cutter away from a Circle Area misses, and a Circle Area with a Hole normalises as ok (rounding is not a change)", () => {
    const l = area();
    expect(cutArea(l.points, [], square(20, 20, 2)).kind).toBe("miss");
    expect(normaliseArea(l.points, [square(-1, -1, 2)], l.segments)).toEqual({ kind: "ok", holes: [square(-1, -1, 2)] });
    expect(normaliseArea(l.points, [square(4, -1, 3)], l.segments).kind).toBe("notch"); // a Hole pulled across the edge
  });

  it("a Circle as the cutter cuts with its outline (a round Hole in a square Area)", () => {
    const cutter = newCircle({ x: 5, y: 5, r: 2 });
    const r = cutArea(square(0, 0, 10), [], cutter.points);
    expect(r.kind).toBe("hole");
    if (r.kind === "hole") expect(r.holes[0]).toHaveLength(CIRCLE_POINTS);
  });

  it("circlePath is two arcs round the centre, in drawing units", () => {
    expect(circlePath({ x: 1, y: 2, r: 3 }, 10)).toBe("M40 20 A30 30 0 1 0 -20 20 A30 30 0 1 0 40 20 Z");
  });
});
