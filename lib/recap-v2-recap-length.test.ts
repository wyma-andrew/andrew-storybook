import { describe, expect, it } from "vitest";
import { recapLineCeiling } from "./recap-v2-recap-length";

describe("recapLineCeiling", () => {
  it("allows one line per ten seconds of source", () => {
    expect(recapLineCeiling(25 * 60)).toBe(150);
  });

  it("never drops under three lines", () => {
    expect(recapLineCeiling(0)).toBe(3);
  });
});
