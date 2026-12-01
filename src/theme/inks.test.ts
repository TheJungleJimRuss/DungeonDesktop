import { INKS, INK_DEFAULTS, inkOf } from "./inks";
import { THEMES, contrastRatio } from "./palette";

/** styles.css: `.map-token .party-ring { stroke:var(--c-map-ink) }`; `.party-star` fill is fixed. */
const PARTY_RING_ROLE = "map-ink" as const, PARTY_STAR = "#fbf3e0";

describe("Ink palette", () => {
  it("has the named inks in rainbow order, then the earth tones, as distinct #rrggbb hexes", () => {
    expect(INKS.map((i) => i.id)).toEqual(["rubric", "ochre", "saffron", "jade", "lapis", "indigo", "violet", "gold", "umber", "slate"]);
    for (const i of INKS) expect(i.hex).toMatch(/^#[0-9a-f]{6}$/);
    expect(new Set(INKS.map((i) => i.hex)).size).toBe(INKS.length);
  });

  it("reads at 3:1 or better on both the Day and the Night Map", () => {
    const failures = INKS.flatMap((i) => (["day", "night"] as const).flatMap((t) => {
      const r = contrastRatio(i.hex, THEMES[t]["map-bg"]);
      return r >= 3 ? [] : [`${i.id} on ${t} map-bg: ${r.toFixed(2)}`];
    }));
    expect(failures).toEqual([]);
  });

  it("takes every default from the palette: party jade, monster rubric, ad-hoc slate, free Token umber, Party Token gold", () => {
    const hex = (id: string) => INKS.find((i) => i.id === id)!.hex;
    expect(INK_DEFAULTS.combatant).toEqual({ party: hex("jade"), monster: hex("rubric"), adhoc: hex("slate") });
    expect(INK_DEFAULTS.token).toBe(hex("umber"));
    expect(INK_DEFAULTS.partyToken).toBe(hex("gold"));
    const { combatant, ...rest } = INK_DEFAULTS;
    for (const v of [...Object.values(rest), ...Object.values(combatant)]) expect(INKS.some((i) => i.hex === v)).toBe(true);
  });

  it("draws the Party Token's ring at 3:1 on both Maps and its star at 4.5:1 on the gold fill", () => {
    for (const t of ["day", "night"] as const) expect(contrastRatio(THEMES[t][PARTY_RING_ROLE], THEMES[t]["map-bg"])).toBeGreaterThanOrEqual(3);
    expect(contrastRatio(PARTY_STAR, INK_DEFAULTS.partyToken)).toBeGreaterThanOrEqual(4.5);
  });

  it("names the ink a stored colour is, ignoring case, or none", () => {
    expect(inkOf(INKS.find((i) => i.id === "jade")!.hex.toUpperCase())?.id).toBe("jade");
    expect(inkOf("#123456")).toBeUndefined();
  });
});
