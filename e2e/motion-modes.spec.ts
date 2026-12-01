import { expect, test, type Page } from "@playwright/test";
import { gridAt, openMap, storedLines } from "./map-helpers";

/** Spec 0018 ticket 02 (revised 2026-12-01): a Mode change (or going to and from the Dashboard) slides the old
 *  content out to one side and the new content in from the other while the top bar stays still. Forward in the Mode
 *  order slides left, back slides right. Plain animations, never a View Transition, so the page takes clicks
 *  throughout. Re-picking the current Mode, cancelling the unsaved-changes prompt or reduced motion slide nothing. */

declare global { interface Window { __fades: number; __vts: number; __from: string[] } }

/** Counts slides started on the live content area (with where each starts), and any View Transition the app starts. */
async function recordFades(page: Page) {
  await page.addInitScript(() => {
    window.__fades = 0;
    window.__vts = 0;
    window.__from = [];
    const animate = Element.prototype.animate;
    Element.prototype.animate = function (this: Element, ...args: Parameters<Element["animate"]>) {
      if (this.id === "main-content") {
        window.__fades++;
        const first = (args[0] as Keyframe[] | null)?.[0];
        window.__from.push(String(first?.transform ?? ""));
      }
      return animate.apply(this, args);
    };
    const proto = Document.prototype as Document & { startViewTransition?: (cb: () => void) => unknown };
    const start = proto.startViewTransition;
    if (start) proto.startViewTransition = function (this: Document, cb: () => void) { window.__vts++; return start.call(this, cb); };
  });
}

async function openCampaign(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill(name);
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("listitem", { name }).getByRole("button", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

const fades = (page: Page) => page.evaluate(() => window.__fades);
const vts = (page: Page) => page.evaluate(() => window.__vts);
const modes = (page: Page) => page.getByRole("navigation", { name: "Modes" });

test("a Mode change slides the content sideways while the top bar stays still, with no View Transition", async ({ page }) => {
  await recordFades(page);
  await openCampaign(page, "Fade Camp");

  await page.keyboard.press("Alt+1");
  await expect(page.getByRole("heading", { name: "Combat", level: 1 })).toBeVisible();
  expect(await fades(page)).toBe(1);
  // The old content's copy slides away, then is removed.
  await expect(page.locator(".mode-leaving")).toHaveCount(0);
  expect(await page.locator(".topbar").evaluate((el) => el.getAnimations({ subtree: false }).length)).toBe(0);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await page.getByRole("button", { name: "Continue in Combat" }).click();
  await expect(page.getByRole("heading", { name: "Combat", level: 1 })).toBeVisible();
  await expect.poll(() => fades(page)).toBe(3);
  // Forward (Dashboard -> Combat) comes in from the right; back to the Dashboard from the left.
  expect(await page.evaluate(() => window.__from)).toEqual(["translateX(40px)", "translateX(-40px)", "translateX(40px)"]);
  expect(await vts(page)).toBe(0);
});

test("the Map takes clicks while a Mode change is still sliding in", async ({ page }) => {
  await recordFades(page);
  const name = "Map Fade Camp";
  await openMap(page, name);
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  await page.keyboard.press("Alt+2");
  const map = page.getByRole("region", { name: "Map" });
  await expect(map.getByRole("group", { name: "Map canvas" })).toBeVisible();
  // No waiting for the slide: the first clicks land straight away.
  await page.keyboard.press("l");
  const at = await gridAt(map);
  await page.mouse.click(...at(-2, 0));
  await page.mouse.click(...at(2, 0));
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await storedLines(page)).length).toBe(1);
});

test("re-picking the current Mode slides nothing", async ({ page }) => {
  await recordFades(page);
  await openCampaign(page, "Same Camp");
  await modes(page).getByRole("button", { name: "Prep" }).click();
  await expect(page.getByRole("heading", { name: "Prep", level: 1 })).toBeVisible();
  await expect.poll(() => fades(page)).toBe(1);
  await modes(page).getByRole("button", { name: "Prep" }).click();
  await page.waitForTimeout(300);
  expect(await fades(page)).toBe(1);
});

test("cancelling the unsaved-changes prompt leaves the screen untouched with no slide", async ({ page }) => {
  await recordFades(page);
  await openCampaign(page, "Guard Camp");
  await modes(page).getByRole("button", { name: "Party" }).click();
  const sheets = page.getByRole("region", { name: /character sheets/i });
  await sheets.getByRole("button", { name: /add character/i }).click();
  await sheets.getByRole("textbox", { name: "Name", exact: true }).fill("Dana");
  await expect.poll(() => fades(page)).toBe(1);

  page.once("dialog", (d) => void d.dismiss());
  await modes(page).getByRole("button", { name: "Prep" }).click();
  await expect(page.getByRole("heading", { name: "Party", level: 1 })).toBeVisible();
  await expect(sheets.getByRole("textbox", { name: "Name", exact: true })).toHaveValue("Dana");
  await page.waitForTimeout(300);
  expect(await fades(page)).toBe(1);
});

test("with reduced motion a Mode change slides nothing", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordFades(page);
  await openCampaign(page, "Still Modes");
  await page.keyboard.press("Alt+1");
  await expect(page.getByRole("heading", { name: "Combat", level: 1 })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("heading", { name: "Dashboard", level: 1 })).toBeVisible();
  expect(await fades(page)).toBe(0);
  expect(await vts(page)).toBe(0);
});
