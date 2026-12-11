import { describe, expect, it } from "vitest";
import { clampMarginPercent } from "./pricing";

describe("clampMarginPercent", () => {
  it("caps the margin at the 95 percent the price formula honours", () => {
    expect(clampMarginPercent("200")).toBe(95);
  });

  it("floors a negative margin at zero", () => {
    expect(clampMarginPercent(-5)).toBe(0);
  });

  it("keeps a valid margin unchanged", () => {
    expect(clampMarginPercent("40")).toBe(40);
  });
});
