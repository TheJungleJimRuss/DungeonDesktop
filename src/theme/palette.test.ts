import { CONTRAST_PAIRS, THEMES, contrastRatio } from "./palette";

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
});
