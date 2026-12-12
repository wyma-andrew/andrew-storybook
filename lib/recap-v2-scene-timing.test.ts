import { describe, expect, it } from "vitest";
import {
  RECAP_V2_MAX_PLAYBACK_SPEED,
  RECAP_V2_PLAYBACK_SPEED,
} from "./constants/recap-v2";
import { buildRecapV2SceneTimingPlan } from "./recap-v2-scene-plan";

function planFor(sourceS: number, narrationS: number) {
  const [group] = buildRecapV2SceneTimingPlan({
    narration: [{ text: "beat", shots: [{ sourceStartS: 0, sourceEndS: sourceS }], audioS: narrationS }],
  }).groups;
  return group;
}

describe("buildRecapV2SceneTimingPlan speed", () => {
  it("keeps the baseline speed when footage and narration match", () => {
    const group = planFor(3, 3 / RECAP_V2_PLAYBACK_SPEED);
    expect(group.videoSpeed).toBe(RECAP_V2_PLAYBACK_SPEED);
  });

  it("speeds spare footage up to fit instead of trimming it", () => {
    const group = planFor(3, 3.3);
    expect(group.videoSpeed).toBeGreaterThan(RECAP_V2_PLAYBACK_SPEED);
    expect(group.videoSpeed).toBeLessThanOrEqual(RECAP_V2_MAX_PLAYBACK_SPEED);
    expect(group.trimS).toBeLessThan(1 / 30);
  });

  it("caps the speed-up and trims only what is still left", () => {
    const group = planFor(3, 2);
    expect(group.videoSpeed).toBe(RECAP_V2_MAX_PLAYBACK_SPEED);
    expect(group.trimS).toBeCloseTo(3 / RECAP_V2_MAX_PLAYBACK_SPEED - 2, 1);
  });

  it("holds the final frame when footage runs out at the minimum speed", () => {
    const group = planFor(3, 10);
    expect(group.videoSpeed).toBe(0.5);
    expect(group.freezeS).toBeCloseTo(4, 2);
    expect(group.warning).toBe("warning");
  });

  it("uses cuts in the real timing plan and retains their transition flags", () => {
    const [group] = buildRecapV2SceneTimingPlan({
      narration: [{ text: "beat", shots: [{ sourceStartS: 0, sourceEndS: 10 }], audioS: 8 }],
      cuts: [2.8, 4.3],
    }).groups;
    expect(group.clips.map(({ sourceStartS, sourceEndS, afterSkip }) => [sourceStartS, sourceEndS, afterSkip]))
      .toEqual([[0, 2.8, false], [4.3, 7.3, false], [8.3, 10, true]]);
  });

  it("keeps the blind fallback when cuts are missing or empty", () => {
    const narration = [{ text: "beat", shots: [{ sourceStartS: 0, sourceEndS: 20 }], audioS: 3 }];
    expect(buildRecapV2SceneTimingPlan({ narration, cuts: [] })).toEqual(buildRecapV2SceneTimingPlan({ narration }));
  });

  it("shows a hint for a small hold and a warning only above 20 percent", () => {
    expect(planFor(3, 6.5).warning).toBe("hint");
    expect(planFor(3, 7.5).warning).toBe("hint");
    expect(planFor(3, 8).warning).toBe("warning");
  });
});
