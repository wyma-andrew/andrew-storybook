import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { naturalGeometry, naturalRole } from "./natural-geometry.js";
import { buildPart } from "./geometry.js";

const part = (id, name, kind, shape, position, dimensions, extra = {}) =>
  ({ id, name, kind, shape, position, dimensions, yawDeg: 0, usable: "blocked", ...extra });
const trunk = part("trunk", "Oak", "tree", "cylinder", [2, 1.5, 1], [1, 3, 1]);
const flare = part("flare", "Trunk base", "tree", "cylinder", [2, 0.3, 1], [1.8, 0.6, 1.8], { parentId: "trunk" });
const root = part("root", "Surface root", "tree", "cylinder", [3.7, 0.12, 1], [0.24, 2.4, 0.24], { parentId: "trunk", yawDeg: 90, pitchDeg: 90 });
const limb = part("limb", "Bough", "tree", "cylinder", [2.9, 3.4, 1], [0.4, 2, 0.4], { parentId: "trunk", rollDeg: -50 });
const rock = part("rock", "Mossy boulder", "prop", "box", [-3, 0.3, 0], [1.4, 0.6, 0.8], { usable: "sit", yawDeg: 20 });
const tree = part("tree", "Young tree", "tree", "canopy-tree", [-6, 2, 0], [3, 4, 3]);
const canopy = part("canopy", "Crown", "tree", "mass", [2, 5, 1], [4, 2, 4], { parentId: "trunk" });
const bush = part("bush", "Shrub", "tree", "mass", [6, 0.6, 0], [2, 1.2, 1.6]);
const hill = part("hill", "Far hill", "prop", "mass", [0, 4, -30], [20, 8, 9]);
const grass = part("grass", "Dry grass", "prop", "stalk-cluster", [5, 0.4, 3], [2, 0.8, 1.4]);
const hanging = part("hanging", "Aerial roots", "tree", "stalk-cluster", [9, 2, 0], [2, 4, 2]);
const parts = [trunk, flare, root, limb, rock, tree, canopy, bush, hill, grass, hanging];

function worldBounds(item) {
  const group = buildPart(item);
  group.updateMatrixWorld(true);
  const box = new THREE.Box3();
  for (const geometry of naturalGeometry(item, parts)) {
    geometry.applyMatrix4(group.matrixWorld).computeBoundingBox();
    box.union(geometry.boundingBox);
  }
  return box;
}

const triangles = geometries => geometries.reduce((sum, { index, attributes }) => sum + (index ?? attributes.position).count / 3, 0);

describe("natural display geometry", () => {
  it("classifies parts without story-specific names", () => {
    expect(parts.map(item => naturalRole(item, parts))).toEqual(["trunk", "flare", "root", "limb", "rock", "canopy-tree", "canopy", "bush", "terrain", "grass", "aerial-roots"]);
    expect(naturalRole({ ...root, name: "Anchor" }, parts)).toBe("root");
  });

  it("keeps worked stone, logs, hanging roots and architecture as primitives", () => {
    for (const name of ["Stone bench", "Carved stone", "Stone lamp", "Rock-cut steps", "Crate"]) expect(naturalRole({ ...rock, name }, parts)).toBeNull();
    expect(naturalRole({ ...rock, kind: "seat" }, parts)).toBeNull();
    expect(naturalRole({ ...root, name: "Fallen log", kind: "prop", parentId: null }, parts)).toBeNull();
    expect(naturalRole({ ...trunk, kind: "pillar" }, parts)).toBeNull();
    expect(naturalRole({ ...hanging, name: "Bamboo clump" }, parts)).toBeNull();
    expect(naturalRole({ ...hill, name: "Cloth bundle" }, parts)).toBeNull();
  });

  it("classifies by meaning whatever primitive the analyzer chose", () => {
    const boxRoot = { ...root, shape: "box", dimensions: [0.3, 0.22, 2.5], pitchDeg: 0 };
    for (const item of [boxRoot, { ...boxRoot, dimensions: [2.5, 0.22, 0.3] }, { ...boxRoot, shape: "mass" }, { ...boxRoot, kind: "prop", parentId: null }, { ...boxRoot, name: "Anchor" }, { ...boxRoot, usable: "stand" }]) {
      expect(naturalRole(item, parts)).toBe("root");
    }
    for (const shape of ["box", "cylinder", "mass"]) {
      expect(naturalRole({ ...rock, shape }, parts)).toBe("rock");
      expect(naturalRole({ ...hill, shape }, parts)).toBe("terrain");
      expect(naturalRole({ ...canopy, shape }, parts)).toBe("canopy");
      expect(naturalRole({ ...bush, shape }, parts)).toBe("bush");
      expect(naturalRole({ ...grass, shape }, parts)).toBe("grass");
    }
    const boxTrunk = { ...trunk, shape: "box" }, family = [boxTrunk, ...parts.slice(1)];
    expect(naturalRole(boxTrunk, family)).toBe("trunk");
    expect(naturalRole({ ...flare, shape: "box" }, family)).toBe("flare");
    expect(naturalRole({ ...limb, shape: "box" }, family)).toBe("limb");
    expect(naturalRole({ ...hanging, shape: "mass" }, parts)).toBe("aerial-roots");
  });

  it("reads the object a name describes, not its position or neighbours", () => {
    for (const name of ["Small pale stone, left verge", "Rock pile base, right", "Flat stone 2", "Stones near the gate", "Pile of stones", "Boulder behind roots", "Rocks among roots", "Rock by the stone wall"]) {
      expect(naturalRole({ ...rock, name }, parts)).toBe("rock");
    }
    for (const name of ["Stone block, left", "Cut stone", "Rock base", "Stone slab beside boulder", "Crate on the rocks", "Stone marker", "Lamp near rocks"]) {
      expect(naturalRole({ ...rock, name }, parts)).toBeNull();
    }
    expect(naturalRole({ ...bush, name: "Hillside shrubs", kind: "prop" }, parts)).toBe("bush");
    expect(naturalRole({ ...hill, name: "Scrub-covered hill" }, parts)).toBe("terrain");
  });

  it("keeps the recorded surface of a root or box that holds a person", () => {
    for (const name of ["Surface root", "Hedge"]) {
      expect(naturalRole({ ...root, name, shape: "box", dimensions: [0.5, 0.4, 2.5], pitchDeg: 0, usable: "sit" }, parts)).toBeNull();
    }
  });

  it("joins limbs and crowns in a tree with many limbs", () => {
    const limbs = Array.from({ length: 5 }, (_, index) => ({ ...limb, id: `limb-${index}`, dimensions: [0.4 - index * 0.05, 2, 0.4 - index * 0.05] }));
    const family = [trunk, ...limbs, canopy];
    for (const item of family) expect(naturalGeometry(item, family).every(({ attributes }) => attributes.position.array.every(Number.isFinite))).toBe(true);
  });

  it("draws a box root like the same cylinder root", () => {
    const box = worldBounds({ ...root, shape: "box", dimensions: [0.24, 0.24, 2.4], pitchDeg: 0 });
    const cylinder = worldBounds(root);
    for (const edge of ["min", "max"]) box[edge].toArray().forEach((value, axis) => expect(value).toBeCloseTo(cylinder[edge].getComponent(axis), 5));
  });

  it("returns the same finite mesh every time", () => {
    for (const item of parts) {
      const vertices = () => naturalGeometry(item, parts).flatMap(geometry => [...geometry.attributes.position.array]);
      expect(vertices()).toEqual(vertices());
      expect(vertices().every(Number.isFinite)).toBe(true);
    }
  });

  it("keeps a rock's recorded size and a level top where someone may sit", () => {
    const [geometry] = naturalGeometry(rock, parts);
    geometry.computeBoundingBox();
    geometry.boundingBox.getSize(new THREE.Vector3()).toArray().forEach((size, axis) => expect(size).toBeCloseTo(rock.dimensions[axis], 5));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
    for (const [x, z] of [[0, 0], [0.25, 0], [-0.25, 0], [0, 0.15], [0, -0.15]]) {
      const [hit] = new THREE.Raycaster(new THREE.Vector3(x, 2, z), new THREE.Vector3(0, -1, 0)).intersectObject(mesh);
      expect(hit.point.y).toBeCloseTo(0.3, 5);
    }
  });

  it("joins roots to the trunk and buries their tips", () => {
    const box = worldBounds(root);
    expect(box.min.x).toBeLessThan(2.5);
    expect(box.max.x).toBeCloseTo(4.9, 0);
    expect(box.min.y).toBeLessThan(0);
    expect(box.max.y).toBeLessThan(flare.dimensions[1]);
    const alone = naturalGeometry({ ...root, parentId: null, position: [20, 0.12, 0] }, parts);
    expect(alone.length).toBeGreaterThan(0);
  });

  it("starts limbs inside the trunk and keeps the trunk within its recorded width", () => {
    expect(worldBounds(limb).min.x).toBeLessThan(2.3);
    const size = worldBounds(trunk).getSize(new THREE.Vector3());
    expect(size.x).toBeLessThanOrEqual(1.0001);
    expect(size.y).toBeCloseTo(3, 5);
  });

  it("keeps vegetation and terrain inside their recorded envelope with a small mesh", () => {
    for (const item of [canopy, bush, hill, grass, hanging, tree]) {
      const box = new THREE.Box3(), geometries = naturalGeometry(item, parts);
      const foliage = item === tree ? geometries.at(-1) : geometries[0];
      foliage.computeBoundingBox();
      box.copy(foliage.boundingBox);
      item.dimensions.forEach((size, axis) => expect(box.max.getComponent(axis)).toBeLessThanOrEqual(size / 2 + 1e-4));
      expect(box.min.y).toBeGreaterThanOrEqual(-item.dimensions[1] * 0.63);
      expect(triangles(geometries)).toBeLessThan(6000);
    }
  });
});
