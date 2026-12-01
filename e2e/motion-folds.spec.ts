import { expect, test, type Locator, type Page } from "@playwright/test";

/** Spec 0018 ticket 05: in a real browser, a sheet section or a tracker row's details grows open (a height transition)
 *  and slides shut through a View Transition of kind "fold" whose body is already hidden when it starts. With reduced
 *  motion neither happens. Set SHOT_DIR to save mid-open and mid-close screenshots in Day and Night. */

interface VtRecord { kind: string | null; animating: string[]; bodyHidden: boolean | null; finished: boolean }
declare global { interface Window { __vt: VtRecord[] } }

/** Records every View Transition the app starts: its kind mark, which snapshot pseudo-elements animate once it is
 *  ready, and whether the folding element's body is hidden by then. */
async function recordTransitions(page: Page) {
  await page.addInitScript(() => {
    window.__vt = [];
    const proto = Document.prototype as Document & { startViewTransition?: (cb: () => void) => ViewTransition };
    const original = proto.startViewTransition;
    if (!original) return;
    proto.startViewTransition = function (this: Document, cb: () => void) {
      const rec: VtRecord = { kind: document.documentElement.dataset.vt ?? null, animating: [], bodyHidden: null, finished: false };
      const t = original.call(this, cb);
      window.__vt.push(rec);
      void t.ready.then(() => {
        rec.animating = document.getAnimations().flatMap((a) => {
          const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement;
          return pseudo?.startsWith("::view-transition") ? [pseudo] : [];
        });
        const body = document.querySelector<HTMLElement>('[data-fold="close"] > .fold-body');
        rec.bodyHidden = body ? body.hidden : null;
      }, () => {});
      void t.finished.then(() => { rec.finished = true; });
      return t;
    };
  });
}

/** For screenshots only: runs every animation at a tenth of its speed, so a mid-motion frame can be caught. */
async function slowMotion(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Animation.enable");
  await cdp.send("Animation.setPlaybackRate", { playbackRate: 0.1 });
}

const transitions = (page: Page) => page.evaluate(() => window.__vt);
/** The CSS transitions running on the element itself (by property). */
const ownTransitions = (el: Locator) =>
  el.evaluate((e) => e.getAnimations().map((a) => (a as CSSTransition).transitionProperty).filter(Boolean));

async function openCampaign(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill(name);
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("listitem", { name }).getByRole("button", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

async function sheetOf(page: Page, name: string) {
  await page.getByRole("navigation", { name: "Modes" }).getByRole("button", { name: "Party" }).click();
  const panel = page.getByRole("region", { name: /character sheets/i });
  await panel.getByRole("button", { name: /add character/i }).click();
  await panel.getByRole("textbox", { name: "Name", exact: true }).fill(name);
  await panel.getByRole("button", { name: /save member/i }).click();
  const sheet = panel.getByRole("article", { name: `${name} character sheet` });
  await expect(sheet).toBeVisible();
  return { panel, sheet };
}

for (const scheme of ["light", "dark"] as const) {
  test(`a sheet section slides open and shut (${scheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme: scheme });
    const theme = scheme === "light" ? "day" : "night";
    await recordTransitions(page);
    await openCampaign(page, `Folds ${scheme}`);
    const { panel, sheet } = await sheetOf(page, "Bram");
    if (process.env.SHOT_DIR) await slowMotion(page);
    const skills = sheet.getByRole("button", { name: "Skills" });
    const body = sheet.locator(".sheet-card").filter({ has: page.getByRole("button", { name: "Skills", exact: true }) }).locator(".fold-body");
    await page.waitForTimeout(400); // past the sheet's own entrance
    const before = (await transitions(page)).length;

    await skills.click();
    await expect(skills).toHaveAttribute("aria-expanded", "false");
    if (process.env.SHOT_DIR) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT_DIR}/fold-close-${theme}.png` }); }
    await expect(body).toBeHidden();
    await expect.poll(async () => (await transitions(page)).length).toBe(before + 1);
    await expect.poll(async () => (await transitions(page))[before]?.finished).toBe(true);
    const vt = (await transitions(page))[before];
    expect(vt.kind).toBe("fold");
    expect(vt.bodyHidden).toBe(true);
    expect(vt.animating).toEqual(expect.arrayContaining(["::view-transition-group(vt-fold)", "::view-transition-old(vt-fold)"]));
    expect(vt.animating.filter((p) => p.includes("(root)"))).toEqual([]);

    await skills.click();
    await expect(skills).toHaveAttribute("aria-expanded", "true");
    expect(await ownTransitions(body)).toContain("height");
    if (process.env.SHOT_DIR) { await page.waitForTimeout(500); await page.screenshot({ path: `${process.env.SHOT_DIR}/fold-open-${theme}.png` }); }
    await expect(sheet.getByText("Athletics")).toBeVisible();
    // Opening runs no View Transition, and the mark is gone once the motion is over.
    expect(await transitions(page)).toHaveLength(before + 1);
    await expect(sheet.locator("[data-fold]")).toHaveCount(0, { timeout: 2000 });
  });
}

test("a tracker row's details slide open and shut", async ({ page }) => {
  await recordTransitions(page);
  await openCampaign(page, "Row folds");
  await page.keyboard.press("Alt+1");
  const p = page.getByRole("region", { name: "Initiative" });
  await p.getByRole("button", { name: /start encounter/i }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByRole("searchbox", { name: /search monsters/i }).fill("goblin");
    await page.getByRole("button", { name: /^Add Goblin/ }).first().click();
  }
  await expect(p.locator("li.init-row")).toHaveCount(2);
  await p.getByRole("button", { name: "Next turn" }).click();
  const row = p.locator("li.init-row:not(.active)");
  const details = row.locator(".init-details");
  await expect(details).toBeHidden();
  await page.waitForTimeout(400);

  await row.getByRole("button", { name: /^Expand / }).click();
  expect(await ownTransitions(details)).toContain("height");
  await expect(details).toBeVisible();

  const before = (await transitions(page)).length;
  await row.getByRole("button", { name: /^Collapse / }).click();
  await expect(details).toBeHidden();
  await expect.poll(async () => (await transitions(page))[before]?.finished).toBe(true);
  const vt = (await transitions(page))[before];
  expect(vt.kind).toBe("fold");
  expect(vt.bodyHidden).toBe(true);
  expect(vt.animating).toContain("::view-transition-group(vt-fold)");
});

test("with reduced motion folds neither grow nor slide", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordTransitions(page);
  await openCampaign(page, "Still folds");
  const { sheet } = await sheetOf(page, "Bram");
  const skills = sheet.getByRole("button", { name: "Skills" });
  const body = sheet.locator(".sheet-card").filter({ has: page.getByRole("button", { name: "Skills", exact: true }) }).locator(".fold-body");
  const before = (await transitions(page)).length;
  await skills.click();
  await expect(body).toBeHidden();
  await skills.click();
  await expect(body).toBeVisible();
  expect(await ownTransitions(body)).toEqual([]);
  await page.waitForTimeout(300);
  expect(await transitions(page)).toHaveLength(before);
  await expect(sheet.locator("[data-fold]")).toHaveCount(0);
});
