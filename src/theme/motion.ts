/**
 * Reduced motion (spec 0013): the active-turn glow fades to the next combatant over TURN_FADE_MS, and instantly when
 * the OS asks for reduced motion. The duration is set inline on the glowing elements (tracker row, Token ring) so the
 * choice is made in one place and tests can see it; jsdom has no matchMedia, which counts as motion allowed.
 */
import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from "react";
import { flushSync } from "react-dom";

export const TURN_FADE_MS = 200;
const QUERY = "(prefers-reduced-motion: reduce)";

const query = (): MediaQueryList | null =>
  typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(QUERY) : null;

export function prefersReducedMotion(): boolean {
  return !!query()?.matches;
}

function subscribe(cb: () => void): () => void {
  const q = query();
  if (!q?.addEventListener) return () => {};
  q.addEventListener("change", cb);
  return () => q.removeEventListener("change", cb);
}

/** True while the OS asks for reduced motion; follows changes. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, prefersReducedMotion, () => false);
}

/** Inline style for an element whose active-turn glow fades in and out: 200 ms, or 0 under reduced motion. */
export function useTurnFade(): CSSProperties {
  return { transitionDuration: `${useReducedMotion() ? 0 : TURN_FADE_MS}ms` };
}

/** The subset of the View Transitions API the app uses (typed here so older DOM libs still compile). */
interface ViewTransitionLike { skipTransition(): void; finished?: Promise<unknown> }
type StartViewTransition = (update: () => void) => ViewTransitionLike;

let running: ViewTransitionLike | null = null;

/**
 * Spec 0018: runs a state change inside a View Transition, so whatever it removes (a closing dialog or Row menu) leaves
 * the DOM on the transition's next frame (not after the fade) while the browser fades out its snapshot (the overlay's own view-transition-name, in styles.css).
 * Without the API (jsdom, older browsers) or under reduced motion the update simply runs now. A transition still
 * running is skipped first. The only caller of the View Transitions API in the app.
 *
 * `kind` marks the page (`<html data-vt="mode">`) for as long as that transition runs, so CSS can name and animate
 * parts only for that kind of change (folds); a plain call leaves the page unmarked.
 */
export function withViewTransition(update: () => void, opts: { kind?: string } = {}): void {
  const start = typeof document !== "undefined"
    ? (document as Document & { startViewTransition?: StartViewTransition }).startViewTransition
    : undefined;
  if (typeof start !== "function" || prefersReducedMotion()) { update(); return; }
  running?.skipTransition();
  const root = document.documentElement;
  if (opts.kind) root.dataset.vt = opts.kind; else delete root.dataset.vt;
  const t = start.call(document, () => flushSync(update));
  running = t;
  const done = () => { if (running === t) { running = null; delete root.dataset.vt; } };
  t.finished?.finally(done).catch(() => {});
}

/** Mode change fade-in (spec 0018), the --motion-cross token. */
/** Mode change slide (spec 0018, revised 2026-12-01): the old content slides out to one side while the new slides in
 *  from the other, so the swap reads as turning a page rather than a blink. Plain Web Animations on a throwaway copy
 *  of the old content and on the live new content, never a View Transition (which sends every click to the page
 *  root), so the new Mode takes clicks at once. */
export const MODE_SLIDE_MS = 260;
const MODE_LEAVE_MS = 180;
const MODE_SLIDE_PX = 40;
let leaving: HTMLElement | null = null;

const canSlide = (el: Element | null): el is HTMLElement =>
  !!el && el instanceof HTMLElement && typeof el.animate === "function" && !prefersReducedMotion();

/** Copies the content area as it looks now, laid exactly over it, inert and hidden from assistive tech, ready to slide
 *  away once the new content renders. Call before the state change. Null where nothing slides (reduced motion, jsdom). */
export function snapshotForSlide(el: HTMLElement | null): HTMLElement | null {
  leaving?.remove();
  leaving = null;
  if (!canSlide(el) || !el.parentElement) return null;
  const ghost = el.cloneNode(true) as HTMLElement;
  for (const n of [ghost, ...ghost.querySelectorAll<HTMLElement>("[id]")]) if (!(n instanceof SVGElement)) n.removeAttribute("id");
  ghost.removeAttribute("tabindex");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.classList.add("mode-leaving");
  Object.assign(ghost.style, {
    position: "absolute", margin: "0", pointerEvents: "none", overflow: "hidden",
    top: `${el.offsetTop}px`, left: `${el.offsetLeft}px`, width: `${el.offsetWidth}px`,
    height: `${Math.min(el.offsetHeight, Math.max(0, window.innerHeight - el.getBoundingClientRect().top))}px`,
  });
  el.parentElement.insertBefore(ghost, el);
  leaving = ghost;
  return ghost;
}

/** Slides the snapshot out and the new content in. `dir` 1 = moving forward (old goes left, new comes from the
 *  right), -1 = back. Without a snapshot it does nothing. */
export function slideModes(el: HTMLElement | null, ghost: HTMLElement | null, dir: 1 | -1): void {
  if (!ghost) return;
  if (!canSlide(el)) { ghost.remove(); return; }
  const out = ghost.animate(
    [{ transform: "translateX(0)", opacity: 1 }, { transform: `translateX(${-dir * MODE_SLIDE_PX}px)`, opacity: 0 }],
    { duration: MODE_LEAVE_MS, easing: "cubic-bezier(.4, 0, 1, 1)", fill: "forwards" },
  );
  const drop = () => { ghost.remove(); if (leaving === ghost) leaving = null; };
  out.onfinish = drop;
  out.oncancel = drop;
  el.animate(
    [{ transform: `translateX(${dir * MODE_SLIDE_PX}px)`, opacity: 0 }, { transform: "translateX(0)", opacity: 1 }],
    { duration: MODE_SLIDE_MS, delay: 60, easing: "cubic-bezier(.2, .7, .3, 1)", fill: "backwards" },
  );
}

/** How long a fold keeps its `data-fold` mark (spec 0018): longer than the open transition or the closing View
 *  Transition, so the mark only goes once the motion is over. */
export const FOLD_MARK_MS = 400;
const foldTimers = new WeakMap<HTMLElement, ReturnType<typeof setTimeout>>();

/**
 * Spec 0018: opens or closes a fold (a sheet section, a tracker row's details) with motion. `el` is the element that
 * folds (the section or row, not its body). Opening marks it `data-fold="open"` and runs the update now, so CSS can
 * grow the shown body from height 0 (@starting-style). Closing marks it `data-fold="close"` and runs the update in a
 * View Transition of kind "fold", so the body leaves on the next frame and CSS names only that element to slide its snapshot
 * shut. Any other element still marked loses its mark first, so the name stays unique. Under reduced motion, or
 * without an element, the update simply runs.
 */
export function foldMotion(el: HTMLElement | null, opening: boolean, update: () => void): void {
  if (typeof document !== "undefined") {
    for (const other of document.querySelectorAll<HTMLElement>("[data-fold]")) if (other !== el) delete other.dataset.fold;
  }
  if (!el || prefersReducedMotion()) { if (el) delete el.dataset.fold; update(); return; }
  const mark = opening ? "open" : "close";
  el.dataset.fold = mark;
  clearTimeout(foldTimers.get(el));
  foldTimers.set(el, setTimeout(() => { if (el.dataset.fold === mark) delete el.dataset.fold; }, FOLD_MARK_MS));
  if (opening) update(); else withViewTransition(update, { kind: "fold" });
}

/** How long an HP change tints its row or card (spec 0018). */
export const HP_FLASH_MS = 600;
export type HpFlashKind = "damage" | "heal";
/** Props for the element that flashes: a class and a data attribute while flashing, nothing otherwise. */
export interface HpFlash { kind?: HpFlashKind; className: string; attrs: { "data-hp-flash"?: HpFlashKind } }

/**
 * Spec 0018: compares a combatant's or Party member's HP with the value last rendered for the same id. A drop gives a
 * damage flash, a rise a heal flash, for HP_FLASH_MS. Never on first render or when the id changes, and nothing when HP
 * is unchanged (immune damage). It watches rendered data, so changes from any panel or tab flash alike. A new change
 * restarts the flash (`hp-flash-again` alternates, so CSS can restart the animation on a same-kind change).
 */
export function useHpFlash(id: string, hp: number): HpFlash {
  const [seen, setSeen] = useState({ id, hp });
  const [flash, setFlash] = useState<{ kind: HpFlashKind; n: number } | null>(null);
  if (seen.id !== id || seen.hp !== hp) {
    setSeen({ id, hp });
    setFlash(seen.id !== id ? null : { kind: hp < seen.hp ? "damage" : "heal", n: (flash?.n ?? 0) + 1 });
  }
  useEffect(() => {
    if (!flash) return;
    const t = setTimeout(() => setFlash(null), HP_FLASH_MS);
    return () => clearTimeout(t);
  }, [flash]);
  if (!flash) return { className: "", attrs: {} };
  return {
    kind: flash.kind,
    className: ` hp-flash-${flash.kind}${flash.n % 2 ? "" : " hp-flash-again"}`,
    attrs: { "data-hp-flash": flash.kind },
  };
}

/**
 * Spec 0018: after the active combatant changes, brings its row into view (block "nearest"; smooth unless reduced
 * motion), but only when the row is not already fully visible, top to bottom, inside its scrolling ancestors and the
 * window. Rows only scroll vertically, so the sides are not checked.
 */
export function scrollIntoViewIfHidden(el: Element): void {
  const r = el.getBoundingClientRect();
  let top = 0, bottom = window.innerHeight;
  for (let p = el.parentElement; p; p = p.parentElement) {
    const o = getComputedStyle(p).overflowY;
    if (o === "auto" || o === "scroll") {
      const c = p.getBoundingClientRect();
      if (c.height > 0) { top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom); }
    }
  }
  if (r.top >= top && r.bottom <= bottom) return; // fully visible (vertically) already
  el.scrollIntoView?.({ block: "nearest", behavior: prefersReducedMotion() ? "auto" : "smooth" });
}

/** How long a newly added row keeps `.row-enter` (spec 0018): longer than its CSS entrance, so the class only goes once
 *  the entrance is over (and an HP flash ending later can't restart it). */
export const ROW_ENTER_MS = 400;
type RowKey = string | number;

/**
 * Spec 0018: which rows of a list are new, so only those ease in. Pass the keys the list renders (undefined while it is
 * still loading). Rows present when the list first shows, or when `scope` changes (another Encounter, another
 * character's sheet), never enter, so opening a panel or changing Mode doesn't animate whole lists. A key missing from
 * the previous render enters: the returned function gives its row " row-enter" for ROW_ENTER_MS, else "". Works for
 * index keys too: a new index is a new DOM node. Removal is not animated.
 */
export function useRowEntrance(keys: readonly RowKey[] | undefined, scope?: unknown): (key: RowKey) => string {
  const last = useRef<{ keys: Set<RowKey>; scope: unknown; entering: Set<RowKey> } | null>(null);
  const [, setExpired] = useState(0);
  const prev = last.current && last.current.scope === scope ? last.current : null;
  const now = keys ? new Set(keys) : null;
  const entering = new Set<RowKey>();
  if (now && prev) {
    for (const k of prev.entering) if (now.has(k)) entering.add(k);
    for (const k of now) if (!prev.keys.has(k)) entering.add(k);
  }
  useLayoutEffect(() => { if (now) last.current = { keys: now, scope, entering }; });
  const stamp = [...entering].join("\u0000");
  useEffect(() => {
    if (!stamp) return;
    const t = setTimeout(() => {
      if (last.current) last.current.entering = new Set();
      setExpired((n) => n + 1);
    }, ROW_ENTER_MS);
    return () => clearTimeout(t);
  }, [stamp]);
  return (key) => (entering.has(key) ? " row-enter" : "");
}
