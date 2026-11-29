/**
 * The one source of both Themes' colours (spec 0013). Every role is a plain hex; the app writes the effective
 * Theme's roles into `--c-<role>` custom properties on the root, and styles.css points its tokens at those.
 * Day = Gilded Codex (vellum, ink, rubric, gold, jade); Night = Night Grimoire (oxblood leather, parchment, gold, ember).
 */
import type { Theme } from "./theme";

export const ROLES = [
  // Surfaces
  "page", "panel", "panel-raised", "hover", "active",
  // Text
  "text", "text-strong", "text-muted", "title", "link",
  // Accents and meaning
  "rubric", "gold", "jade", "ember", "lapis", "danger", "warning", "success",
  // Combat states (HP text and bars, flags, condition chips): each its own colour, never only a shade apart
  "hp-ok", "hp-bloodied", "hp-down", "dying", "defeated", "condition",
  // Filled controls (primary button, turn badge, skip link) and the text on them
  "accent", "on-accent",
  // Depth: shadows and the dimmed page behind dialogs (always mixed toward transparent, never shown solid)
  "shadow", "scrim",
  // Rules and focus
  "line", "line-strong", "focus",
  // The Stat Block name's coloured initial (ticket 07): jade on Day's vellum, rubric by candlelight
  "initial",
  // Sides (HP bars, Tokens, turn markers): jade = party, rubric = monster in both Themes
  "party", "monster", "token-text",
  // Map
  "map-bg", "map-grid", "map-wall", "map-door", "map-route", "map-label", "map-area-line", "map-select",
  "map-ink", "map-panel", "map-ember",
] as const;
export type Role = (typeof ROLES)[number];
export type Palette = Record<Role, string>;

export const THEMES: Record<Theme, Palette> = {
  day: {
    page: "#f1e5c8", panel: "#f8efd9", "panel-raised": "#fcf6e8", hover: "#ecdfbf", active: "#e3d2a8",
    text: "#2b1d12", "text-strong": "#1c1209", "text-muted": "#6b5333", title: "#8e1b1b", link: "#2f4f8a",
    rubric: "#8e1b1b", gold: "#93702f", jade: "#2f6b5e", ember: "#b4501f", lapis: "#2f4f8a",
    danger: "#a3261c", warning: "#875400", success: "#2f6b5e",
    "hp-ok": "#2f6b5e", "hp-bloodied": "#875400", "hp-down": "#a3261c", dying: "#7a2a6a", defeated: "#5c5248", condition: "#5b3d9e",
    accent: "#8e1b1b", "on-accent": "#fbf3e0",
    shadow: "#4a3520", scrim: "#2b1d12",
    line: "#d8c497", "line-strong": "#93702f", focus: "#2f6b5e", initial: "#2f6b5e",
    party: "#2f6b5e", monster: "#8e1b1b", "token-text": "#fbf3e0",
    "map-bg": "#f3e8cd", "map-grid": "#dccba2", "map-wall": "#2b1d12", "map-door": "#8e1b1b", "map-route": "#93702f",
    "map-label": "#2f5f53", "map-area-line": "#2f6b5e", "map-select": "#2f4f8a",
    "map-ink": "#2b1d12", "map-panel": "#f8efd9", "map-ember": "#b4501f",
  },
  night: {
    page: "#1a0f0e", panel: "#221413", "panel-raised": "#2c1a17", hover: "#33201c", active: "#3f2722",
    text: "#ead9b8", "text-strong": "#f6e9cc", "text-muted": "#b09a82", title: "#d4a94f", link: "#a9bbe2",
    rubric: "#ec7058", gold: "#d4a94f", jade: "#5fae96", ember: "#ff7b3a", lapis: "#9db0d8",
    danger: "#f08a76", warning: "#e6b04f", success: "#6fbea4",
    "hp-ok": "#6fbea4", "hp-bloodied": "#e6b04f", "hp-down": "#f08a76", dying: "#e08ac8", defeated: "#a39a90", condition: "#b9a3f0",
    accent: "#a3281c", "on-accent": "#f6e3bd",
    shadow: "#000000", scrim: "#0a0505",
    line: "#3d2620", "line-strong": "#8a6a3a", focus: "#ff7b3a", initial: "#ec7058",
    party: "#2f7a66", monster: "#c4402f", "token-text": "#fbf0d8",
    // The Map stays parchment by night too (user decision 2026-11-28): a dimmed vellum with Day's inks.
    "map-bg": "#e4d5b0", "map-grid": "#cbb78a", "map-wall": "#2b1d12", "map-door": "#8e1b1b", "map-route": "#7d5f26",
    "map-label": "#2f5f53", "map-area-line": "#2f6b5e", "map-select": "#2f4f8a",
    "map-ink": "#2b1d12", "map-panel": "#efe3c4", "map-ember": "#a8481b",
  },
};

/** body = text under 18.66px bold / 24px (4.5:1); large = big titles and Token initials (3:1); ui = borders,
 *  focus rings, map strokes and other non-text marks (3:1). */
export type SizeClass = "body" | "large" | "ui";
export interface ContrastPair { fg: Role; bg: Role; size: SizeClass }

const pairs = (size: SizeClass, fgs: Role[], bgs: Role[]): ContrastPair[] =>
  fgs.flatMap((fg) => bgs.map((bg) => ({ fg, bg, size })));

/** The three surfaces text and states sit on. */
export const SURFACES: Role[] = ["page", "panel", "panel-raised"];
/** HP states, Dying, Defeated and conditions: each its own colour, apart from each other and from links. */
export const COMBAT_STATES: Role[] = ["hp-ok", "hp-bloodied", "hp-down", "dying", "defeated", "condition"];

/** Which text sits on which background, at which size. Decorative hairlines (`line`) and the map grid are
 *  deliberately quiet and not listed; `line-strong` is the rule that must stay visible. */
export const CONTRAST_PAIRS: ContrastPair[] = [
  ...pairs("body", ["text", "text-strong", "text-muted", "link", "rubric", "jade", "lapis", "danger", "warning", "success", "title"], SURFACES),
  ...pairs("body", COMBAT_STATES, SURFACES),
  ...pairs("body", ["text", "text-strong"], ["hover", "active"]),
  ...pairs("body", ["text-muted", "rubric", "link"], ["hover", "active"]),
  ...pairs("body", ["on-accent"], ["accent"]),
  ...pairs("ui", ["gold", "line-strong", "focus", "ember", "party", "monster"], SURFACES),
  // Frames and the current Mode tab's gold underline (ticket 05), and focus rings next to pressed/hovered controls
  ...pairs("ui", ["gold", "focus"], ["hover", "active"]),
  ...pairs("large", ["token-text"], ["party", "monster"]),
  // Stat Block (ticket 07): the coloured initial is a large title letter; ability labels use `title` (listed above)
  ...pairs("large", ["initial"], SURFACES),
  ...pairs("body", ["map-label", "map-ink"], ["map-bg", "map-panel"]),
  ...pairs("ui", ["map-wall", "map-door", "map-route", "map-area-line", "map-select", "party", "monster", "map-ember"], ["map-bg"]),
];

function luminance(hex: string): number {
  const n = parseInt(hex.replace("#", ""), 16);
  const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
  return 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
}

/** WCAG 2 contrast ratio between two #rrggbb colours (1..21). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** The Theme's roles as CSS custom properties: `--c-page`, `--c-text`, … */
export function cssVarsFor(theme: Theme): [string, string][] {
  return ROLES.map((role) => [`--c-${role}`, THEMES[theme][role]]);
}
