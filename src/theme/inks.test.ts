import { INKS, INK_DEFAULTS, inkOf } from "./inks";
import { THEMES, contrastRatio } from "./palette";

describe("Ink palette", () => {
  it("has the eight named inks as distinct #rrggbb hexes", () => {
    expect(INKS.map((i) => i.id)).toEqual(["rubric", "jade", "lapis", "gold", "umber", "violet", "slate", "ochre"]);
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

  it("takes every default from the palette: party jade, monster rubric, ad-hoc slate", () => {
    const hex = (id: string) => INKS.find((i) => i.id === id)!.hex;
    expect(INK_DEFAULTS.party).toBe(hex("jade"));
    expect(INK_DEFAULTS.monster).toBe(hex("rubric"));
    expect(INK_DEFAULTS.adhoc).toBe(hex("slate"));
    for (const v of Object.values(INK_DEFAULTS)) expect(INKS.some((i) => i.hex === v)).toBe(true);
  });

  it("names the ink a stored colour is, ignoring case, or none", () => {
    expect(inkOf(INKS[1].hex.toUpperCase())?.id).toBe("jade");
    expect(inkOf("#123456")).toBeUndefined();
  });
});
