import type { RecapV3Project } from "./api/types";
import {
  RECAP_V3_NARRATION_PLAYBACK_RATE,
  RECAP_V3_TARGET_FPS,
} from "./constants/recap-v3";

export function normalizeRecapV3NarrationManifest(
  value: RecapV3Project["renderScript"]
): RecapV3Project["renderScript"] {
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
      audioS: Math.ceil((rawAudioS / RECAP_V3_NARRATION_PLAYBACK_RATE) * RECAP_V3_TARGET_FPS) / RECAP_V3_TARGET_FPS,
      narrationRate: RECAP_V3_NARRATION_PLAYBACK_RATE,
    };
  });
}
