import { expect, test } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap, storedMap } from "./map-helpers";

const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const plain4 = ["plain", "plain", "plain", "plain"];

test("Cmd/Ctrl+V pastes the copied room centred on the pointer, as the new selection, one undo step (spec 0016)", async ({ page }) => {
  await openMap(page, "Clip Camp");
  await editStoredMap(page, {
    lines: [{ id: "room", closed: true, points: sq(1, 1, 4), segments: plain4 }],
    markers: [{ id: "k", x: 3, y: 3, name: "Altar", color: "#000000", icon: "pin", note: "" }],
    tokens: [{ id: "t", x: 2, y: 2, name: "Ghoul", color: "#aa0000" }],
  });
  const map = await reopenMap(page, "Clip Camp");
  const at = await gridAt(map);
  await page.keyboard.down("Shift");
  await page.mouse.move(...at(0.5, 0.5));
  await page.mouse.down();
  await page.mouse.move(...at(5.5, 5.5), { steps: 4 });
  await page.mouse.up();
  await page.keyboard.up("Shift");
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
  await page.keyboard.press("ControlOrMeta+c");
  await expect(map.getByRole("status", { name: "Map clipboard" })).toHaveText("Copied 3 items");

  // The copied box (1,1)-(5,5) has its centre at (3, 3); the pointer at (-6.3, -4.4) moves it by whole squares (-9, -7), for the Token.
  await page.mouse.move(...at(-6.3, -4.4));
  await page.keyboard.press("ControlOrMeta+v");
  await expect.poll(async () => (await storedMap(page)).tokens.length).toBe(2);
  const m = await storedMap(page);
  const pasted = m.tokens.find((t: { id: string }) => t.id !== "t");
  expect(pasted).toMatchObject({ x: -7, y: -5, name: "Ghoul" });
  expect(m.lines.find((l: { id: string }) => l.id !== "room").points[0]).toEqual({ x: -8, y: -6 });
  expect(m.markers.find((k: { id: string }) => k.id !== "k")).toMatchObject({ x: -6, y: -4 });
  await expect(map.getByLabel("Selection summary")).toHaveText("3 selected (1 Shape, 1 Marker, 1 Token)");
  await expect(map.getByRole("button", { name: "Token Ghoul" }).last()).toHaveAttribute("data-col", "-7");

  await page.keyboard.press("ControlOrMeta+z");
  await expect.poll(async () => (await storedMap(page)).tokens.length).toBe(1);
  expect((await storedMap(page)).lines).toHaveLength(1);
});
