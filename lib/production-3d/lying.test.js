import { describe, expect, it } from "vitest";
import { compileSpace } from "./space.js";
import { stageScene } from "./staging.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const field = (...parts) => compileSpace({ setting: "exterior", bounds: [40, 8, 40], camera: { position: [0, 2, 14], target: [0, 1, 0], fov: 42 }, parts: [part("ground", "ground", [0, -0.1, 0], [40, 0.2, 40]), ...parts] }, "field", "Field");
const people = [{ id: "a", name: "Ama" }, { id: "b", name: "Bo" }];
const lying = (characterId, partId, placement, facingId) => ({ characterId, partId, placement, pose: "lie", facingId });
const stage = (space, ...actors) => stageScene(space, { lighting: "", actors }, people, []);

describe("someone lying down", () => {
  const bench = part("bench", "seat", [0, 0.25, 0], [2, 0.5, 0.6]);

  it("is reported when the planned spot puts the body through an object, and is not moved", () => {
    const { actors, warnings } = stage(field(bench), lying("a", "bench", "in-front", "bench"));
    expect(warnings).toContain("Ama: intersects bench.");
    expect(actors[0].position[2]).toBeCloseTo(1.1);
  });

  it("is not reported beside an object", () => {
    const away = part("stone", "prop", [0, 0.3, 12], [0.6, 0.6, 0.6]);
    expect(stage(field(bench, away), lying("a", "bench", "in-front", "stone")).warnings.join()).not.toMatch(/intersects|overlap/);
  });

  it("is reported when two bodies lie through each other", () => {
    const stones = [part("left", "prop", [-1.5, 0.2, 0], [0.4, 0.4, 0.4]), part("right", "prop", [1.5, 0.2, 0], [0.4, 0.4, 0.4])];
    const { warnings } = stage(field(...stones), lying("a", "left", "right", "b"), lying("b", "right", "left", "a"));
    expect(warnings).toContain("Ama and Bo overlap.");
  });
});
