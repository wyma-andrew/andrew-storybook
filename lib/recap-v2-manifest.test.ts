import { describe, expect, it } from "vitest";
import { RECAP_V2_NARRATION_PLAYBACK_RATE } from "./constants/recap-v2";
import { normalizeRecapV2NarrationManifest } from "./recap-v2-manifest";
import { narrationDurationAtRate } from "./recap-v2-narration";

describe("normalizeRecapV2NarrationManifest", () => {
  it("adopts the fixed narration rate without remeasuring cached audio", () => {
    const [beat] = normalizeRecapV2NarrationManifest([{
      shots: [{ sourceStartS: 0, sourceEndS: 5 }],
      text: "beat",
      audioS: 4,
      narrationRate: 1.234,
    }])!;

    expect(beat.rawAudioS).toBeCloseTo(4.936, 6);
    expect(beat.audioS).toBeCloseTo(narrationDurationAtRate(4.936, RECAP_V2_NARRATION_PLAYBACK_RATE), 6);
    expect(beat.narrationRate).toBe(RECAP_V2_NARRATION_PLAYBACK_RATE);
  });

  it("leaves an unmeasured beat unchanged", () => {
    const beat = { shots: [{ sourceStartS: 0, sourceEndS: 5 }], text: "beat" };
    expect(normalizeRecapV2NarrationManifest([beat])).toEqual([beat]);
  });
});
