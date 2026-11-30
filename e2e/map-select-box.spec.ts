import { expect, test } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap } from "./map-helpers";

const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const plain4 = ["plain", "plain", "plain", "plain"];

// A big background Area with a small room on it: a Shape, a Marker and a Token.
async function room(page: import("@playwright/test").Page) {
  await openMap(page, "Box Camp");
  await editStoredMap(page, {
    lines: [
      { id: "bg", closed: true, points: sq(-10, -7, 20), segments: plain4, area: { kind: "Area", color: "#33aa55", name: "Plains" } },
      { id: "room", closed: true, points: sq(1, 1, 4), segments: plain4 },
    ],
    markers: [{ id: "k", x: 3, y: 3, name: "Altar", color: "#000000", icon: "pin", note: "" }],
    tokens: [{ id: "t", x: 2, y: 2, name: "Ghoul", color: "#aa0000" }],
  });
  return reopenMap(page, "Box Camp");
}

test("Shift-drag on a background Area draws a box that selects the room inside it, not the Area (spec 0016)", async ({ page }) => {
  const map = await room(page);
  const at = await gridAt(map);
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(3, 3), { steps: 4 });
  await expect(map.getByTestId("select-box")).toBeVisible();
  await page.mouse.move(...at(5.5, 5.5), { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByTestId("select-box")).toHaveCount(0);
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
  await expect(map.getByRole("button", { name: "Area Plains" })).not.toHaveAttribute("aria-pressed", "true");

  // A tiny Shift-drag on empty Map is a Shift-click: the selection stays.
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(-12, 0));
  await page.mouse.down();
  await page.mouse.move(...at(-11.95, 0));
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
});

test("Esc cancels a selection box; a plain drag still pans", async ({ page }) => {
  const map = await room(page);
  const at = await gridAt(map);
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(5.5, 5.5), { steps: 4 });
  await expect(map.getByTestId("select-box")).toBeVisible();
  await page.keyboard.press("Escape"); // Shift still held
  await expect(map.getByTestId("select-box")).toHaveCount(0);
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByLabel("Selection summary")).toHaveCount(0);
  await expect(map.getByRole("button", { name: "Marker Altar" })).toHaveAttribute("aria-pressed", "false");

  const before = (await map.getByRole("button", { name: "Marker Altar" }).boundingBox())!;
  await page.mouse.move(...at(-3, -3));
  await page.mouse.down();
  await page.mouse.move(...at(-1, -2), { steps: 5 });
  await page.mouse.up();
  const after = (await map.getByRole("button", { name: "Marker Altar" }).boundingBox())!;
  expect(after.x - before.x).toBeCloseTo(64, -1);
  expect(after.y - before.y).toBeCloseTo(32, -1);
  await expect(map.getByTestId("select-box")).toHaveCount(0);
  await expect(map.getByLabel("Selection summary")).toHaveCount(0);
});
