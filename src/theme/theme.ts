import { useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { notifyChange, onChange } from "../sync/changeBus";
import { cssVarsFor } from "./palette";

export type ThemeChoice = "day" | "night" | "system";
export type Theme = "day" | "night";

/** The Theme button's order: Day → Night → System → Day. */
export function nextThemeChoice(choice: ThemeChoice): ThemeChoice {
  return choice === "day" ? "night" : choice === "night" ? "system" : "day";
}

/** The effective Theme: System follows the computer's light/dark setting. */
export function resolveTheme(choice: ThemeChoice, osPrefersDark: boolean): Theme {
  if (choice === "system") return osPrefersDark ? "night" : "day";
  return choice;
}

/* ---- Per-device choice (localStorage, shared with other tabs via the change bus) ---- */

const KEY = "dungeon-desktop:theme";
const TOPIC = "theme";
const DARK_QUERY = "(prefers-color-scheme: dark)";
let memory: ThemeChoice = "system";

const isChoice = (v: unknown): v is ThemeChoice => v === "day" || v === "night" || v === "system";

export function getThemeChoice(): ThemeChoice {
  try {
    const v = localStorage.getItem(KEY);
    return isChoice(v) ? v : "system";
  } catch { return memory; }
}

export function setThemeChoice(choice: ThemeChoice) {
  memory = choice;
  try {
    if (choice === "system") localStorage.removeItem(KEY); else localStorage.setItem(KEY, choice);
  } catch { /* in-memory only */ }
  notifyChange(TOPIC);
}

/** The OS query, or null where matchMedia is missing (jsdom): treated as not dark. */
function darkQuery(): MediaQueryList | null {
  return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(DARK_QUERY) : null;
}
const osPrefersDark = () => darkQuery()?.matches ?? false;

/** The effective Theme right now, from the stored choice and the OS setting. */
export function currentTheme(): Theme {
  return resolveTheme(getThemeChoice(), osPrefersDark());
}

/** Puts a Theme on the root element: data-theme, color-scheme and every colour role as `--c-<role>`. */
export function applyTheme(theme: Theme, root: HTMLElement = document.documentElement) {
  root.dataset.theme = theme;
  root.style.colorScheme = theme === "night" ? "dark" : "light";
  for (const [name, value] of cssVarsFor(theme)) root.style.setProperty(name, value);
}

function subscribe(cb: () => void): () => void {
  const off = onChange(TOPIC, cb);
  const mql = darkQuery();
  mql?.addEventListener?.("change", cb);
  return () => { off(); mql?.removeEventListener?.("change", cb); };
}
const snapshot = () => `${getThemeChoice()}|${osPrefersDark() ? "dark" : "light"}`;

/** The Theme choice, the effective Theme, and `cycle` (Day → Night → System). Follows other tabs and, on
 *  System, the computer's light/dark setting. */
export function useTheme(): { choice: ThemeChoice; theme: Theme; cycle: () => void } {
  const [choice, os] = useSyncExternalStore(subscribe, snapshot).split("|") as [ThemeChoice, string];
  const theme = resolveTheme(choice, os === "dark");
  const cycle = useCallback(() => setThemeChoice(nextThemeChoice(getThemeChoice())), []);
  return { choice, theme, cycle };
}

/** Mount once (App): keeps the root element in the effective Theme. */
export function useAppliedTheme() {
  const { theme } = useTheme();
  useLayoutEffect(() => applyTheme(theme), [theme]);
}
