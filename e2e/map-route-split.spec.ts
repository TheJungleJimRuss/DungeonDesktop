import { expect, test } from "@playwright/test";
import { gridAt, openMap, storedLines } from "./map-helpers";

test("a Route's point still drags; a click picks it, and Split route here makes two Routes", async ({ page }) => {
  const map = await openMap(page, "Split");
  let at = await gridAt(map);
  await map.getByRole("button", { name: "Draw" }).click();
  for (const [c, r] of [[-4, 0], [0, 0], [0, 4]] as const) await page.mouse.click(...at(c, r));
  await page.keyboard.press("Enter");
  await map.getByRole("button", { name: "Make route" }).click();
  await expect(map.getByRole("group", { name: "Edit Route 1" })).toBeVisible();

  // a drag moves the point (as before)
  at = await gridAt(map); // the editor under the canvas changes its size
  const end = await map.getByRole("button", { name: "Point 3 of Route 1" }).boundingBox();
  await page.mouse.move(end!.x + end!.width / 2, end!.y + end!.height / 2);
  await page.mouse.down(); await page.mouse.move(...at(2, 4, 0.2), { steps: 6 }); await page.mouse.up();
  await expect.poll(async () => (await storedLines(page))[0].points[2]).toEqual({ x: 2, y: 4 });

  // a click picks it
  await map.getByRole("button", { name: "Point 2 of Route 1" }).click();
  const point = map.getByRole("button", { name: "Point 2 of Route 1" });
  await expect(point).toHaveAttribute("aria-pressed", "true");
  await page.screenshot({ path: process.env.SHOT ?? "test-results/route-split-picked.png" });
  await map.getByRole("button", { name: "Split route here" }).click();
  await expect.poll(async () => (await storedLines(page)).map((l) => l.points)).toEqual([[{ x: -4, y: 0 }, { x: 0, y: 0 }], [{ x: 0, y: 0 }, { x: 2, y: 4 }]]);
  await expect(map.getByRole("button", { name: "Route 2" })).toBeVisible();
  expect((await storedLines(page)).every((l) => l.route)).toBe(true);
});
