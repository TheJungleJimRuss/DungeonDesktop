import { expect, test, type Page } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap, storedLines, storedMap } from "./map-helpers";

type Circle = { x: number; y: number; r: number };
const circles = async (page: Page) => (await storedLines(page)).map((l) => (l as unknown as { circle?: Circle }).circle);

test("dragging from the centre draws a Circle with a live radius label; release selects it; undo removes it (spec 0017)", async ({ page }) => {
  const map = await openMap(page, "Circle Camp");
  const at = await gridAt(map);
  await page.keyboard.press("c");
  await expect(map.getByRole("button", { name: "Circle", exact: true })).toHaveAttribute("aria-pressed", "true");
  await page.mouse.move(...at(2, 2, 0.3)); // off the grid: the centre never snaps
  await page.mouse.down();
  await page.mouse.move(...at(4, 2, 0.3), { steps: 4 });
  await page.mouse.move(...at(5, 2, 0.3), { steps: 4 });
  await expect(map.getByLabel("Circle radius")).toHaveText(/^(14\.9\d*|15(\.0\d*)?) ft$/); // 3 squares, give or take the pointer's rounding
  await page.mouse.up();
  await expect.poll(async () => (await circles(page)).length).toBe(1);
  const [c] = await circles(page);
  expect(c!.x).toBeCloseTo(2.3, 1); expect(c!.y).toBeCloseTo(2.3, 1); expect(c!.r).toBeCloseTo(3, 1);
  expect((await storedLines(page))[0].points).toHaveLength(64);
  await expect(map.getByRole("button", { name: "Select" })).toHaveAttribute("aria-pressed", "true");
  const shape = map.getByRole("button", { name: "Circle 1", exact: true });
  await expect(shape).toHaveAttribute("aria-pressed", "true");
  await expect(shape.locator("circle.map-plain")).toHaveCount(1);
  await expect(map.getByTestId("circle-preview")).toHaveCount(0);
  await expect(map.getByRole("button", { name: /^Point \d+ of Circle 1$/ })).toHaveCount(0); // its outline is never dragged point by point

  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await storedLines(page)).length).toBe(0);
});

test("Shift on release keeps the Circle tool; Esc mid-drag cancels; a tiny drag makes nothing", async ({ page }) => {
  const map = await openMap(page, "Circle Camp 2");
  const at = await gridAt(map);
  await map.getByRole("button", { name: "Circle", exact: true }).click();

  // Shift held on release: the Circle is made and the tool stays.
  await page.mouse.move(...at(-3, 0));
  await page.mouse.down();
  await page.mouse.move(...at(-1, 0), { steps: 5 });
  await page.keyboard.down("Shift");
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect.poll(async () => (await circles(page)).length).toBe(1);
  await expect(map.getByRole("button", { name: "Circle", exact: true })).toHaveAttribute("aria-pressed", "true");

  // Esc mid-drag: nothing is made, the tool stays.
  await page.mouse.move(...at(4, 0));
  await page.mouse.down();
  await page.mouse.move(...at(6, 0), { steps: 5 });
  await expect(map.getByTestId("circle-preview")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(map.getByTestId("circle-preview")).toHaveCount(0);
  await page.mouse.up();
  await expect(map.getByRole("button", { name: "Circle", exact: true })).toHaveAttribute("aria-pressed", "true");

  // A click, or a drag of a couple of pixels: nothing.
  const [x, y] = at(4, 4);
  await page.mouse.click(x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 2, y, { steps: 2 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect(await circles(page)).toHaveLength(1);
  await expect(map.getByRole("button", { name: "Circle", exact: true })).toHaveAttribute("aria-pressed", "true");
});

test("a Circle in a box selection moves and scales with the rest, staying a <circle> (spec 0017 ticket 02)", async ({ page }) => {
  await openMap(page, "Circle Room");
  const outline = Array.from({ length: 64 }, (_, i) => ({ x: 3 + Math.cos((i / 64) * 2 * Math.PI), y: 3 + Math.sin((i / 64) * 2 * Math.PI) }));
  await editStoredMap(page, {
    lines: [{ id: "c", closed: true, points: outline, segments: outline.map(() => "plain"), circle: { x: 3, y: 3, r: 1 } }],
    tokens: [{ id: "t", x: 1, y: 1, name: "Ghoul", color: "#aa0000" }],
  });
  const map = await reopenMap(page, "Circle Room");
  const at = await gridAt(map);
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(5.5, 5.5), { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByLabel("Selection summary")).toHaveText("2 selected (1 Circle, 1 Token)");
  const drawn = map.locator("circle.map-plain[data-circle='c']");
  const radiusPx = async () => { const b = (await drawn.boundingBox())!; return b.width / 2; }; // includes half the stroke
  const near = (got: number, want: number) => expect(Math.abs(got - want)).toBeLessThan(2);
  near(await radiusPx(), 32); // 1 square at battle scale

  // Drag the Token: the selection moves by whole squares (3, 2).
  await page.mouse.move(...at(1.5, 1.5));
  await page.mouse.down();
  await page.mouse.move(...at(4.5, 3.5), { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await storedMap(page)).tokens[0]).toMatchObject({ x: 4, y: 3 });
  let [c] = await circles(page);
  expect(c).toEqual({ x: 6, y: 5, r: 1 });
  await expect(drawn).toHaveCount(1);
  near(await radiusPx(), 32);

  // Scale the selection x2 about its box centre (4..7, 3..6 -> centre (5.5, 4.5)).
  const centre = at(5.5, 4.5);
  const h = (await map.getByRole("button", { name: "Scale selection from bottom-right corner" }).boundingBox())!;
  const hx = h.x + h.width / 2, hy = h.y + h.height / 2;
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(centre[0] + (hx - centre[0]) * 1.5, centre[1] + (hy - centre[1]) * 1.5, { steps: 4 });
  await page.mouse.move(centre[0] + (hx - centre[0]) * 2, centre[1] + (hy - centre[1]) * 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await circles(page))[0]!.r).toBeGreaterThan(1.5);
  [c] = await circles(page);
  expect(c!.r).toBeCloseTo(2, 1);
  expect(c!.x).toBeCloseTo(6.5, 1);
  expect(c!.y).toBeCloseTo(5.5, 1);
  const [line] = await storedLines(page);
  for (const p of line.points) expect(Math.hypot(p.x - c!.x, p.y - c!.y)).toBeCloseTo(c!.r, 6); // the outline agrees with the circle
  await expect(drawn).toHaveCount(1);
  near(await radiusPx(), 32 * c!.r);
  await expect(map.getByLabel("Selection summary")).toHaveText("2 selected (1 Circle, 1 Token)");
});

/** A stored Circle record at (x, y) with radius r, its outline matching. */
const circleRecord = (x: number, y: number, r: number) => {
  const points = Array.from({ length: 64 }, (_, i) => ({ x: x + r * Math.cos((i / 64) * 2 * Math.PI), y: y + r * Math.sin((i / 64) * 2 * Math.PI) }));
  return { id: "c", closed: true, points, segments: points.map(() => "plain"), circle: { x, y, r } };
};

test("the radius handle grows and shrinks a lone Circle about its centre with a live radius; Esc cancels; undo restores (spec 0017 ticket 03)", async ({ page }) => {
  await openMap(page, "Radius Camp");
  await editStoredMap(page, { lines: [circleRecord(2, 2, 2)] });
  const map = await reopenMap(page, "Radius Camp");
  const at = await gridAt(map);
  await map.getByRole("button", { name: "Circle 1", exact: true }).click({ position: { x: 1, y: 64 } }); // on the outline's left edge
  await expect(map.getByRole("button", { name: /^Scale Circle 1 from/ })).toHaveCount(0); // no scale box for a lone Circle
  const handle = map.getByRole("button", { name: "Resize Circle 1 by its radius" });
  const centreOf = async () => { const b = (await handle.boundingBox())!; return [b.x + b.width / 2, b.y + b.height / 2] as const; };
  const [hx, hy] = await centreOf();
  expect(Math.abs(hx - at(4, 2)[0])).toBeLessThan(2); expect(Math.abs(hy - at(4, 2)[1])).toBeLessThan(2); // on the edge, right of the centre

  // Grow to 3.5 squares (pointer off the axis: the radius is the distance from the centre).
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(...at(4.5, 2.5), { steps: 4 });
  await page.mouse.move(...at(2 + 2.1, 2 + 2.8), { steps: 4 });
  await expect(map.getByLabel("Circle radius")).toHaveText("18 ft"); // 3.5 squares = 17.5 ft, whole ft
  await page.mouse.up();
  await expect.poll(async () => (await circles(page))[0]!.r).toBeGreaterThan(3);
  let [c] = await circles(page);
  expect(c!.x).toBe(2); expect(c!.y).toBe(2); expect(c!.r).toBeCloseTo(3.5, 1);
  await expect(map.getByLabel("Circle radius")).toHaveCount(0);

  // Shrink to 1 square.
  const [gx, gy] = await centreOf();
  await page.mouse.move(gx, gy);
  await page.mouse.down();
  await page.mouse.move(...at(3, 2), { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await circles(page))[0]!.r).toBeLessThan(1.5);
  [c] = await circles(page);
  expect(c!.r).toBeCloseTo(1, 1);
  for (const p of (await storedLines(page))[0].points) expect(Math.hypot(p.x - 2, p.y - 2)).toBeCloseTo(c!.r, 6);

  // Esc mid-drag puts the radius back; nothing is saved.
  const [kx, ky] = await centreOf();
  await page.mouse.move(kx, ky);
  await page.mouse.down();
  await page.mouse.move(...at(7, 2), { steps: 6 });
  await expect(map.getByLabel("Circle radius")).toHaveText("25 ft");
  await page.keyboard.press("Escape");
  await expect(map.getByLabel("Circle radius")).toHaveCount(0);
  await page.mouse.up();
  await page.waitForTimeout(200);
  expect((await circles(page))[0]!.r).toBeCloseTo(1, 1);
  await expect(map.getByRole("button", { name: "Circle 1", exact: true })).toHaveAttribute("aria-pressed", "true"); // still selected

  // Undo restores the radius, step by step.
  await expect(map.getByRole("button", { name: "Undo" })).toHaveAttribute("title", /^Undo Resize Circle/);
  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await circles(page))[0]!.r).toBeCloseTo(3.5, 1);
  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await circles(page))[0]).toEqual({ x: 2, y: 2, r: 2 });
});

test("the centre handle moves a lone Circle unsnapped with its radius kept; Esc cancels; undo puts it back (spec 0017 ticket 03)", async ({ page }) => {
  await openMap(page, "Centre Camp");
  await editStoredMap(page, { lines: [circleRecord(2, 2, 2)] });
  const map = await reopenMap(page, "Centre Camp");
  const at = await gridAt(map);
  await map.getByRole("button", { name: "Circle 1", exact: true }).click({ position: { x: 1, y: 64 } });
  const centre = map.getByRole("button", { name: "Move Circle 1 by its centre" });
  const b = (await centre.boundingBox())!;
  const [cx, cy] = [b.x + b.width / 2, b.y + b.height / 2];
  expect(Math.abs(cx - at(2, 2)[0])).toBeLessThan(2); expect(Math.abs(cy - at(2, 2)[1])).toBeLessThan(2);

  await page.mouse.move(cx, cy);
  await page.mouse.down();
  await page.mouse.move(...at(3, 2.5), { steps: 4 });
  await page.mouse.move(...at(4.3, 3.6), { steps: 4 }); // off the grid: never snapped
  await page.mouse.up();
  await expect.poll(async () => (await circles(page))[0]!.x).toBeGreaterThan(4);
  let [c] = await circles(page);
  expect(c!.x).toBeCloseTo(4.3, 1); expect(c!.y).toBeCloseTo(3.6, 1); expect(c!.r).toBeCloseTo(2, 9);
  for (const p of (await storedLines(page))[0].points) expect(Math.hypot(p.x - c!.x, p.y - c!.y)).toBeCloseTo(2, 6);
  await expect(map.getByRole("button", { name: "Undo" })).toHaveAttribute("title", /^Undo Move Circle/);

  // Esc mid-drag: it snaps back; nothing is saved.
  const nb = (await centre.boundingBox())!;
  await page.mouse.move(nb.x + nb.width / 2, nb.y + nb.height / 2);
  await page.mouse.down();
  await page.mouse.move(...at(-3, -3), { steps: 6 });
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await page.waitForTimeout(200);
  [c] = await circles(page);
  expect(c!.x).toBeCloseTo(4.3, 1);
  const drawn = map.locator("circle.map-plain[data-circle='c']");
  const db = (await drawn.boundingBox())!;
  expect(Math.abs(db.x + db.width / 2 - at(c!.x, c!.y)[0])).toBeLessThan(2); // drawn back where it is stored

  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await circles(page))[0]).toEqual({ x: 2, y: 2, r: 2 });
});

// A lone plain Circle (like any lone plain Shape) has no outline drag: only an Area's fill drags it alone, or a 2+ selection.
test("dragging a lone selected Circle Area by its fill (not the centre handle) moves it by whole squares, radius kept, as one undo step (spec 0017)", async ({ page }) => {
  await openMap(page, "Outline Camp");
  await editStoredMap(page, { lines: [{ ...circleRecord(2, 2, 2), area: { kind: "Lake", color: "#0000ff" } }] });
  const map = await reopenMap(page, "Outline Camp");
  const at = await gridAt(map);
  await page.mouse.click(...at(2, 0.5)); // inside the fill, near the top of its outline
  await expect(map.getByRole("button", { name: "Move Circle 1 by its centre" })).toBeVisible();
  await page.mouse.move(...at(2, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(3, 1), { steps: 4 });
  await page.mouse.move(...at(4, 1.5), { steps: 4 });
  await page.mouse.up();
  await expect.poll(async () => (await circles(page))[0]!.x).toBeGreaterThan(3);
  const [c] = await circles(page);
  expect(c).toEqual({ x: 4, y: 3, r: 2 });
  await expect(map.getByRole("button", { name: "Undo" })).toHaveAttribute("title", /^Undo Move Area/);
  await map.getByRole("button", { name: "Undo" }).click();
  await expect.poll(async () => (await circles(page))[0]).toEqual({ x: 2, y: 2, r: 2 });
  await expect(map.getByRole("button", { name: "Undo" })).toBeDisabled(); // the move was the only step
});
