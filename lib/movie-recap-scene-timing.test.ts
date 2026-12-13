import { describe, expect, it } from "vitest";
import {
  MOVIE_RECAP_MAX_PLAYBACK_SPEED,
  MOVIE_RECAP_PLAYBACK_SPEED,
} from "./constants/movie-recap";
import { buildMovieRecapSceneTimingPlan } from "./movie-recap-scene-plan";

function planFor(sourceS: number, narrationS: number) {
  const [group] = buildMovieRecapSceneTimingPlan({
    narration: [{ text: "beat", shots: [{ sourceStartS: 0, sourceEndS: sourceS }], audioS: narrationS }],
  }).groups;
  return group;
}

describe("buildMovieRecapSceneTimingPlan speed", () => {
  it("keeps the baseline speed when footage and narration match", () => {
    const group = planFor(3, 3 / MOVIE_RECAP_PLAYBACK_SPEED);
    expect(group.videoSpeed).toBe(MOVIE_RECAP_PLAYBACK_SPEED);
  });

  it("speeds spare footage up to fit instead of trimming it", () => {
    const group = planFor(3, 3.3);
    expect(group.videoSpeed).toBeGreaterThan(MOVIE_RECAP_PLAYBACK_SPEED);
    expect(group.videoSpeed).toBeLessThanOrEqual(MOVIE_RECAP_MAX_PLAYBACK_SPEED);
    expect(group.trimS).toBeLessThan(1 / 30);
  });

  it("caps the speed-up and trims only what is still left", () => {
    const group = planFor(3, 2);
    expect(group.videoSpeed).toBe(MOVIE_RECAP_MAX_PLAYBACK_SPEED);
    expect(group.trimS).toBeCloseTo(3 / MOVIE_RECAP_MAX_PLAYBACK_SPEED - 2, 1);
  });

  it("slows short footage only as much as needed and does not freeze", () => {
    const group = planFor(3, 6);
    expect(group.videoSpeed).toBeLessThan(0.6);
    expect(group.footageS).toBeGreaterThanOrEqual(group.targetS);
    expect(group.freezeS).toBe(0);
  });
});

describe("custom Movie Recap timing", () => {
  const makeBeat = (start: number, end: number, audioS: number) => ({
    text: "beat",
    blockStartS: start,
    blockEndS: end,
    shots: [{ sourceStartS: 0, sourceEndS: 60 }],
    audioS,
  });
  const plan = (...narration: ReturnType<typeof makeBeat>[]) =>
    buildMovieRecapSceneTimingPlan({ narration, timingMode: "customize" });

  it("keeps three seconds out of every six inside the block and trims surplus at baseline speed", () => {
    const [group] = plan(makeBeat(10, 21, 5)).groups;
    expect(group.clips.map(({ sourceStartS, sourceEndS }) => [sourceStartS, sourceEndS]))
      .toEqual([[10, 13], [16, 19]]);
    expect(group.videoSpeed).toBe(MOVIE_RECAP_PLAYBACK_SPEED);
    expect(group.trimS).toBe(3);
    expect(group.freezeS).toBe(0);
  });

  it("slows retained footage enough to cover a moderate shortage", () => {
    const [group] = plan(makeBeat(10, 13, 5)).groups;
    expect(group.videoSpeed).toBeGreaterThan(0.5);
    expect(group.videoSpeed).toBeLessThan(MOVIE_RECAP_PLAYBACK_SPEED);
    expect(group.freezeS).toBe(0);
  });

  it("fills the remaining shortage after 0.5x without using the next block or reclaiming the skip", () => {
    const [first, second] = plan(makeBeat(10, 16, 8), makeBeat(16, 19, 4)).groups;
    expect(first.videoSpeed).toBe(0.5);
    expect(first.clips.map(({ sourceStartS, sourceEndS }) => [sourceStartS, sourceEndS])).toEqual([[10, 13]]);
    expect(first.freezeS).toBe(2);
    expect(first.footageS + first.freezeS).toBe(first.targetS);
    expect(second.clips[0].sourceStartS).toBe(16);
    expect(second.freezeS).toBe(0);
  });

  it("rounds block ends against cumulative narration time", () => {
    const narration = Array.from({ length: 10 }, (_, i) => makeBeat(i, i + 1, 1.016));
    const result = plan(...narration);
    let videoS = 0;
    for (const [i, group] of result.groups.entries()) {
      videoS += group.targetS;
      expect(Math.round(videoS * 30)).toBe(Math.round((i + 1) * 1.016 * 30));
    }
  });
});
