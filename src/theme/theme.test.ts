import { nextThemeChoice, resolveTheme } from "./theme";

describe("Theme choice", () => {
  it("cycles Day → Night → System → Day", () => {
    expect(nextThemeChoice("day")).toBe("night");
    expect(nextThemeChoice("night")).toBe("system");
    expect(nextThemeChoice("system")).toBe("day");
  });

  it("resolves System from the computer's light/dark setting, and Day/Night as chosen", () => {
    expect(resolveTheme("system", true)).toBe("night");
    expect(resolveTheme("system", false)).toBe("day");
    expect(resolveTheme("day", true)).toBe("day");
    expect(resolveTheme("night", false)).toBe("night");
  });
});
