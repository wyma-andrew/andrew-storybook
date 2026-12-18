import { describe, expect, it } from "vitest";
import { buildAdvanceFreezeReport } from "./movie-recap-freeze-report";

describe("Advance freeze report", () => {
  it("maps the actual held interval to every overlapping narration beat and preserves the episode numbering", () => {
    const report = buildAdvanceFreezeReport([{ shot: 5, start: 120, end: 195 }], [
      { text: "Before", startS: 0, endS: 4 },
      { text: "First overlap", startS: 4, endS: 5 },
      { text: "Second overlap", startS: 5, endS: 6.5 },
      { text: "After", startS: 6.5, endS: 8 },
    ], 10);
    expect(report.freezes).toEqual([{ shot: 5, startS: 4, endS: 6.5, beats: [{ number: 11, text: "First overlap" }, { number: 12, text: "Second overlap" }] }]);
  });
});
