import { describe, expect, it } from "vitest";
import { sameRecapV2Shot, selectSceneAwareClips, type SceneAwareClip } from "./recap-v2-clip-plan";
import { retainedRecapV2Timeline } from "./recap-v2-shots";

const windows = (clips: SceneAwareClip[]) => clips.map((clip) => [clip.sourceStartS, clip.sourceEndS]);

describe("selectSceneAwareClips", () => {
  it("is the blind 3-on/1-off cadence when there are no cuts", () => {
    for (const [start, end] of [[0, 10], [12.4, 31.7], [5, 6.2], [0, 4]]) {
      const blind = retainedRecapV2Timeline([{ sourceStartS: start, sourceEndS: end }]).map((clip) => [
        clip.sourceStartS,
        clip.sourceEndS,
      ]);
      expect(windows(selectSceneAwareClips({ blockStartS: start, blockEndS: end, cuts: [] }))).toEqual(blind);
    }
  });

  it("dissolves every skip of an uncut block, since each stays inside one shot", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [] });
    expect(clips.map((clip) => clip.afterSkip)).toEqual([false, true, true]);
    expect(clips.every((clip) => clip.role === "primary")).toBe(true);
  });

  it("ends a group on the last cut between 2.5s and 3s, and hard-cuts after it", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [2.8] });
    expect(clips).toEqual([
      { sourceStartS: 0, sourceEndS: 2.8, afterSkip: false, role: "primary" },
      { sourceStartS: 3.8, sourceEndS: 6.8, afterSkip: false, role: "supporting" },
      { sourceStartS: 7.8, sourceEndS: 10, afterSkip: true, role: "supporting" },
    ]);
  });

  it("builds a 3s group from several short shots, with no dissolve inside it", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [1, 2, 3, 4, 5, 6, 7, 8, 9] });
    expect(windows(clips)).toEqual([[0, 1], [1, 2], [2, 3], [4, 5], [5, 6], [6, 7], [8, 9], [9, 10]]);
    expect(clips.every((clip) => !clip.afterSkip)).toBe(true);
    expect(clips.map((clip) => clip.role)).toEqual(["primary", ...Array(7).fill("supporting")]);
  });

  it("snaps a resume point onto a cut within 0.5s after it", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [4.3] });
    expect(windows(clips)).toEqual([[0, 3], [4.3, 7.3], [8.3, 10]]);
    expect(clips.map((clip) => clip.afterSkip)).toEqual([false, false, true]);
  });

  it("hard-cuts when the skipped second contains a cut", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [3.5] });
    expect(windows(clips).slice(0, 2)).toEqual([[0, 3], [4, 7]]);
    expect(clips[1].afterSkip).toBe(false);
  });

  it("drops slivers at the block's edges instead of crossing their cuts", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 10, cuts: [0.2, 9.8] });
    expect(windows(clips)).toEqual([[0.2, 3.2], [4.2, 7.2], [8.2, 9.8]]);
    expect(clips[0].role).toBe("supporting");
  });

  it("distinguishes a skip within one shot from a cut at a beat boundary", () => {
    expect(sameRecapV2Shot([3, 8], 2, 2.5)).toBe(true);
    expect(sameRecapV2Shot([3, 8], 3, 4)).toBe(false);
  });

  it("keeps the longest piece of a block made only of slivers", () => {
    expect(windows(selectSceneAwareClips({ blockStartS: 0, blockEndS: 0.5, cuts: [0.25] }))).toEqual([[0, 0.25]]);
  });

  it("stops taking shots once the narration's footage is covered", () => {
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 20, cuts: [], neededSourceS: 5 });
    expect(windows(clips)).toEqual([[0, 3], [4, 7]]);
  });

  it("returns nothing for an empty block", () => {
    expect(selectSceneAwareClips({ blockStartS: 5, blockEndS: 5, cuts: [] })).toEqual([]);
  });

  it("never lays a clip across a cut and never skips less than a second", () => {
    const cuts = [0.9, 2.1, 2.6, 4.4, 5.05, 6.7, 8.2, 8.95, 11.3, 12.1, 14.8, 15.6, 17.9];
    const clips = selectSceneAwareClips({ blockStartS: 0, blockEndS: 19, cuts });
    for (const clip of clips) {
      expect(cuts.some((at) => at > clip.sourceStartS + 1e-6 && at < clip.sourceEndS - 1e-6)).toBe(false);
    }
    for (let i = 1; i < clips.length; i++) {
      const gap = clips[i].sourceStartS - clips[i - 1].sourceEndS;
      expect(gap === 0 || gap >= 1 - 1e-6).toBe(true);
    }
  });
});
