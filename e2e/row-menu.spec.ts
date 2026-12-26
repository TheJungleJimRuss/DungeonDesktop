import { expect, test, type Page } from "@playwright/test";

/** A tracker row's ⋯ stays at the right end of the row's first line however narrow the panel is, and its open menu is
 *  never cut off by its panel (panels scroll, so they clip) or covered by a neighbouring one. */

async function goblinInCombat(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill(name);
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("listitem", { name }).getByRole("button", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
  await page.keyboard.press("Alt+1");
  const p = page.getByRole("region", { name: "Initiative" });
  await p.getByRole("button", { name: /start encounter/i }).click();
  await page.getByRole("searchbox", { name: /search monsters/i }).fill("goblin");
  await page.getByRole("button", { name: /^Add Goblin/ }).first().click();
  const row = p.locator("li.init-row").first();
  await expect(row).toBeVisible();
  return { p, row };
}

for (const width of [1400, 1200, 1050, 820, 375]) {
  test(`the ⋯ keeps its place and its menu is fully clickable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const { row } = await goblinInCombat(page, `Menu ${width}`);
    const dots = row.locator(".row-menu-trigger");
    await dots.scrollIntoViewIfNeeded();
    const at = await row.evaluate((el) => {
      const r = el.getBoundingClientRect(), d = el.querySelector(".row-menu-trigger")!.getBoundingClientRect();
      const n = el.querySelector(".name")!.getBoundingClientRect();
      return { fromRight: r.right - d.right, sameLine: d.top < n.bottom && d.bottom > n.top };
    });
    expect(at.fromRight).toBeLessThan(16);
    expect(at.sameLine).toBe(true);

    await dots.click();
    const menu = page.getByRole("menu");
    await expect(menu).toBeVisible();
    await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    // Every corner of every item is really on top, not clipped or under another panel.
    const covered = await menu.evaluate((el) => [...el.querySelectorAll('[role="menuitem"]')].filter((b) => {
      const r = b.getBoundingClientRect();
      return [[r.left + 3, r.top + 3], [r.right - 3, r.top + 3], [r.left + 3, r.bottom - 3], [r.right - 3, r.bottom - 3]]
        .some(([x, y]) => document.elementFromPoint(x, y) !== b);
    }).map((b) => b.textContent));
    expect(covered).toEqual([]);
    const gap = await page.evaluate(() => {
      const m = document.querySelector('[role="menu"]')!.getBoundingClientRect(), d = document.querySelector('[aria-expanded="true"].row-menu-trigger')!.getBoundingClientRect();
      return Math.min(Math.abs(m.top - d.bottom), Math.abs(d.top - m.bottom));
    });
    expect(gap).toBeLessThan(10);
    if (process.env.SHOT_DIR) await page.screenshot({ path: `${process.env.SHOT_DIR}/row-menu-${width}.png` });
  });
}
