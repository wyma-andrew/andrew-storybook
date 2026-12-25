import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { builtGeometry, builtRole } from "./built-geometry.js";

const part = (name, kind, shape, dimensions, extra = {}) =>
  ({ id: name, name, kind, shape, dimensions, position: [0, dimensions[1] / 2, 0], yawDeg: 0, usable: "blocked", ...extra });
const seat = part("Throne seat", "seat", "box", [1.6, 0.5, 0.9], { usable: "sit" });
const cases = [
  ["seat", seat],
  ["seat-back", part("Throne back", "seat", "box", [1.2, 1.3, 0.2], { parentId: seat.id })],
  ["legged", part("Footstool", "prop", "box", [0.7, 0.24, 0.4])],
  ["legged", part("Stone bench", "seat", "box", [0.5, 0.45, 1.5], { usable: "sit" })],
  ["door", part("Hut doorway", "door", "box", [0.1, 2, 0.9])],
  ["lattice", part("Jali screen", "wall", "box", [3, 1.6, 0.2])],
  ["arch", part("Wall niche", "prop", "arch", [2.2, 3.2, 0.3])],
  ["canopy", part("Throne canopy", "prop", "box", [2, 0.8, 1.4])],
  ["parasol", part("Parasol canopy", "prop", "cylinder", [1.7, 0.6, 1.7])],
  ["vessel", part("Bronze urn", "prop", "cylinder", [0.4, 0.5, 0.4])],
  ["vessel", part("Clay pot, left", "prop", "box", [0.4, 0.5, 0.4])],
  ["parasol", part("Parasol", "prop", "box", [1.7, 0.6, 1.7])],
  ["door", part("Wooden door", "prop", "box", [0.9, 2, 0.1])],
  ["vessel", part("Water basin", "prop", "cylinder", [0.7, 0.3, 0.7])],
];
const parts = cases.map(([, item]) => item);

describe("built display geometry", () => {
  it.each(cases)("draws a %s inside its recorded box", (role, item) => {
    expect(builtRole(item, parts)).toBe(role);
    const [geometry] = builtGeometry(item, parts);
    const vertices = [...geometry.attributes.position.array];
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect([...builtGeometry(item, parts)[0].attributes.position.array]).toEqual(vertices);
    geometry.computeBoundingBox();
    const size = geometry.boundingBox.getSize(new THREE.Vector3()).toArray();
    size.forEach((value, axis) => expect(value).toBeCloseTo(item.dimensions[axis], 1));
    size.forEach((value, axis) => expect(value).toBeLessThanOrEqual(item.dimensions[axis] + 1e-4));
    expect(geometry.boundingBox.max.y).toBeCloseTo(item.dimensions[1] / 2, 5);
    expect(vertices.length / 9).toBeLessThan(1500);
  });

  it("keeps the whole sitting surface level", () => {
    for (const item of parts.filter(({ usable }) => usable === "sit")) {
      const mesh = new THREE.Mesh(builtGeometry(item, parts)[0]);
      const [width, height, depth] = item.dimensions;
      for (const x of [-0.48, 0, 0.48]) for (const z of [-0.48, 0, 0.48]) {
        const [hit] = new THREE.Raycaster(new THREE.Vector3(x * width, 3, z * depth), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
        expect(hit.point.y).toBeCloseTo(height / 2, 5);
      }
    }
  });

  it("leaves structure, thin slabs and unknown objects as primitives", () => {
    for (const item of [
      part("Rear wall", "wall", "box", [8, 3, 0.2]), part("Front steps", "platform", "box", [2, 0.4, 1]),
      part("Post", "pillar", "box", [0.2, 2.4, 0.2]), part("Stone slab seat", "seat", "box", [1.8, 0.15, 0.95]),
      part("Crate", "prop", "box", [1, 1, 1]), part("Wall beside window", "wall", "box", [3, 1.6, 0.2]),
      part("Crate near table", "prop", "box", [1, 1, 1]), part("Stone basin", "prop", "box", [1, 0.5, 1]), part("Rectangular frame", "wall", "arch", [2, 2, 0.3]),
    ]) expect(builtRole(item, parts)).toBeNull();
  });
});
