import { hpStateClass } from "./HpControls";

describe("hpStateClass", () => {
  it("is ok above half, bloodied at half or less, down at 0", () => {
    expect(hpStateClass(11, 20)).toBe("ok");
    expect(hpStateClass(10, 20)).toBe("bloodied");
    expect(hpStateClass(1, 20)).toBe("bloodied");
    expect(hpStateClass(0, 20)).toBe("down");
  });
  it("treats a member with no max HP as ok", () => {
    expect(hpStateClass(0, 0)).toBe("ok");
  });
});
