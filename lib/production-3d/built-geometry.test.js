import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { builtGeometry, builtRole, isBuilding } from "./built-geometry.js";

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
  ["cart", part("Rear handcart", "prop", "box", [1, 0.6, 1.5])],
  ["cart", part("Ox cart near gate", "prop", "box", [2.4, 1.3, 1.4])],
  ["wheels", part("Left cart wheel assembly", "prop", "box", [1.1, 0.6, 0.6])],
  ["wheels", part("Spare wheel", "prop", "box", [0.8, 0.8, 0.1])],
  ["stall", part("Fruit stall, left", "prop", "box", [3, 0.9, 1])],
  ["stall", part("Spice goods", "prop", "box", [0.8, 0.4, 2])],
  ["booth", part("Vegetable market stall", "prop", "box", [2.4, 2.6, 3.2])],
  ["booth", part("Cloth stall, left", "prop", "box", [3.4, 2.4, 1.6])],
  ["crate", part("Crate near table", "prop", "box", [1, 1, 1])],
  ["basket", part("Reed basket", "prop", "cylinder", [0.6, 0.4, 0.6])],
  ["barrel", part("Oak barrel", "prop", "cylinder", [0.6, 0.9, 0.6])],
];
const parts = cases.map(([, item]) => item);

describe("built display geometry", () => {
  it.each(cases)("draws a %s inside its recorded box", (role, item) => {
    expect(builtRole(item, parts)).toBe(role);
    const geometry = builtGeometry(item, parts).at(-1);
    const vertices = [...geometry.attributes.position.array];
    expect(vertices.every(Number.isFinite)).toBe(true);
    expect([...builtGeometry(item, parts).at(-1).attributes.position.array]).toEqual(vertices);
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

  it("gives a cart wheels of its own only when none are recorded", () => {
    const handcart = { ...part("Handcart", "prop", "box", [1.5, 0.6, 1]), id: "cart" }, wheel = part("Cart wheels", "prop", "box", [0.6, 0.6, 1.1], { parentId: "cart" });
    const size = all => builtGeometry(handcart, all)[0].attributes.position.count;
    expect(size([handcart])).toBeGreaterThan(size([handcart, wheel]) * 2);
  });

  it("leaves structure, thin slabs and unknown objects as primitives", () => {
    for (const item of [
      part("Rear wall", "wall", "box", [8, 3, 0.2]), part("Front steps", "platform", "box", [2, 0.4, 1]),
      part("Post", "pillar", "box", [0.2, 2.4, 0.2]), part("Stone slab seat", "seat", "box", [1.8, 0.15, 0.95]),
      part("Cabinet", "prop", "box", [1, 1, 1]), part("Wall beside window", "wall", "box", [3, 1.6, 0.2]),
      part("Box beside cart", "prop", "box", [1, 1, 1]), part("Horse stall", "prop", "box", [3, 2.4, 3]),
      part("Cart platform", "platform", "box", [2, 0.5, 1]), part("Wheelhouse", "prop", "box", [1, 1, 1]),
      part("Stone basin", "prop", "box", [1, 0.5, 1]), part("Rectangular frame", "wall", "arch", [2, 2, 0.3]),
    ]) expect(builtRole(item, parts)).toBeNull();
  });
});

describe("whole buildings", () => {
  const block = (name, dimensions = [5, 6, 4], extra = {}) => part(name, "wall", "box", dimensions, extra);
  it("gives battlements only to towers whose name asks for them", () => {
    const pieces = name => { const item = block(name, [6, 6, 6]); return builtGeometry(item, [item])[1].attributes.position.count; };
    const plain = pieces("Rough stone wall bastion");
    for (const name of ["Stone tower", "Gate tower"]) expect(pieces(name), name).toBe(plain);
    for (const name of ["Watchtower", "Fort bastion", "City wall tower"]) expect(pieces(name), name).toBeGreaterThan(plain);
  });
  it.each([
    ["building", "Far tiled house"], ["building", "Hillside dacha"], ["building", "Thatched hut, left"], ["building", "Upper granary"], ["building", "Zayat by the road"], ["building", "Timber house"], ["building", "Long wooden house", [5, 6, 9]], ["building", "Temple", [16, 10, 10]],
    ["building", "အိမ်"], ["building", "Rear volume"], ["tower", "Gate tower left"], ["tower", "Roofed watchtower"], ["tower", "Corner bastion"],
    ["battlement", "Crenellated fort wall", [60, 10, 2]], ["battlement", "City wall, right", [2, 8, 40]],
  ])("draws a %s for %s inside its recorded box", (role, name, dimensions) => {
    const item = block(name, dimensions);
    expect(builtRole(item, [item])).toBe(role);
    expect(isBuilding(item, [item])).toBe(true);
    const geometries = builtGeometry(item, [item]), whole = new THREE.Box3();
    expect(geometries[0].type).toBe("BoxGeometry");
    for (const geometry of geometries) { geometry.computeBoundingBox(); whole.union(geometry.boundingBox); }
    const size = whole.getSize(new THREE.Vector3()).toArray();
    size.forEach((value, axis) => expect(value).toBeCloseTo(item.dimensions[axis], 4));
    expect(whole.max.y).toBeCloseTo(item.dimensions[1] / 2, 4);
    expect(geometries.some(geometry => geometry.userData.mark)).toBe(role !== "battlement");
  });

  it("gives timber houses, earth houses, huts and temples different roofs", () => {
    const outline = name => { const item = block(name); return builtGeometry(item, [item])[1].attributes.position.array.join(); };
    expect(new Set(["Timber house", "Mud-brick house", "Thatched hut", "Temple"].map(outline)).size).toBe(4);
  });

  it("leaves real walls, cliffs, monuments and houses with a recorded roof alone", () => {
    for (const item of [block("Shop back wall", [4, 3, 0.25]), block("Garden wall", [30, 3, 1.6]), block("Cliff face"), block("Old monument"), block("Well", [2, 2, 2])]) {
      expect(builtRole(item, [item]), item.name).toBeNull();
    }
    const house = block("Corner house"), roof = { ...part("Roof slope", "roof", "box", [3, 0.2, 5]), position: [1.3, 6.5, 0], rollDeg: -30 };
    const awning = { ...roof, name: "Awning", position: [1.3, 2.5, 1] };
    expect(builtRole(house, [house, roof])).toBeNull();
    expect(builtRole(house, [house, awning])).toBe("building");
  });
});
