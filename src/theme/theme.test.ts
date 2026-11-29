import { otherTheme, resolveTheme } from "./theme";

describe("Theme choice", () => {
  it("toggles between Day and Night", () => {
    expect(otherTheme("day")).toBe("night");
    expect(otherTheme("night")).toBe("day");
  });

  it("resolves System from the computer's light/dark setting, and Day/Night as chosen", () => {
    expect(resolveTheme("system", true)).toBe("night");
    expect(resolveTheme("system", false)).toBe("day");
    expect(resolveTheme("day", true)).toBe("day");
    expect(resolveTheme("night", false)).toBe("night");
  });
});
