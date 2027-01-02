import { describe, expect, it } from "vitest";
import { landOf } from "./ground.js";
import { compileDesign } from "./space-designer.mjs";
import { explain } from "./review-issues";
import { containsXZ, partTop, supportTop } from "./space.js";

const part = (id, kind, name, position, dimensions, extra = {}) => ({ id, kind, name, shape: "box", position, dimensions, yawDeg: 0, parentId: null, ...extra });
const camera = { position: [0, 2, 20], target: [0, 2, 0], fov: 46 };
const hills = [[0, -300], [300, 0], [0, 300], [-300, 0]].map(([x, z], index) => part(`hill-${index}`, "prop", "Green hill", [x, 30, z], [150, 60, 150], { shape: "mass" }));
const roads = [part("street", "ground", "Street", [0, -0.03, 0], [10, 0.1, 60]), part("far", "ground", "Far street", [5, -0.04, 170], [7, 0.1, 140])];
const houses = { name: "Mud-brick house", kind: "wall", shape: "box", dimensions: [9, 6, 8], color: "#AA8855", materialIndex: null, arrangement: "rows", spacing: 6, area: { west: -200, east: 200, north: -200, south: 200 } };
const build = (parts, extra = {}) => compileDesign({ setting: "exterior", bounds: [900, 140, 900], groundColor: "#AA7744", parts, camera, ...extra }, "place", "Place");
const added = space => space.parts.filter(item => item.id.startsWith("ground-base"));
const underfoot = (space, x, z) => supportTop(space, [x, 0, z], ["stand", "blocked"]);

describe("ground under the whole place", () => {
  it("fills in what lies between the roads, and lets the scenery stand there", () => {
    const space = build([...roads, ...hills], { backdrop: [houses] });
    expect(added(space)).toHaveLength(1);
    expect(added(space)[0]).toMatchObject({ dimensions: [900, 0.1, 900], color: 0xaa7744 });
    for (const [x, z] of [[20, 5], [-150, 90], [300, 300]]) expect(underfoot(space, x, z)).toBeCloseTo(-0.01, 1);
    expect(underfoot(space, 0, 0)).toBeCloseTo(0.02);
    for (const road of roads) expect(partTop(road) - partTop(added(space)[0])).toBeGreaterThan(0.01);
    const copies = space.backdrop[0].copies;
    for (const side of [([x]) => x > 80, ([x]) => x < -80, ([, z]) => z > 80, ([, z]) => z < -80]) expect(copies.filter(side).length).toBeGreaterThan(20);
  });

  it("leaves a complete design alone", () => {
    const land = part("land", "ground", "Land", [0, -0.1, 0], [900, 0.2, 900]);
    expect(build([land, ...roads, ...hills]).parts.map(item => item.id)).toEqual(["land", "street", "far", ...hills.map(item => item.id)]);
  });

  it("widens land that ends before the hills", () => {
    const space = build([part("land", "ground", "Meadow", [0, -0.1, 0], [200, 0.2, 200]), ...hills]);
    expect(added(space)).toEqual([]);
    expect(space.parts[0].dimensions).toEqual([900, 0.2, 900]);
  });

  it.each([0, 25, 90])("keeps a river that lies lower and is turned by %i degrees", yawDeg => {
    const river = part("river", "ground", "River", [60, -1.5, 0], [30, 1, 900], { yawDeg, usable: "blocked" });
    const space = build([...roads.slice(0, 1), river, ...hills], { backdrop: [houses] });
    for (const along of [-200, 0, 200]) {
      const turn = yawDeg * Math.PI / 180, [x, z] = [60 + along * Math.sin(turn), along * Math.cos(turn)];
      expect(added(space).some(item => containsXZ(item, [x, 0, z])), `${along}`).toBe(false);
    }
    expect(added(space).length).toBeGreaterThan(1);
    for (const item of added(space)) expect(item.position[1] - item.dimensions[1] / 2).toBeLessThan(-1);
    for (const [x, z] of space.backdrop[0].copies) expect(containsXZ(river, [x, 0, z])).toBe(false);
  });

  it("keeps the valley beside a cliff open", () => {
    const space = build([part("ledge", "ground", "Cliff top", [0, -20, 0], [40, 40, 60]), part("valley", "ground", "Valley floor", [220, -40, 0], [400, 1, 900]), ...hills]);
    expect(added(space).some(item => containsXZ(item, [200, 0, 0]))).toBe(false);
    expect(added(space).some(item => containsXZ(item, [-100, 0, 0]))).toBe(true);
  });

  it("gives a room a floor when only its carpet is listed, and nothing outside", () => {
    const walls = [part("n", "wall", "Wall", [0, 1.5, -5], [12, 3, 0.2]), part("s", "wall", "Wall", [0, 1.5, 5], [12, 3, 0.2]), part("e", "wall", "Wall", [6, 1.5, 0], [0.2, 3, 10]), part("w", "wall", "Wall", [-6, 1.5, 0], [0.2, 3, 10])];
    const space = build([part("carpet", "ground", "Carpet", [0, 0.01, 0], [3, 0.02, 2]), ...walls], { setting: "interior", bounds: [12, 3, 10] });
    expect(added(space)[0]).toMatchObject({ name: "Floor" });
    expect(added(space)[0].dimensions[0]).toBeCloseTo(12.2);
  });

  it("lets scenery stand on both banks", () => {
    const banks = [-1, 1].map(side => part(`bank${side}`, "ground", "Bank", [side * 240, -0.1, 0], [420, 0.2, 900]));
    const space = build([...banks, part("river", "ground", "River", [0, -1, 0], [60, 1, 900], { usable: "blocked" }), ...hills], { backdrop: [houses] });
    expect(added(space)).toEqual([]);
    expect(landOf(space.parts)).toHaveLength(2);
    for (const side of [-1, 1]) expect(space.backdrop[0].copies.some(([x]) => x * side > 60)).toBe(true);
  });

  it("says which planned scenery found no room", () => {
    const space = build([...roads, ...hills], { backdrop: [houses, { ...houses, name: "Fishing boat", area: { west: -20, east: 20, north: -20, south: 20 } }] });
    const [warning] = space.warnings;
    expect(warning).toBe("No room was found for this planned scenery: Fishing boat.");
    expect(explain(warning).title).not.toBe("Note");
  });
});
