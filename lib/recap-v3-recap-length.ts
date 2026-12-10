import { RECAP_V3_RAW } from "./constants/recap-v3";

// The story sets the raw film script's length; there is no target and no
// minimum. This is only a ceiling: the fixed `maxScriptS`, or fewer lines when
// the source is too short to give each line its own picture `secondsPerLine`
// apart. The square-root budget it replaced cut long films to ~10 minutes. See
// history/recap-v3.md (2026-12-06).
export function recapV3ScriptCeiling(sourceDurationS: number) {
  const byPictures = Math.floor(Math.max(0, sourceDurationS) / RECAP_V3_RAW.secondsPerLine);
  const byLength = Math.round(RECAP_V3_RAW.maxScriptS / RECAP_V3_RAW.readSecondsPerLine);
  const maxLines = Math.max(3, Math.min(byPictures, byLength));
  return { maxLines, maxS: maxLines * RECAP_V3_RAW.readSecondsPerLine };
}
