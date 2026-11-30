import { expect, test, type Locator, type Page } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap, storedMap } from "./map-helpers";

const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const plain4 = ["plain", "plain", "plain", "plain"];

// A room on a big background Area: a Shape, a Marker and a Token, selected together with a Shift-drag box.
async function selectedRoom(page: Page) {
  await openMap(page, "Selection Camp");
  await editStoredMap(page, {
    lines: [
      { id: "bg", closed: true, points: sq(-10, -7, 20), segments: plain4, area: { kind: "Area", color: "#33aa55", name: "Plains" } },
      { id: "room", closed: true, points: sq(1, 1, 4), segments: plain4 },
    ],
    markers: [{ id: "k", x: 3, y: 3, name: "Altar", color: "#000000", icon: "pin", note: "" }],
    tokens: [{ id: "t", x: 2, y: 2, name: "Ghoul", color: "#aa0000" }],
  });
  const map = await reopenMap(page, "Selection Camp");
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
const drag = async (page: Page, from: readonly [number, number], to: readonly [number, number]) => {
  await page.mouse.move(...from);
  await page.mouse.down();
  await page.mouse.move(...to, { steps: 6 });
};
const room = async (page: Page) => {
  const m = await storedMap(page);
  return { shape: m.lines.find((l) => l.points.length === 4 && !l.area)!.points[0], marker: m.markers[0], token: m.tokens[0], bg: m.lines.find((l) => l.area)!.points[0] };
};
const expectRoomAt = async (page: Page, dx: number, dy: number) => expect.poll(() => room(page)).toEqual({
  shape: { x: 1 + dx, y: 1 + dy }, marker: expect.objectContaining({ x: 3 + dx, y: 3 + dy }), token: expect.objectContaining({ x: 2 + dx, y: 2 + dy }), bg: { x: -10, y: -7 },
});
const tokenSquare = async (map: Locator) => { const t = map.getByRole("button", { name: "Token Ghoul" }); return [Number(await t.getAttribute("data-col")), Number(await t.getAttribute("data-row"))]; };

test("dragging the Marker of a selected room moves the Shape, Marker and Token together, one undo step (spec 0016)", async ({ page }) => {
  const { map, at } = await selectedRoom(page);
  await drag(page, at(3, 3), at(6.2, 4.9));
  expect(await tokenSquare(map)).toEqual([5, 4]); // live, before release
  await page.mouse.up();
  await expectRoomAt(page, 3, 2); // a Token in the selection: whole squares, so the layout stays exact
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");

  await page.keyboard.press("ControlOrMeta+z");
  await expectRoomAt(page, 0, 0);
});

test("dragging by the Shape's outline or the Token moves the selection; Esc mid-drag cancels", async ({ page }) => {
  const { map, at } = await selectedRoom(page);
  await drag(page, at(3, 1), at(3, -1)); // the Shape's top edge
  await page.mouse.up();
  await expectRoomAt(page, 0, -2);

  await drag(page, at(2.5, 0.5), at(0.5, 0.5)); // the Token (now at 2,0)
  await page.keyboard.press("Escape");
  await page.mouse.up();
  await expectRoomAt(page, 0, -2);
  expect(await tokenSquare(map)).toEqual([2, 0]);
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");

  await drag(page, at(2.5, 0.5), at(0.5, 0.5));
  await page.mouse.up();
  await expectRoomAt(page, -2, -2);
});

test("a click on one item of the selection (no drag) selects it alone", async ({ page }) => {
  const { map, at } = await selectedRoom(page);
  await page.mouse.click(...at(3, 3));
  await expect(map.getByLabel("Selection summary")).toHaveCount(0);
  await expect(map.getByRole("button", { name: "Marker Altar", exact: true })).toHaveAttribute("aria-pressed", "true");
  await expectRoomAt(page, 0, 0);
});
