import { describe, expect, it } from "vitest";
import { compileSpace } from "./space.js";
import { resolveShot } from "./shot.js";
import { mergeScenes, productionFrom } from "./model";
import { EMPTY_BLOCKING_STATE } from "../3d-blocking-project";

describe("generic 3D production", () => {
  const space = compileSpace({ setting: "exterior", bounds: [12, 6, 12], parts: [] }, "grove", "Grove");
  it("supplies a guessed ground and supports character-free shots", () => {
    expect(space.parts[0].guessed).toBe(true);
    const result = resolveShot(space, { actors: [] }, { type: "wide", yaw: 0, height: 0, distance: 1, fov: 0 }, []);
    expect(result.actors).toHaveLength(0);
    expect(result.camera.position.every(Number.isFinite)).toBe(true);
  });
  it("pins every generated scene to the approved version", () => {
    const production = productionFrom(EMPTY_BLOCKING_STATE);
    production.locations = [{ id: "grove", name: "Grove", description: "Trees", references: [], versions: [{ id: "v1", space, references: [] }] }];
    const result = mergeScenes({ scenes: [{ locationId: "grove", action: "A clearing", dialogue: "", lighting: "", actors: [], shots: [{ action: "Establish the clearing", type: "wide", focusId: "", shoulderId: "" }] }] }, production);
    production.locations[0].versions.push({ id: "v2", space, references: [] });
    expect(result[0].versionId).toBe("v1");
    expect(result[0].shots[0].master).toBe(false);
  });
  it("falls back to standing for unknown poses and resolves camera geometry", () => {
    const result = resolveShot(space, { actors: [{ characterId: "c", partId: "ground", pose: "unknown", placement: "on", facingId: "" }] }, { type: "medium", focusId: "c", yaw: 30, height: 0, distance: 1, fov: 0 }, [{ id: "c", name: "Traveler" }]);
    expect(result.actors[0].pose).toBe("stand");
    expect(result.warnings.some((warning: string) => warning.includes("using stand"))).toBe(true);
    expect(result.camera.position.every(Number.isFinite)).toBe(true);
  });
});

describe("deterministic staging and framing", () => {
  const space = compileSpace({ setting: "interior", bounds: [16, 6, 20], parts: [
    { id: "floor", name: "Floor", kind: "ground", shape: "box", position: [0, -0.05, -15], dimensions: [16, 0.1, 20], yawDeg: 0 },
    { id: "seat", name: "Seat", kind: "seat", shape: "box", position: [0, 0.25, -21], dimensions: [1, 0.5, 1], yawDeg: 0, frontDeg: 0 },
  ] }, "room", "Room");
  const characters = [{ id: "a", name: "Speaker" }, { id: "b", name: "Visitor" }];
  const actors = [
    { characterId: "a", partId: "seat", pose: "sit-seat", placement: "on", facingId: "b" },
    { characterId: "b", partId: "floor", pose: "stand", placement: "in-front", facingId: "a" },
  ];
  const shot = { type: "close-up", focusId: "a", shoulderId: "b", yaw: 0, height: 0, distance: 1, fov: 0 };

  it("repairs an unsupported floor-edge placement without moving the seat", () => {
    const result = resolveShot(space, { actors }, shot, characters);
    const [speaker, visitor] = result.actors;
    expect(speaker.position).toEqual([0, 0.5, -21]);
    expect(visitor.position[1]).toBe(0);
    expect(Math.hypot(visitor.position[0] - speaker.position[0], visitor.position[2] - speaker.position[2])).toBeLessThan(5);
    expect(result.warnings.some((warning: string) => warning.includes("adjusted"))).toBe(true);
    expect(result.camera.framing?.heads[0].visible).toBe(true);
    expect(result.camera.framing?.heads[0].headroom).toBeGreaterThan(0.04);
    expect(result.camera.position[2]).toBeLessThan(-5);
  });

  it("keeps standing and walking heads within medium and close-up framing", () => {
    for (const pose of ["stand", "walk"]) {
      const scene = { actors: [{ characterId: "a", partId: "floor", placement: "on", facingId: "", pose }] };
      for (const type of ["medium", "close-up"]) {
        const result = resolveShot(space, scene, { ...shot, type }, characters);
        expect(result.camera.framing?.heads[0].visible).toBe(true);
        expect(result.camera.framing?.heads[0].headroom).toBeGreaterThan(0.04);
        expect(result.camera.framing?.regionHeight).toBeGreaterThan(0.6);
      }
    }
  });

  it("keeps automatic reverse dialogue coverage on the same side of the axis", () => {
    const a = resolveShot(space, { actors }, shot, characters);
    const b = resolveShot(space, { actors }, { ...shot, focusId: "b", shoulderId: "a" }, characters);
    expect(a.camera.position[0] * b.camera.position[0]).toBeGreaterThan(0);
    expect(b.camera.framing?.heads[0].visible).toBe(true);
  });
});

describe("semantic staging and occlusion", () => {
  const ground = { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, -10], dimensions: [40, 0.1, 60], yawDeg: 0 };
  const rock = { id: "rock", name: "Flat rock", kind: "prop", shape: "box", usable: "sit", position: [0, 0.2, 0], dimensions: [1, 0.4, 0.6], yawDeg: 0 };
  const reeds = { id: "reeds", name: "Reeds", kind: "prop", shape: "stalk-cluster", usable: "passable", position: [0, 0.4, 1.6], dimensions: [1, 0.8, 1.6], yawDeg: 0 };
  const compile = (parts: object[]) => compileSpace({ setting: "exterior", bounds: [40, 8, 40], parts, camera: { position: [0, 1.6, 9], target: [0, 1, 0], fov: 45 } }, "yard", "Yard");
  const characters = [{ id: "a", name: "Elder" }, { id: "b", name: "Helper" }];
  const shot = { type: "medium", focusId: "b", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0 };
  const elder = { characterId: "a", partId: "rock", pose: "sit-seat", placement: "on", facingId: "b" };
  const helper = { characterId: "b", partId: "rock", pose: "kneel", placement: "in-front", facingId: "a" };
  const gap = ([a, b]: { position: number[] }[]) => Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]);
  const stage = (parts: object[], actors: object[], options = shot) => resolveShot(compile(parts), { actors }, options, characters);

  it("seats an actor on any level sittable surface but not on a mound", () => {
    const seated = stage([ground, rock], [elder]).actors[0];
    expect(seated.pose).toBe("sit-seat");
    expect(seated.position[1]).toBeCloseTo(0.4);
    expect(stage([ground, { ...rock, shape: "mass" }], [elder]).actors[0].pose).toBe("sit-floor");
  });

  it("moves a stationary actor out of vegetation without leaving contact range", () => {
    const open = stage([ground, rock], [elder, helper]);
    const planted = stage([ground, rock, reeds], [elder, helper]);
    expect(planted.actors[1].position).not.toEqual(open.actors[1].position);
    expect(Math.abs(planted.actors[1].position[0])).toBeGreaterThan(0.85);
    expect(gap(planted.actors)).toBeLessThan(gap(open.actors) + 0.65);
    expect(planted.warnings).toContain("Helper: moved clear of vegetation.");
  });

  it("keeps walkers and actors anchored to the vegetation in place", () => {
    const walker = { ...helper, pose: "walk" };
    expect(stage([ground, rock, reeds], [elder, walker]).actors[1].position).toEqual(stage([ground, rock], [elder, walker]).actors[1].position);
    const hiding = { characterId: "b", partId: "reeds", pose: "stand", placement: "on", facingId: "" };
    expect(stage([ground, reeds], [hiding]).actors[0].position).toEqual([0, 0, 1.6]);
  });

  it("keeps the dialogue distance when actors use different anchors", () => {
    const wall = { id: "wall", name: "Wall", kind: "wall", shape: "box", position: [0, 1, 1.2], dimensions: [3, 2, 0.6], yawDeg: 0 };
    const speaker = { characterId: "b", partId: "wall", pose: "stand", placement: "on", facingId: "a" };
    expect(gap(stage([ground, rock, wall], [elder, speaker]).actors)).toBeGreaterThanOrEqual(2.39);
  });

  it("ignores a facing target underfoot and still faces a separate surface", () => {
    const pad = { id: "pad", name: "Pad", kind: "platform", shape: "box", position: [5, 0.05, 0], dimensions: [2, 0.1, 2], yawDeg: 0 };
    const mover = { characterId: "b", partId: "pad", pose: "walk", placement: "on", facingId: "ground" };
    expect(stage([ground, pad], [mover]).actors[0].rotationY).toBe(0);
    const toward = { ...mover, partId: "ground", placement: "on", facingId: "pad" };
    const actor = stage([ground, pad], [toward]).actors[0];
    expect(actor.rotationY).toBeCloseTo(Math.atan2(5 - actor.position[0], -actor.position[2]));
  });

  it("rejects a camera angle whose foreground hides the body and hands", () => {
    const standing = { characterId: "b", partId: "ground", pose: "stand", placement: "on", facingId: "" };
    const at = stage([ground], [standing]);
    const [x, , z] = at.actors[0].position;
    const [cx, , cz] = at.camera.position;
    const screen = { id: "screen", name: "Hedge", kind: "prop", shape: "box", position: [x + (cx - x) * 0.6, 0.6, z + (cz - z) * 0.6], dimensions: [0.6, 1.2, 0.6], yawDeg: 0 };
    const moved = stage([ground, screen], [standing]);
    expect(moved.camera.position).not.toEqual(at.camera.position);
    expect(moved.warnings.filter((warning: string) => warning.includes("obstructed"))).toEqual([]);
    const fixed = stage([ground, screen], [standing], { ...shot, yaw: Math.atan2(cx - x, cz - z) * 180 / Math.PI });
    expect(fixed.warnings.some((warning: string) => /body obstructed|hands obstructed/.test(warning))).toBe(true);
  });

  it("frames the focus object in actorless shots and keeps the reference view otherwise", () => {
    const tree = { id: "tree", name: "Tree", kind: "tree", shape: "cylinder", position: [4, 1.5, -3], dimensions: [1, 3, 1], yawDeg: 0 };
    const view = (type: string, focusId: string) => stage([ground, tree], [], { ...shot, type, focusId }).camera;
    const reference = view("wide", "tree");
    expect(reference.position).toEqual([0, 1.6, 9]);
    expect(view("medium", "ground")).toEqual(reference);
    expect(view("medium", "").position).toEqual(reference.position);
    expect(view("medium", "tree").target).toEqual([4, 1.5, -3]);
    const distance = (camera: { position: number[] }) => Math.hypot(camera.position[0] - 4, camera.position[2] + 3);
    expect(distance(view("close-up", "tree"))).toBeLessThan(distance(view("medium", "tree")));
  });
});
