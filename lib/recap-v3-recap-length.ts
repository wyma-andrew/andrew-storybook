import { RECAP_V3_RAW } from "./constants/recap-v3";

// Recap length grows with the square root of the source, not in proportion:
// recap channels run 5-12 minutes for a 2-hour film (~5-12%), while a short
// source needs a larger share or its events rush past. 1.1 * sqrt(minutes)
// gives ~28% at 15 min, ~22% at 25 min, ~14% at 1 h and ~10% at 2 h. Below
// ~13 minutes the curve climbs past 30% (53% at 4 min), which is no longer a
// recap, so it is capped there. See history/movie-recap.md. V3 always uses
// this recommendation; there is no length menu (history/recap-v3.md).
const RECOMMENDED_FACTOR = 1.1;
const RECOMMENDED_MAX = 0.3;

export function recommendedRecapShare(sourceDurationS: number) {
  const minutes = sourceDurationS / 60;
  if (!(minutes > 0)) return 0.25;
  const share = (RECOMMENDED_FACTOR * Math.sqrt(minutes)) / minutes;
  return Math.round(Math.min(RECOMMENDED_MAX, Math.max(0.05, share)) * 100) / 100;
}

/** The read-aloud range the raw film script prompt asks for: the recommendation ± 10%. */
export function recapV3ScriptBudget(sourceDurationS: number) {
  const share = recommendedRecapShare(sourceDurationS);
  const minShare = share * (1 - RECAP_V3_RAW.shareSpread);
  const maxShare = share * (1 + RECAP_V3_RAW.shareSpread);
  return { minShare, maxShare, minS: sourceDurationS * minShare, maxS: sourceDurationS * maxShare };
}
