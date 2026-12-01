/**
 * The Ink palette (spec 0013): the fixed colours offered for Areas, Markers and Tokens. Unlike the Theme colour table
 * these are stored as plain hex on the records, so one value must read on BOTH Map backgrounds: each is a mid-tone at
 * 3:1 or better on the Day parchment (#f3e8cd) and the dimmed Night vellum (#e4d5b0), since the Map is parchment in both Themes — checked in inks.test.ts.
 * Jade means the party and rubric the monsters, in either Theme.
 */
import type { CombatantKind } from "../combat/rules";

export type InkId = "rubric" | "ochre" | "saffron" | "jade" | "lapis" | "indigo" | "violet" | "gold" | "umber" | "slate";
export interface Ink { id: InkId; label: string; hex: string }

/** Rainbow order (red, orange, yellow, green, blue, indigo, violet), then the earth tones. Saffron is the brightest
 *  yellow that still reads at 3:1 on the Night vellum; a true yellow cannot. */
export const INKS: readonly Ink[] = [
  { id: "rubric", label: "Rubric", hex: "#c23a2c" },
  { id: "ochre", label: "Ochre", hex: "#b5641c" },
  { id: "saffron", label: "Saffron", hex: "#8f7400" },
  { id: "jade", label: "Jade", hex: "#2a8467" },
  { id: "lapis", label: "Lapis", hex: "#3d6fb6" },
  { id: "indigo", label: "Indigo", hex: "#4b3fa0" },
  { id: "violet", label: "Violet", hex: "#8a5cb8" },
  { id: "gold", label: "Gold", hex: "#8a6510" },
  { id: "umber", label: "Umber", hex: "#93663c" },
  { id: "slate", label: "Slate", hex: "#66788a" },
];

export const INK = Object.fromEntries(INKS.map((i) => [i.id, i.hex])) as Record<InkId, string>;

/** Every new-item colour comes from here. `combatant` colours Encounter Tokens by Combatant kind (lair entries get no
 *  Token); `partyToken` is the one Party Token, not party members' Tokens. */
export const INK_DEFAULTS: {
  area: string; marker: string; token: string; partyToken: string;
  combatant: Record<Exclude<CombatantKind, "lair">, string>;
} = {
  area: INK.lapis,
  marker: INK.ochre,
  token: INK.umber, // a free Token from the Add token form
  partyToken: INK.gold,
  combatant: { party: INK.jade, monster: INK.rubric, adhoc: INK.slate },
};

/** The ink a stored colour is (hex compared case-insensitively), or undefined for any other colour. */
export function inkOf(hex: string | undefined): Ink | undefined {
  const h = hex?.toLowerCase();
  return INKS.find((i) => i.hex === h);
}
