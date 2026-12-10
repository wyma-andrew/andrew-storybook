import { describe, expect, it } from "vitest";
import { recapV3ScriptCeiling } from "./recap-v3-recap-length";

describe("recapV3ScriptCeiling", () => {
  it("caps long films at 60 minutes of narration", () => {
    expect(recapV3ScriptCeiling(150 * 60)).toEqual({ maxLines: 600, maxS: 3600 });
    expect(recapV3ScriptCeiling(120 * 60)).toEqual({ maxLines: 600, maxS: 3600 });
    expect(recapV3ScriptCeiling(90 * 60)).toEqual({ maxLines: 540, maxS: 3240 });
  });

  it("caps short sources at one line per picture gap", () => {
    expect(recapV3ScriptCeiling(10 * 60)).toEqual({ maxLines: 60, maxS: 360 });
  });

  it("keeps a floor for missing durations", () => {
    expect(recapV3ScriptCeiling(0)).toEqual({ maxLines: 3, maxS: 18 });
  });
});
