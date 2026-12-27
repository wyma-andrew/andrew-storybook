import { describe, expect, it } from "vitest";
import { continueStaging } from "./continuity.js";
import { compileSpace, containsXZ } from "./space.js";
import { placementAt, stageScene } from "./staging.js";

const SIDES = { left: [-1, 0], right: [1, 0], "in-front": [0, 1], behind: [0, -1] };
const people = [{ id: "a", name: "A" }];
const plan = (partId, placement, extra = {}) => ({ characterId: "a", partId, placement, pose: "stand", facingId: "", ...extra });
const field = (landmark) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], parts: [
  { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [60, 0.1, 60], yawDeg: 0 },
  { id: "mark", name: "Mark", kind: "prop", shape: "box", position: [3, landmark.dimensions[1] / 2, -2], yawDeg: 0, ...landmark },
] }, "field", "Field");
const stage = (space, ...actors) => stageScene(space, { lighting: "", actors }, people, []);

/** Metres from the part's outline, measured without the staging. */
function gap(part, [x, , z]) {
  const yaw = part.yawDeg * Math.PI / 180, dx = x - part.position[0], dz = z - part.position[2];
  const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)), along = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
  const round = part.shape === "cylinder" ? Math.min(part.dimensions[0], part.dimensions[2]) / 2 : 0;
  return Math.hypot(Math.max(0, across - part.dimensions[0] / 2 + round), Math.max(0, along - part.dimensions[2] / 2 + round)) - round;
}

const LANDMARKS = [
  ["long parapet", { kind: "wall", dimensions: [0.3, 1, 22] }], ["wide wall", { kind: "wall", dimensions: [14, 3, 0.4] }], ["railing", { kind: "railing", dimensions: [0.1, 1, 9] }],
  ["bench", { kind: "seat", usable: "sit", dimensions: [2.4, 0.45, 0.6] }], ["deck", { kind: "platform", dimensions: [3, 0.3, 12] }], ["door", { kind: "door", dimensions: [1.6, 2.2, 0.1] }],
  ["crate", { kind: "prop", dimensions: [1, 1, 1] }], ["fallen log", { kind: "prop", shape: "cylinder", dimensions: [7, 0.6, 0.6] }], ["round pillar", { kind: "pillar", shape: "cylinder", dimensions: [1.2, 3, 1.2] }],
];
const TURNS = [0, 90, 180, 270, -90, 30, 45, 135];

describe("a side of a landmark", () => {
  it.each(LANDMARKS)("is 0.8 m from the edge of a %s, whichever way its front faces", (_, landmark) => {
    for (const yawDeg of [0, 35, 90]) for (const turn of TURNS) for (const [side, [x, z]] of Object.entries(SIDES)) {
      const space = field({ ...landmark, yawDeg, frontDeg: yawDeg + turn }), part = space.parts[1];
      const { actors: [actor], warnings } = stage(space, plan("mark", side)), label = `${side}, yaw ${yawDeg}, front ${turn}`;
      expect(gap(part, actor.position), label).toBeCloseTo(0.8, 5);
      expect(actor.unplaced, label).toBeUndefined();
      expect(warnings, label).toEqual([]);
      const front = part.frontDeg * Math.PI / 180, dx = actor.position[0] - part.position[0], dz = actor.position[2] - part.position[2];
      const local = [dx * Math.cos(front) - dz * Math.sin(front), dx * Math.sin(front) + dz * Math.cos(front)];
      expect(local[0] * x + local[1] * z, label).toBeGreaterThan(0);
      expect(local[0] * z - local[1] * x, label).toBeCloseTo(0, 5);
      expect(placementAt(part, actor.position), label).toBe(side);
    }
  });

  it("names the side by the edge that was passed, not by the distance from the middle", () => {
    const { parts: [, part] } = field({ kind: "wall", dimensions: [0.3, 1, 22], frontDeg: 90 });
    expect(placementAt(part, [part.position[0] + 1.2, 0, part.position[2] + 7])).toBe("in-front");
    expect(placementAt(part, [part.position[0] - 1.2, 0, part.position[2] - 7])).toBe("behind");
    expect(placementAt(part, [part.position[0] + 0.1, 0, part.position[2] - 12])).toBe("right");
    expect(placementAt(part, part.position)).toBe("on");
  });

  it("keeps the exact position when the front is the part's own direction", () => {
    for (const frontDeg of [null, 20]) {
      const { actors: [actor] } = stage(field({ dimensions: [2, 1, 1], yawDeg: 20, frontDeg }), plan("mark", "in-front"));
      const angle = 20 * Math.PI / 180;
      expect([actor.position[0], actor.position[2]]).toEqual([3 + 1.3 * Math.sin(angle), -2 + 1.3 * Math.cos(angle)]);
    }
  });

  it("leaves a saved position and the plan alone", () => {
    const space = field({ kind: "wall", dimensions: [0.3, 1, 22], frontDeg: 90 }), saved = structuredClone(space);
    const planned = plan("mark", "in-front", { mark: [4.4, 3] }), before = structuredClone(planned);
    const [actor] = stage(space, planned).actors;
    expect([actor.position[0], actor.position[2]]).toEqual([4.4, 3]);
    expect(planned).toEqual(before);
    expect(space).toEqual(saved);
  });

  it("keeps someone beside a long landmark in the next scene", () => {
    const space = field({ kind: "platform", dimensions: [0.9, 0.3, 14], frontDeg: 90 }), placed = new Map();
    const scene = (id, actor) => ({ id, locationId: "field", versionId: "v", lighting: "", shots: [], actors: [actor] });
    const crate = { ...space.parts[1], id: "crate", name: "Crate", kind: "prop", usable: "blocked", position: [3, 0.8, -2], dimensions: [0.9, 1, 14] };
    space.parts.push(crate);
    continueStaging(space, scene("1", plan("mark", "on", { pose: "walk" })), {}, placed, people, [], []);
    const { placement, mark } = placed.get("a");
    expect(containsXZ(space.parts[1], [mark[0], 0, mark[1]])).toBe(false);
    expect(placement).toBe("in-front");
  });
});
