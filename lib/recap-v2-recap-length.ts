// One line plays over about this much footage (the clip prompt keeps timestamps
// this far apart), so a source cannot give more lines than this.
const SECONDS_PER_LINE = 10;

// Only shown as a warning next to the pasted script, never put in the prompt.
// See history/recap-v2.md.
export function recapLineCeiling(sourceDurationS: number) {
  return Math.max(3, Math.floor(sourceDurationS / SECONDS_PER_LINE));
}
