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
