import { expect, test, type Locator, type Page } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap, storedMap } from "./map-helpers";

const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];

// A room (Shape 1..5), a Marker and a Token inside it, selected together with a Shift-drag box. The union box is 1..5, centre (3, 3).
async function selectedRoom(page: Page) {
  await openMap(page, "Scale Selection Camp");
  await editStoredMap(page, {
    lines: [{ id: "room", closed: true, points: sq(1, 1, 4), segments: ["plain", "plain", "plain", "plain"] }],
    markers: [{ id: "k", x: 4, y: 2, name: "Altar", color: "#000000", icon: "pin", note: "" }],
    tokens: [{ id: "t", x: 1, y: 2, name: "Ghoul", color: "#aa0000" }],
  });
  const map = await reopenMap(page, "Scale Selection Camp");
  const at = await gridAt(map);
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(5.5, 5.5), { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
  return { map, at };
}
const sizeOf = async (el: Locator) => { const b = (await el.boundingBox())!; return [Math.round(b.width), Math.round(b.height)]; };
/** Drags the selection's bottom-right handle so its distance from the box centre becomes `k` times as long. */
async function scaleBy(page: Page, map: Locator, centre: readonly [number, number], k: number, release = true) {
  const box = (await map.getByRole("button", { name: "Scale selection from bottom-right corner" }).boundingBox())!;
  const [cx, cy] = centre, hx = box.x + box.width / 2, hy = box.y + box.height / 2;
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(cx + (hx - cx) * (1 + k) / 2, cy + (hy - cy) * (1 + k) / 2, { steps: 4 });
  await page.mouse.move(cx + (hx - cx) * k, cy + (hy - cy) * k, { steps: 4 });
  if (release) await page.mouse.up();
}
const room = async (page: Page) => { const m = await storedMap(page); return { shape: m.lines[0].points[0], marker: m.markers[0], token: m.tokens[0] }; };
async function expectRoom(page: Page, shape: number, marker: [number, number], token: [number, number]) {
  await expect.poll(async () => (await room(page)).token).toMatchObject({ x: token[0], y: token[1] }); // a whole square
  const r = await room(page);
  for (const [got, want] of [[r.shape.x, shape], [r.shape.y, shape], [r.marker.x, marker[0]], [r.marker.y, marker[1]]]) expect(got).toBeCloseTo(want, 1);
}

test("one scale box grows and shrinks a selected Shape, Marker and Token about its centre; Marker and Token keep their size; one undo each (spec 0016)", async ({ page }) => {
  const { map, at } = await selectedRoom(page);
  const tokenEl = map.getByRole("button", { name: "Token Ghoul" }), markerEl = map.getByRole("button", { name: "Marker Altar", exact: true });
  const tokenSize = await sizeOf(tokenEl), markerSize = await sizeOf(markerEl);
  await expect(map.getByRole("button", { name: /^Scale selection from / })).toHaveCount(4);

  await scaleBy(page, map, at(3, 3), 1.5);
  await expectRoom(page, 0, [4.5, 1.5], [0, 2]); // Token centre (1.5, 2.5) -> (0.75, 2.25): square (0, 2)
  expect(await sizeOf(tokenEl)).toEqual(tokenSize);
  expect(await sizeOf(markerEl)).toEqual(markerSize);
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");

  await page.keyboard.press("ControlOrMeta+z"); // the whole scale is one step
  await expectRoom(page, 1, [4, 2], [1, 2]);

  await scaleBy(page, map, at(3, 3), 0.5);
  await expectRoom(page, 2, [3.5, 2.5], [2, 2]); // Token centre (1.5, 2.5) -> (2.25, 2.75): square (2, 2)
  expect(await sizeOf(tokenEl)).toEqual(tokenSize);
  expect(await sizeOf(markerEl)).toEqual(markerSize);
  await page.keyboard.press("ControlOrMeta+z");
  await expectRoom(page, 1, [4, 2], [1, 2]);
});

test("Esc mid selection scale puts everything back and saves nothing", async ({ page }) => {
  const { map, at } = await selectedRoom(page);
  await scaleBy(page, map, at(3, 3), 2, false);
  await expect.poll(async () => Number(await map.getByRole("button", { name: "Token Ghoul" }).getAttribute("data-col"))).toBeLessThan(1); // live
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expect(map.getByRole("button", { name: "Token Ghoul" })).toHaveAttribute("data-col", "1");
  await expectRoom(page, 1, [4, 2], [1, 2]);
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
});
