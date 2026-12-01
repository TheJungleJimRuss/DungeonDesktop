import { expect, test, type Page } from "@playwright/test";

/** Spec 0018 ticket 01: overlays enter with a CSS animation and close through a View Transition, leaving the DOM at
 *  once while the browser fades their snapshot. Under reduced motion neither runs. jsdom can't show any of this. */

interface VtRecord { overlayAfterUpdate: boolean | null; activeAfterUpdate: boolean | null; fading: string[]; finished: boolean }
declare global { interface Window { __anims: string[]; __vt: VtRecord[] } }

/** Records CSS animations that start, and every View Transition the app starts: whether an overlay (dialog or menu)
 *  is still in the DOM once its update ran, whether the transition was still running then, and which snapshot
 *  pseudo-elements animate. */
async function recordMotion(page: Page) {
  await page.addInitScript(() => {
    window.__anims = [];
    window.__vt = [];
    document.addEventListener("animationstart", (e) => window.__anims.push((e as AnimationEvent).animationName));
    const proto = Document.prototype as Document & { startViewTransition?: (cb: () => void) => ViewTransition };
    const original = proto.startViewTransition;
    if (!original) return;
    proto.startViewTransition = function (this: Document, cb: () => void) {
      const t = original.call(this, cb);
      const rec: VtRecord = { overlayAfterUpdate: null, activeAfterUpdate: null, fading: [], finished: false };
      window.__vt.push(rec);
      void t.updateCallbackDone.then(() => {
        rec.overlayAfterUpdate = !!document.querySelector('[role="dialog"], [role="menu"]');
        rec.activeAfterUpdate = !rec.finished;
      });
      void t.ready.then(() => {
        rec.fading = document.getAnimations().flatMap((a) => {
          const pseudo = (a.effect as KeyframeEffect | null)?.pseudoElement;
          return pseudo?.startsWith("::view-transition-old(vt-") ? [pseudo] : [];
        });
      }, () => {});
      void t.finished.then(() => { rec.finished = true; });
      return t;
    };
  });
}

async function openCampaign(page: Page, name: string) {
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill(name);
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("listitem", { name }).getByRole("button", { name: /^Open / }).click();
  await expect(page.getByRole("heading", { name: "Dashboard" })).toBeVisible();
}

const anims = (page: Page) => page.evaluate(() => window.__anims);
const transitions = (page: Page) => page.evaluate(() => window.__vt);

test("a dialog fades in, and on close leaves the DOM at once while its snapshot fades out", async ({ page }) => {
  await recordMotion(page);
  await openCampaign(page, "Motion Camp");

  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  const dialog = page.getByRole("dialog", { name: "Keyboard shortcuts" });
  await expect(dialog).toBeVisible();
  await expect.poll(() => anims(page)).toEqual(expect.arrayContaining(["scrim-in", "overlay-in"]));

  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect.poll(async () => (await transitions(page)).length).toBe(1);
  await expect.poll(async () => (await transitions(page))[0].finished).toBe(true);
  const [vt] = await transitions(page);
  expect(vt.overlayAfterUpdate).toBe(false);
  expect(vt.activeAfterUpdate).toBe(true);
  expect(vt.fading).toContain("::view-transition-old(vt-dialog)");
  // Shortcuts are live again: "?" reopens the help.
  await page.keyboard.press("Shift+?");
  await expect(dialog).toBeVisible();
});

test("a Row menu slides in from its side and fades out when closed", async ({ page }) => {
  await recordMotion(page);
  await page.goto("/");
  await page.getByRole("textbox", { name: "New campaign name" }).fill("Menu Camp");
  await page.getByRole("button", { name: "Create campaign" }).click();
  await page.getByRole("button", { name: "Actions for Menu Camp" }).click();
  const menu = page.getByRole("menu", { name: "Actions for Menu Camp" });
  await expect(menu).toBeVisible();
  await expect.poll(async () => (await anims(page)).some((n) => n.startsWith("menu-in-"))).toBe(true);

  await page.keyboard.press("Escape");
  await expect(menu).toHaveCount(0);
  await expect.poll(async () => (await transitions(page))[0]?.finished).toBe(true);
  const [vt] = await transitions(page);
  expect(vt.overlayAfterUpdate).toBe(false);
  expect(vt.fading).toContain("::view-transition-old(vt-menu)");
});

test("with reduced motion, overlays open and close with no animation and no View Transition", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await recordMotion(page);
  await openCampaign(page, "Still Camp");

  await page.keyboard.press("Control+k");
  const search = page.getByRole("dialog", { name: "Global search" });
  await expect(search).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(search).toHaveCount(0);

  await page.getByRole("button", { name: "Keyboard shortcuts" }).click();
  await page.getByRole("dialog", { name: "Keyboard shortcuts" }).getByRole("button", { name: "Close" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  expect(await anims(page)).toEqual([]);
  expect(await transitions(page)).toEqual([]);
});
