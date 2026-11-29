import { COMBAT_STATES, CONTRAST_PAIRS, SURFACES, THEMES, contrastRatio, type Role } from "./palette";
import { LOCATION_TYPES } from "../storage/locations";

describe("Theme colour table", () => {
  it("measures contrast as WCAG does", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#ffffff", "#ffffff")).toBeCloseTo(1, 5);
    expect(contrastRatio("#777777", "#ffffff")).toBeCloseTo(4.48, 2);
  });

  it("defines the same roles for Day and Night", () => {
    expect(Object.keys(THEMES.night).sort()).toEqual(Object.keys(THEMES.day).sort());
  });

  for (const theme of ["day", "night"] as const) {
    it(`meets WCAG AA for every declared pair in ${theme}`, () => {
      const failures = CONTRAST_PAIRS.flatMap(({ fg, bg, size }) => {
        const ratio = contrastRatio(THEMES[theme][fg], THEMES[theme][bg]);
        const need = size === "body" ? 4.5 : 3;
        return ratio >= need ? [] : [`${fg} on ${bg}: ${ratio.toFixed(2)} < ${need}`];
      });
      expect(failures).toEqual([]);
    });
  }

  it("checks the combat states and focus on every surface in both Themes", () => {
    const states: Role[] = [...COMBAT_STATES, "focus"];
    for (const fg of states) for (const bg of SURFACES)
      expect(CONTRAST_PAIRS.some((p) => p.fg === fg && p.bg === bg), `${fg} on ${bg}`).toBe(true);
  });

  for (const theme of ["day", "night"] as const) {
    it(`keeps HP ok, Bloodied, down, Dying, Defeated and conditions apart, and apart from links, in ${theme}`, () => {
      const colours = [...COMBAT_STATES, "link" as const].map((role) => THEMES[theme][role]);
      expect(new Set(colours).size).toBe(colours.length);
    });

    it(`draws every Location type dot visibly (3:1) on ${theme} surfaces`, () => {
      const failures = LOCATION_TYPES.flatMap((type) => SURFACES.flatMap((bg) => {
        const ratio = contrastRatio(type.color, THEMES[theme][bg]);
        return ratio >= 3 ? [] : [`${type.id} on ${bg}: ${ratio.toFixed(2)}`];
      }));
      expect(failures).toEqual([]);
    });
  }
});
