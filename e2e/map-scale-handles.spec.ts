import { expect, test } from "@playwright/test";
import { editStoredMap, gridAt, openMap, reopenMap, storedLines } from "./map-helpers";

const sq = (x: number, y: number, s: number) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];

test("dragging a scale box corner grows a selected Area about its centre (spec 0014)", async ({ page }) => {
  await openMap(page, "Scale Camp");
  await editStoredMap(page, { lines: [{ id: "a", closed: true, points: sq(0, 0, 4), segments: ["plain", "plain", "plain", "plain"], area: { kind: "Area", color: "#3366ff", name: "Pond" } }] });
  const map = await reopenMap(page, "Scale Camp");
  const at = await gridAt(map);
  await page.mouse.click(...at(2, 2));
  const handle = map.getByRole("button", { name: /^Scale (Pond|Shape 1) from bottom-right corner$/ });
  const box = (await handle.boundingBox())!;
  const [cx, cy] = at(2, 2), hx = box.x + box.width / 2, hy = box.y + box.height / 2;
  await page.mouse.move(hx, hy);
  await page.mouse.down();
  await page.mouse.move(cx + (hx - cx) * 1.5, cy + (hy - cy) * 1.5, { steps: 5 });
  await page.mouse.move(cx + (hx - cx) * 2, cy + (hy - cy) * 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await storedLines(page))[0].points[2].x).toBeGreaterThan(5);
  const [p0, , p2] = (await storedLines(page))[0].points;
  for (const [got, want] of [[p0.x, -2], [p0.y, -2], [p2.x, 6], [p2.y, 6]]) expect(got).toBeCloseTo(want, 1);
});
