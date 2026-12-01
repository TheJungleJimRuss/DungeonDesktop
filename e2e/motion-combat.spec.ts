import { expect, test, type Page } from "@playwright/test";

/** Spec 0018 ticket 03: in a real browser, damage and healing tint the tracker row for ~600 ms (red / green) and the
 *  HP bar eases to its new width. Set SHOT_DIR to save mid-flash screenshots in Day and Night. */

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

const runningAnims = (page: Page) =>
  page.evaluate(() => document.getAnimations().map((a) => (a as CSSAnimation).animationName ?? (a as CSSTransition).transitionProperty));

async function hit(page: Page, row: ReturnType<Page["locator"]>, what: "Damage" | "Heal", n: string) {
  const name = (await row.getAttribute("aria-label"))!;
  await row.getByLabel(`Amount ${name}`).fill(n);
  await row.getByRole("button", { name: `${what} ${name}` }).click();
}

for (const scheme of ["light", "dark"] as const) {
  test(`damage and heal flash the tracker row (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const { row } = await goblinInCombat(page, `Flash ${scheme}`);
    const theme = scheme === "light" ? "day" : "night";

    await hit(page, row, "Damage", "3");
    await expect(row).toHaveAttribute("data-hp-flash", "damage");
    await expect.poll(() => runningAnims(page)).toEqual(expect.arrayContaining(["hp-flash-damage", "width"]));
    await page.waitForTimeout(60);
    if (process.env.SHOT_DIR) await row.screenshot({ path: `${process.env.SHOT_DIR}/flash-damage-${theme}.png` });
    await expect(row).not.toHaveAttribute("data-hp-flash", { timeout: 2000 });

    await hit(page, row, "Heal", "2");
    await expect(row).toHaveAttribute("data-hp-flash", "heal");
    await page.waitForTimeout(60);
    if (process.env.SHOT_DIR) await row.screenshot({ path: `${process.env.SHOT_DIR}/flash-heal-${theme}.png` });
  });
}

test("with reduced motion, HP changes still mark the row but nothing animates", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  const { row } = await goblinInCombat(page, "Still flash");
  await hit(page, row, "Damage", "3");
  await expect(row).toHaveAttribute("data-hp-flash", "damage");
  expect(await runningAnims(page)).toEqual([]);
});
