import { RECAP_V2_EDIT, RECAP_V2_SCENE_EDIT } from "./constants/recap-v2";
import type { SourceWindow } from "./recap-v2-shots";

export type SceneAwareClip = SourceWindow & {
  /**
   * The skip before this clip stays inside one shot, so the viewer sees the
   * jump and the render dissolves over it. False after a skip that crosses a
   * cut, between back-to-back pieces of a group, and for a block's first clip
   * (the block boundary is the render's to judge).
   */
  afterSkip: boolean;
  /** The shot the block's timestamp lands in, or one the planner added after it. */
  role: "primary" | "supporting";
};

const EPSILON = 1e-6;
const round3 = (value: number) => Number(value.toFixed(3));

/** Index of the shot containing `atS`: how many cuts lie at or before it. */
function shotIdAt(cuts: number[], atS: number) {
  let low = 0;
  let high = cuts.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (cuts[middle] <= atS + EPSILON) low = middle + 1;
    else high = middle;
  }
  return low;
}

export function sameRecapV2Shot(cuts: number[], previousEndS: number, nextStartS: number) {
  return shotIdAt(cuts, previousEndS - 1e-3) === shotIdAt(cuts, nextStartS);
}

/**
 * One timestamped block's footage, cut on the film's own edits.
 *
 * Retain groups of up to `retainSourceS`, ending on the last cut at least
 * `groupMinS` in when there is one, then a `skipSourceS` skip. No clip
 * contains a cut. Stops once `neededSourceS` is covered, so shots past what the
 * narration needs are never taken. With no cuts this is exactly the blind
 * 3-on/1-off cadence (`retainedRecapV2Timeline`), which the tests hold it to.
 */
export function selectSceneAwareClips({
  blockStartS,
  blockEndS,
  cuts,
  neededSourceS = Number.POSITIVE_INFINITY,
}: {
  blockStartS: number;
  blockEndS: number;
  /** Every cut in the source, any order. */
  cuts: number[];
  /** Source seconds the beat's narration needs at the baseline speed. */
  neededSourceS?: number;
}): SceneAwareClip[] {
  if (!(blockEndS > blockStartS)) return [];
  const sorted = [...cuts].sort((a, b) => a - b);
  const primaryShot = shotIdAt(sorted, blockStartS);
  const inner = sorted.filter((at) => at > blockStartS + EPSILON && at < blockEndS - EPSILON);
  const { retainSourceS, skipSourceS, minSourceS } = RECAP_V2_EDIT;
  const { groupMinS, snapForwardS, edgePieceMinS } = RECAP_V2_SCENE_EDIT;

  let startS = blockStartS;
  let endS = blockEndS;
  if (inner.length && inner[0] - blockStartS < edgePieceMinS) startS = inner[0];
  if (inner.length && blockEndS - inner[inner.length - 1] < edgePieceMinS) endS = inner[inner.length - 1];
  if (endS - startS < minSourceS) {
    // Both edges were slivers of a tiny block: keep its longest piece whole
    // rather than return nothing or a clip across a cut.
    const bounds = [blockStartS, ...inner, blockEndS];
    let best = { sourceStartS: blockStartS, sourceEndS: blockEndS };
    let bestLength = -1;
    for (let i = 1; i < bounds.length; i++) {
      if (bounds[i] - bounds[i - 1] > bestLength) {
        bestLength = bounds[i] - bounds[i - 1];
        best = { sourceStartS: round3(bounds[i - 1]), sourceEndS: round3(bounds[i]) };
      }
    }
    return [{ ...best, afterSkip: false, role: shotIdAt(sorted, best.sourceStartS) === primaryShot ? "primary" : "supporting" }];
  }

  const clips: SceneAwareClip[] = [];
  let cursor = startS;
  let selectedS = 0;
  let afterSkip = false;
  while (cursor < endS - minSourceS && selectedS < neededSourceS - EPSILON) {
    const limit = Math.min(cursor + retainSourceS, endS);
    let groupEnd = limit;
    for (const at of inner) {
      if (at >= cursor + groupMinS - EPSILON && at <= limit + EPSILON) groupEnd = at;
    }

    let pieceStart = cursor;
    for (const bound of [...inner.filter((at) => at > cursor + EPSILON && at < groupEnd - EPSILON), groupEnd]) {
      if (bound - pieceStart >= minSourceS) {
        const shot = shotIdAt(sorted, pieceStart);
        clips.push({
          sourceStartS: round3(pieceStart),
          sourceEndS: round3(bound),
          afterSkip,
          role: shot === primaryShot ? "primary" : "supporting",
        });
        selectedS += bound - pieceStart;
        afterSkip = false;
      }
      pieceStart = bound;
    }
    if (groupEnd >= endS - EPSILON) break;

    let resume = groupEnd + skipSourceS;
    const nextCut = inner.find((at) => at >= resume - EPSILON);
    if (nextCut !== undefined && nextCut - resume <= snapForwardS + EPSILON) resume = nextCut;
    if (resume >= endS - minSourceS) break;
    const lastEnd = clips.length ? clips[clips.length - 1].sourceEndS : groupEnd;
    afterSkip = shotIdAt(sorted, lastEnd - 1e-3) === shotIdAt(sorted, resume);
    cursor = resume;
  }
  return clips;
}
