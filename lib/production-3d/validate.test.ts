import { describe, expect, it } from "vitest";
import { compileSpace, locationWarnings } from "./space.js";

const part = (kind: string, id: string, position: number[], dimensions: number[], extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const hall = (extra: object[] = [], wall = part("wall", "end", [0, 2, -5], [8, 4, 0.3]), roof = true) => compileSpace({
  setting: "interior", bounds: [10, 8, 10],
  parts: [part("ground", "floor", [0, -0.05, 0], [10, 0.1, 10]), wall, ...(roof ? [
    part("roof", "left", [-2, 4.9, 0], [4.4, 0.1, 10], { rollDeg: 21 }), part("roof", "right", [2, 4.9, 0], [4.4, 0.1, 10], { rollDeg: -21 })] : []), ...extra],
}, "hall", "Hall");
const gable = (space: ReturnType<typeof hall>) => space.parts.find((item) => item.shape === "gable");
const gapWarnings = (space: ReturnType<typeof hall>) => locationWarnings(space).filter((warning: string) => /roof/.test(warning));

describe("wall to roof validation", () => {
  it("closes and reports an end wall that stops at the eaves", () => {
    const space = hall();
    const infill = gable(space)!;
    expect(infill.guessed).toBe(true);
    expect(infill.position[1] - infill.dimensions[1] / 2).toBeCloseTo(4);
    const profile = (infill as unknown as { profile: number[] }).profile;
    expect(profile.indexOf(1)).toBeGreaterThan(12);
    expect(profile.indexOf(1)).toBeLessThan(20);
    expect(gapWarnings(space)).toHaveLength(1);
  });
  it("handles walls whose length runs along local Z", () => {
    const space = hall([], part("wall", "end", [0, 2, -5], [0.3, 4, 8], { yawDeg: 90 }));
    expect(gable(space)?.dimensions[0]).toBe(8);
  });
  it("leaves a marked gable opening open", () => {
    const space = hall([part("opening", "gable-window", [0, 4.8, -5], [6, 1.4, 0.3])]);
    expect(gable(space)).toBeUndefined();
  });
  it("ignores open halls, partitions and exteriors", () => {
    expect(gapWarnings(hall([], undefined, false))).toHaveLength(0);
    expect(gapWarnings(hall([], part("wall", "end", [0, 0.6, -5], [8, 1.2, 0.3])))).toHaveLength(0);
  });
  it("reports but does not close a flat gap", () => {
    const space = hall([part("ceiling", "slab", [0, 5, 0], [10, 0.2, 10])], undefined, false);
    expect(gable(space)).toBeUndefined();
    expect(gapWarnings(space)).toHaveLength(1);
  });
});

it("only flags an opening that a wall substantially fills", () => {
  const opening = part("opening", "bay", [0, 2, 0], [0.3, 2, 10]);
  const warned = (extra: object) => compileSpace({ setting: "exterior", bounds: [10, 8, 10], architectureReview: [], parts: [opening, extra] }, "x", "X").warnings.some((warning: string) => warning.startsWith("Opening"));
  expect(warned(part("wall", "touching", [0, 2, -5], [8, 4, 0.4]))).toBe(false);
  expect(warned(part("wall", "solid", [0, 2, 0], [0.3, 4, 10]))).toBe(true);
});

it("reports parts that project at the wrong size", () => {
  const check = (width: number) => compileSpace({ setting: "exterior", bounds: [10, 5, 10], camera: { position: [0, 1, 5], target: [0, 1, 0], fov: 53.13 }, referenceAspect: 1,
    referenceAnchors: [{ partId: "Seat 1", box: [0.4, 0.4, 0.6, 0.6] }], parts: [part("seat", "Seat 1", [0, 1, 0], [width, 1, 0.02])] }, "x", "X").warnings.filter((warning: string) => warning.startsWith("Scale"));
  expect(check(1)).toHaveLength(0);
  expect(check(0.5)).toHaveLength(1);
});
