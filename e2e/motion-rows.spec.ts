import { expect, test, type Locator, type Page } from "@playwright/test";

/** Spec 0018 ticket 04: in a real browser, a combatant or Party member added to its list eases in (opacity plus a 4px
 *  rise), inline confirms fade in, and a pressed button sinks 1px. With reduced motion none of it happens.
 *  Set SHOT_DIR to save mid-entrance screenshots in Day and Night. */

async function openCampaign(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill(name);
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("listitem", { name }).getByRole("button", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function startCombat(page: Page) {
  await page.keyboard.press("Alt+1");
  const p = page.getByRole("region", { name: "Initiative" });
  await p.getByRole("button", { name: /start encounter/i }).click();
  return p;
}

async function addGoblin(page: Page, p: Locator) {
  await page.getByRole("searchbox", { name: /search monsters/i }).fill("goblin");
  await page.getByRole("button", { name: /^Add Goblin/ }).first().click();
  const row = p.locator("li.init-row").last();
  await expect(row).toBeVisible();
  return row;
}

/** The CSS animations running on the element itself (not its children). */
const ownAnims = (el: Locator) => el.evaluate((e) => e.getAnimations().map((a) => (a as CSSAnimation).animationName));

/** The element's transform while the mouse is held down on it. */
async function pressedTransform(page: Page, el: Locator) {
  const box = (await el.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(150); // past the 80 ms press transition
  const t = await el.evaluate((e) => getComputedStyle(e).transform);
  await page.mouse.up();
  return t;
}

for (const scheme of ["light", "dark"] as const) {
  test(`an added combatant and Party member ease in, a confirm fades in, a pressed button sinks (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const theme = scheme === "light" ? "day" : "night";
    await openCampaign(page, `Rows ${scheme}`);
    const p = await startCombat(page);

    const first = await addGoblin(page, p);
    await expect(first).toHaveClass(/\brow-enter\b/);
    const second = await addGoblin(page, p);
    expect(await ownAnims(second)).toContain("overlay-in");
    await page.waitForTimeout(50);
    if (process.env.SHOT_DIR) await p.screenshot({ path: `${process.env.SHOT_DIR}/row-enter-tracker-${theme}.png` });
    await expect(second).not.toHaveClass(/\brow-enter\b/, { timeout: 2000 });

    // The End encounter confirm fades in where its button was.
    await p.getByRole("button", { name: "End encounter" }).click();
    const confirm = p.getByRole("group", { name: "Confirm end encounter" });
    expect(await ownAnims(confirm)).toContain("state-appear");
    await p.getByRole("button", { name: "Keep fighting" }).click();

    // A boxed button and a text action both sink 1px while pressed.
    expect(await pressedTransform(page, p.getByRole("button", { name: "Next turn" }))).toBe("matrix(1, 0, 0, 1, 0, 1)");
    expect(await pressedTransform(page, p.getByRole("button", { name: "End encounter" }))).toBe("matrix(1, 0, 0, 1, 0, 1)");
    await p.getByRole("button", { name: "Keep fighting" }).click();

    // A new Party member's roster card eases in; the roster shows it after the form closes.
    await page.keyboard.press("Alt+5");
    const sheets = page.getByRole("region", { name: /character sheets/i });
    await sheets.getByRole("button", { name: "Add character" }).click();
    await sheets.getByRole("textbox", { name: /^name/i }).first().fill("Bram");
    await sheets.getByRole("button", { name: "Save member" }).click();
    const card = sheets.getByRole("listitem", { name: "Bram" });
    await expect(card).toBeVisible();
    await expect(card).toHaveClass(/\brow-enter\b/);
    if (process.env.SHOT_DIR) await sheets.screenshot({ path: `${process.env.SHOT_DIR}/row-enter-roster-${theme}.png` });
  });
}

test("with reduced motion, added rows, confirms and pressed buttons don't move", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openCampaign(page, "Still rows");
  const p = await startCombat(page);
  await addGoblin(page, p);
  const second = await addGoblin(page, p);
  await expect(second).toHaveClass(/\brow-enter\b/);
  expect(await ownAnims(second)).toEqual([]);
  await p.getByRole("button", { name: "End encounter" }).click();
  expect(await ownAnims(p.getByRole("group", { name: "Confirm end encounter" }))).toEqual([]);
  await p.getByRole("button", { name: "Keep fighting" }).click();
  expect(await pressedTransform(page, p.getByRole("button", { name: "Next turn" }))).toBe("none");
});
