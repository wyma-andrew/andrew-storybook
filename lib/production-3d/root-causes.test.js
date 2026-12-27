import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { seenPixels } from "./camera-search.js";
import { buildDisplayPart } from "./display-part.js";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";
import { visibleObject } from "./visibility.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const place = (gap, extra = []) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], camera: { position: [0, 2, 14], target: [0, 1, 0], fov: 42 },
  parts: [part("ground", "ground", [0, -0.1, 0], [60, 0.2, 60]), part("near", "platform", [-gap / 2, 0.01, 0], [2, 0.02, 2]), part("far", "platform", [gap / 2, 0.01, 0], [2, 0.02, 2]), ...extra] }, "place", "Place");
const people = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const props = [{ id: "lamp", name: "Lamp", description: "", handheld: { shape: "small", size: 0.12, grip: "one-hand", color: "#cc9933" } }];
const scene = held => ({ lighting: "", actors: [
  { characterId: "a", partId: "near", placement: "on", pose: "stand", facingId: "b", ...(held && { held: { propId: "lamp", hold: "carry" } }) },
  { characterId: "b", partId: "far", placement: "on", pose: "stand", facingId: "a" }] });
const shot = extra => ({ type: "wide", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, cameraRules: 2, ...extra });

function look(gap, given, held = false, extra = []) {
  const space = place(gap, extra), result = resolveShot(space, scene(held), shot(given), people, props);
  const camera = new THREE.PerspectiveCamera(result.camera.fov, 16 / 9, 0.05, 200);
  camera.position.set(...result.camera.position); camera.lookAt(...result.camera.target); camera.updateMatrixWorld();
  const roots = result.actors.map(actor => { const root = buildActor(actor); root.updateMatrixWorld(true); return root; });
  const scenery = space.parts.map(item => { const root = buildDisplayPart(item, space.parts); root.updateMatrixWorld(true); return root; });
  const meshes = (root, names) => { const list = []; root.traverse(mesh => { if (mesh.isMesh && names.includes(mesh.name)) list.push(mesh); }); return list; };
  const count = (index, names) => { const own = meshes(roots[index], names); return seenPixels(own, [...scenery, ...roots.filter((_, at) => at !== index), ...meshes(roots[index], ["torso", "hips", "arms", "hands", "head", "nose"]).filter(mesh => !own.includes(mesh))], camera); };
  return { ...result, height: index => projectBounds(actorBounds(roots[index]).body, camera).height, headShare: index => count(index, ["head", "nose"]).pixels / 57600, prop: count(0, ["held"]) };
}

describe("a wide shot of people who stand apart", () => {
  it.each([8, 12, 14])("shows both people and the carried prop at %i m", gap => {
    const view = look(gap, {}, true);
    expect(Math.min(view.height(0), view.height(1))).toBeGreaterThan(0.1);
    expect(visibleObject(view.prop)).toBe(true);
  });
});

describe("a tree crown above the people", () => {
  it("does not count as hiding who stands below it", () => {
    const crown = part("crown", "tree", [0, 6, 0], [16, 3, 8], { shape: "mass", name: "Tree canopy", usable: "passable" });
    const view = look(12, {}, true, [crown]);
    expect(Math.min(view.height(0), view.height(1))).toBeGreaterThan(0.1);
    expect(visibleObject(view.prop)).toBe(true);
    expect(view.camera.warnings.filter(text => text.includes("obstructed"))).toEqual([]);
  });
});

describe("an over-shoulder shot", () => {
  const given = { type: "over-shoulder", focusId: "b", shoulderId: "a" };
  it.each([8, 12, 14])("keeps the foreground head smaller than 15% of the frame at %i m", gap => expect(look(gap, given).headShare(0)).toBeLessThan(0.15));
  it("still shows both people at talking distance", () => { const view = look(1.6, given); expect(view.headShare(0)).toBeGreaterThan(0.01); expect(view.headShare(0)).toBeLessThan(0.15); });
});

describe("what a camera change must keep", () => {
  it("draws a camera set by a person as set", () => { const view = look(12, { yaw: 40, height: 0.5, distance: 1.2 }, true); expect(view.camera.position.map(value => Number(value.toFixed(3)))).toMatchSnapshot(); });
  it("keeps a camera side chosen by an approved repair", () => {
    const view = look(12, { view: "high" }, true), plain = look(12, {}, true);
    expect(view.camera.position).not.toEqual(plain.camera.position);
    expect(view.camera.position.map(value => Number(value.toFixed(3)))).toMatchSnapshot();
  });
  it("keeps the frame of people who stand together", () => { const view = look(2, {}); expect(view.camera.position.map(value => Number(value.toFixed(3)))).toMatchSnapshot(); });
  it.each([["wide", { focusId: "a" }], ["over-shoulder", { focusId: "b", shoulderId: "a" }]])("keeps the frame of a %s shot saved before the new rules", (type, extra) => {
    const saved = look(14, { type, ...extra, cameraRules: undefined }, true), current = look(14, { type, ...extra }, true);
    expect(saved.camera.position).not.toEqual(current.camera.position);
    expect(saved.camera.position.map(value => Number(value.toFixed(3)))).toMatchSnapshot();
  });
});
