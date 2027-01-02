import { describe, expect, it } from "vitest";
import { inTheWay, overviewCamera } from "./look-around.js";

const part = (kind, position, dimensions, yawDeg = 0) => ({ id: kind, kind, position, dimensions, yawDeg });
const middle = [0, 0, 0];

describe("looking around a place", () => {
  it("opens the near side of a room and keeps the far side", () => {
    const near = part("wall", [0, 1.5, 4], [8, 3, 0.2]), far = part("wall", [0, 1.5, -4], [8, 3, 0.2]);
    const side = part("wall", [4, 1.5, 0], [0.2, 3, 8]), turned = part("wall", [4, 1.5, 0], [8, 3, 0.2], 90);
    expect([near, far, side, turned].map(wall => inTheWay(wall, [10, 8, 10], middle))).toEqual([true, false, true, true]);
    expect([near, far, side, turned].some(wall => inTheWay(wall, [2, 1.6, 2], middle))).toBe(false);
  });

  it("lifts the ceiling only for someone above it, and never hides furniture", () => {
    const ceiling = part("ceiling", [0, 3, 0], [8, 0.2, 8]);
    expect(inTheWay(ceiling, [10, 8, 10], middle)).toBe(true);
    expect(inTheWay(ceiling, [2, 1.6, 2], middle)).toBe(false);
    expect(inTheWay(part("seat", [0, 0.4, 2], [1, 0.4, 1]), [0, 8, 10], middle)).toBe(false);
  });

  it("starts above the place, on the side of its front view", () => {
    const analysisCamera = { position: [0, 1.6, 6], target: [0, 1.5, -5], fov: 45 };
    const parts = [part("wall", [0, 1.5, -5], [10, 3, 0.2]), part("wall", [0, 1.5, 5], [10, 3, 0.2])];
    for (const setting of ["interior", "exterior"]) {
      const { position, target } = overviewCamera({ setting, analysisCamera, parts });
      expect(position[1]).toBeGreaterThan(4);
      expect(position[2]).toBeGreaterThan(target[2]);
    }
  });
});
