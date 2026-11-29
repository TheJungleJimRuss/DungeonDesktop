/**
 * Reduced motion (spec 0013): the active-turn glow fades to the next combatant over TURN_FADE_MS, and instantly when
 * the OS asks for reduced motion. The duration is set inline on the glowing elements (tracker row, Token ring) so the
 * choice is made in one place and tests can see it; jsdom has no matchMedia, which counts as motion allowed.
 */
import { useSyncExternalStore, type CSSProperties } from "react";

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
