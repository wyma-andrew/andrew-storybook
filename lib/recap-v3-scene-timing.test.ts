import { describe, expect, it } from "vitest";
import { RECAP_V3_SMART_SYNC } from "./constants/recap-v3";
import { buildRecapV3SceneTimingPlan, smartSyncWindow } from "./recap-v3-scene-plan";

function planFor(sourceS: number, narrationS: number) {
  const [group] = buildRecapV3SceneTimingPlan({
    narration: [{ text: "beat", shots: [{ sourceStartS: 0, sourceEndS: sourceS }], blockStartS: 0, blockEndS: sourceS, audioS: narrationS }],
  }).groups;
  return group;
}

describe("Smart Sync per window", () => {
  it("stretches the window to the narration exactly in the normal range", () => {
    const group = planFor(4, 5);
    expect(group.videoSpeed).toBeCloseTo(0.8, 5);
    expect(group.clips).toHaveLength(1);
    expect(group.freezeS).toBe(0);
    expect(group.trimS).toBe(0);
  });

  it("plays at most 1.25x, then trims the tail", () => {
    const group = planFor(10, 4);
    expect(group.videoSpeed).toBe(RECAP_V3_SMART_SYNC.maxSpeed);
    expect(group.clips[0].sourceEndS).toBeCloseTo(5, 3);
    expect(group.trimS).toBeCloseTo(4, 3);
  });

  it("slows at most 1.35x, then spreads holds of at most 0.75s", () => {
    const group = planFor(4, 8);
    const holdS = 8 - 4 * RECAP_V3_SMART_SYNC.maxStretch;
    expect(group.videoSpeed).toBeCloseTo(1 / RECAP_V3_SMART_SYNC.maxStretch, 5);
    expect(group.freezeS).toBeCloseTo(holdS, 3);
    expect(group.holdCount).toBe(Math.ceil(holdS / RECAP_V3_SMART_SYNC.maxHoldS));
    expect(group.clips).toHaveLength(group.holdCount);
    for (const clip of group.clips) expect(clip.padS).toBeLessThanOrEqual(RECAP_V3_SMART_SYNC.maxHoldS);
    expect(group.clips[0].sourceStartS).toBe(0);
    expect(group.clips.at(-1)!.sourceEndS).toBe(4);
    const slots = group.clips.reduce((total, clip) => total + clip.slotS, 0);
    expect(slots).toBeCloseTo(group.targetS, 5);
  });

  it("lets holds grow past 0.75s once the hold count is capped", () => {
    const fit = smartSyncWindow({ sourceStartS: 0, sourceEndS: 10 }, 60);
    expect(fit.holdCount).toBe(RECAP_V3_SMART_SYNC.maxHolds);
    expect(fit.clips[0].padS).toBeGreaterThan(RECAP_V3_SMART_SYNC.maxHoldS);
  });

  it("plays a raw film window at normal speed and trims the tail", () => {
    const plan = buildRecapV3SceneTimingPlan({
      narration: [{ text: "beat", shots: [], blockStartS: 30, blockEndS: 90, audioS: 10 }],
      raw: true,
    });
    expect(plan.groups[0].videoSpeed).toBe(1);
    expect(plan.groups[0].trimS).toBeCloseTo(50, 5);
  });

  it("locks beat lengths to the cumulative frame grid", () => {
    const plan = buildRecapV3SceneTimingPlan({
      narration: [1.01, 1.01, 1.01].map((audioS, i) => ({
        text: "beat", shots: [], blockStartS: i * 2, blockEndS: i * 2 + 2, audioS,
      })),
    });
    expect(plan.finalS * 30).toBeCloseTo(Math.round(3.03 * 30), 6);
  });
});
