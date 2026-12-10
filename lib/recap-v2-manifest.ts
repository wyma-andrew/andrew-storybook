import type { RecapV2Project } from "./api/types";
import {
  RECAP_V2_NARRATION_PLAYBACK_RATE,
  RECAP_V2_TARGET_FPS,
} from "./constants/recap-v2";

export function normalizeRecapV2NarrationManifest(
  value: RecapV2Project["renderScript"]
): RecapV2Project["renderScript"] {
  if (!value) return null;
  return value.map((beat) => {
    const savedRate = beat.narrationRate;
    const rawAudioS = beat.rawAudioS ?? (
      beat.audioS && savedRate ? beat.audioS * savedRate : undefined
    );
    if (!rawAudioS) return beat;
    return {
      ...beat,
      rawAudioS,
      audioS: Math.ceil((rawAudioS / RECAP_V2_NARRATION_PLAYBACK_RATE) * RECAP_V2_TARGET_FPS) / RECAP_V2_TARGET_FPS,
      narrationRate: RECAP_V2_NARRATION_PLAYBACK_RATE,
    };
  });
}
