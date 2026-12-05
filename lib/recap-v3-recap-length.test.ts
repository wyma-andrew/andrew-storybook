import { describe, expect, it } from "vitest";
import { recommendedRecapShare } from "./recap-v3-recap-length";

describe("recommendedRecapShare", () => {
  it("shrinks as the source gets longer", () => {
    expect(recommendedRecapShare(15 * 60)).toBe(0.28);
    expect(recommendedRecapShare(25 * 60)).toBe(0.22);
    expect(recommendedRecapShare(60 * 60)).toBe(0.14);
    expect(recommendedRecapShare(120 * 60)).toBe(0.1);
  });

  it("caps short sources at 30%", () => {
    expect(recommendedRecapShare(4 * 60)).toBe(0.3);
  });

  it("falls back when the length is unknown", () => {
    expect(recommendedRecapShare(0)).toBe(0.25);
  });
});
