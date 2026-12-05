import { describe, expect, it } from "vitest";
import { RECAP_V3_NARRATION_PLAYBACK_RATE } from "./constants/recap-v3";
import { normalizeRecapV3NarrationManifest } from "./recap-v3-manifest";
import { narrationDurationAtRate } from "./recap-v3-narration";

describe("normalizeRecapV3NarrationManifest", () => {
  it("adopts the fixed narration rate without remeasuring cached audio", () => {
    const [beat] = normalizeRecapV3NarrationManifest([{
      shots: [{ sourceStartS: 0, sourceEndS: 5 }],
      text: "beat",
      audioS: 4,
      narrationRate: 1.234,
    }])!;

    expect(beat.rawAudioS).toBeCloseTo(4.936, 6);
    expect(beat.audioS).toBeCloseTo(narrationDurationAtRate(4.936, RECAP_V3_NARRATION_PLAYBACK_RATE), 6);
    expect(beat.narrationRate).toBe(RECAP_V3_NARRATION_PLAYBACK_RATE);
  });

  it("leaves an unmeasured beat unchanged", () => {
    const beat = { shots: [{ sourceStartS: 0, sourceEndS: 5 }], text: "beat" };
    expect(normalizeRecapV3NarrationManifest([beat])).toEqual([beat]);
  });
});
