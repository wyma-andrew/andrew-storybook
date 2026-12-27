import { describe, expect, it } from "vitest";
import { compileSpace } from "./space.js";
import { stageScene } from "./staging.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const people = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const actor = (characterId, partId, placement, extra = {}) => ({ characterId, partId, placement, pose: "stand", facingId: "", ...extra });
const crate = (id, [x, z], [width, depth]) => part(id, "prop", [x, 0.6, z], [width, 1.2, depth]);

/** A wall along z = 0, with the landmark in front of it. The planned spot is to its right, at [1, 0.6]. */
const wall = part("wall", "wall", [0, 1.5, 0], [12, 3, 0.2]);
const doorway = [part("wall-left", "wall", [-2.75, 1.5, 0], [6.5, 3, 0.2]), part("wall-right", "wall", [3.75, 1.5, 0], [4.5, 3, 0.2]),
  part("lintel", "wall", [1, 2.6, 0], [1, 0.8, 0.2]), part("doorway", "opening", [1, 1.1, 0], [1, 2.2, 0.3])];
const SETTINGS = ["exterior", "interior"];
const place = (setting, parts, turn = 0) => {
  const angle = turn * Math.PI / 180;
  return compileSpace({ setting, bounds: [40, 6, 40], camera: { position: [0, 2, 12], target: [0, 1, 0], fov: 45 }, parts: [
    part("ground", "ground", [0, -0.05, 0], [40, 0.1, 40]), part("mark", "prop", [0, 0.5, 0.6], [0.4, 1, 0.4]), ...parts,
  ].map(item => ({ ...item, yawDeg: item.yawDeg + turn, position: [item.position[0] * Math.cos(angle) + item.position[2] * Math.sin(angle), item.position[1], -item.position[0] * Math.sin(angle) + item.position[2] * Math.cos(angle)] })) }, "place", "Place");
};
/** Metres in front of the wall. Negative is behind it. */
const side = ({ position: [x, , z] }, turn = 0) => x * Math.sin(turn * Math.PI / 180) + z * Math.cos(turn * Math.PI / 180);
const stage = (space, ...actors) => stageScene(space, { lighting: "", actors }, people, []);
/** Fills the planned spot, so the nearest free floor is behind the wall. In front of it there is room a little further. */
const crowded = crate("crowded", [2.1, 0.7], [2.8, 1.2]);
/** Leaves no floor in front of the wall. */
const full = crate("full", [0, 10.4], [40, 20]);
/** Leaves only the floor around [1, 0.42] in front of the wall. */
const pocket = [crate("front", [0, 10.75], [40, 20]), crate("left-end", [-9.5, 0.6], [19, 1]), crate("right-end", [11.5, 0.6], [19, 1])];

describe.each(SETTINGS)("a spot that does not fit beside a wall, %s", setting => {
  it.each([0, 40, 115])("stays on the planned side of the wall turned %i°", turn => {
    const { actors: [moved], warnings } = stage(place(setting, [wall, crowded], turn), actor("a", "mark", "right"));
    expect(warnings).not.toEqual([]);
    expect(side(moved, turn)).toBeGreaterThan(0);
  });

  it.each(["kneel", "sit-floor", "lie"])("stays on the planned side for the pose %s", pose => {
    expect(side(stage(place(setting, [wall, crowded]), actor("a", "mark", "right", { pose })).actors[0])).toBeGreaterThan(0);
  });

  it("stays on the planned side when facing someone behind the wall", () => {
    const space = place(setting, [wall, crowded, part("far", "prop", [1, 0.5, -2.5], [0.4, 1, 0.4])]);
    const { actors: [moved, partner] } = stage(space, actor("a", "mark", "right", { facingId: "b" }), actor("b", "far", "left"));
    expect(side(partner)).toBeLessThan(0);
    expect(side(moved)).toBeGreaterThan(0);
  });

  it("is reported when the planned side has no room", () => {
    const { actors: [moved] } = stage(place(setting, [wall, full]), actor("a", "mark", "right"));
    expect(side(moved)).toBeGreaterThan(0);
    expect(moved.unplaced).toContain("mark");
  });

  it("may move through a doorway", () => {
    const { actors: [moved] } = stage(place(setting, [...doorway, full]), actor("a", "mark", "right"));
    expect(side(moved)).toBeLessThan(0.2);
    expect(moved.unplaced).toBeUndefined();
  });

  it("may move past a door that stands in its doorway", () => {
    const leaf = part("leaf", "door", [1, 1.1, 0], [1, 2.2, 0.06], { usable: "blocked" });
    const parts = [...doorway, leaf, full];
    const { actors: [moved] } = stage(place(setting, parts), actor("a", "mark", "right"));
    expect(moved.position[2]).toBeLessThan(0);
    expect(moved.unplaced).toBeUndefined();
  });

  it("does not move over a parapet drawn across an opening", () => {
    const parapet = part("parapet", "wall", [1, 0.5, 0], [1, 1, 0.2]);
    const { actors: [moved] } = stage(place(setting, [...doorway, parapet, full]), actor("a", "mark", "right"));
    expect(side(moved)).toBeGreaterThan(0);
    expect(moved.unplaced).toContain("mark");
  });

  it("does not move through a window", () => {
    const window = [...doorway.map(item => item.id === "doorway" ? { ...item, position: [1, 1.7, 0], dimensions: [1, 1, 0.3] } : item), part("sill", "wall", [1, 0.6, 0], [1, 1.2, 0.2])];
    const { actors: [moved] } = stage(place(setting, [...window, full]), actor("a", "mark", "right"));
    expect(side(moved)).toBeGreaterThan(0);
    expect(moved.unplaced).toContain("mark");
  });
});

describe("other automatic moves", () => {
  it("does not climb over the parapet of a raised floor", () => {
    const space = place("exterior", [part("floor", "platform", [0, 0.35, -5.1], [12, 0.7, 10]), part("parapet", "wall", [0, 1.15, 0], [12, 0.9, 0.2]), full]);
    const { actors: [moved] } = stage(space, actor("a", "mark", "right"));
    expect(side(moved)).toBeGreaterThan(0);
    expect(moved.unplaced).toContain("mark");
  });

  it("keeps a saved position on its side of the wall", () => {
    const { actors: [moved] } = stage(place("exterior", [wall, crowded]), actor("a", "mark", "right", { mark: [1, 0.6] }));
    expect(side(moved)).toBeGreaterThan(0);
  });

  it("does not put someone on the ground behind the wall of the person they face", () => {
    const { actors: [moved, partner] } = stage(place("exterior", [wall, ...pocket]), actor("a", "ground", "on", { facingId: "b" }), actor("b", "mark", "right", { mark: [1, 0.42] }));
    expect(side(partner)).toBeGreaterThan(0);
    expect(side(moved)).toBeGreaterThanOrEqual(0);
    expect(moved.unplaced).toContain("ground");
  });

  it("does not step through a wall to offer a prop", () => {
    const props = [{ id: "cup", name: "Cup", description: "", handheld: { shape: "small", size: 0.12, grip: "one-hand", color: "#cc9933" } }];
    const { actors: [giver], warnings } = stageScene(place("interior", [wall, ...pocket]), { lighting: "", actors: [
      actor("a", "ground", "on", { facingId: "b", mark: [1, -4], held: { propId: "cup", hold: "offer" } }), actor("b", "mark", "right", { mark: [1, 0.42] })] }, people, props);
    expect(giver.position[2]).toBeCloseTo(-4, 5);
    expect(warnings).toContain("A: offered prop is out of reach.");
  });

  it("lets someone arrive outside a doorway they are planned at", () => {
    const { actors: [moved] } = stage(place("exterior", doorway), actor("a", "doorway", "on", { pose: "walk", travel: {} }));
    expect(moved.unplaced).toBeUndefined();
  });

  it("uses the landmark's side when the planned spot is inside the wall", () => {
    const space = place("interior", [wall]);
    space.parts.find(item => item.id === "mark").position[2] = 1;
    const { actors: [moved] } = stage(space, actor("a", "mark", "behind"));
    expect(side(moved)).toBeGreaterThan(0);
    expect(moved.unplaced).toBeUndefined();
  });
});

describe("a planned spot that fits", () => {
  it.each(["left", "right", "in-front"])("is not moved near a wall, %s", placement => {
    const { warnings } = stage(place("exterior", [wall]), actor("a", "mark", placement));
    expect(warnings).toEqual([]);
  });

  it("is kept behind a wall when the plan puts the person there", () => {
    const { actors: [kept], warnings } = stage(place("exterior", [wall]), actor("a", "mark", "behind"));
    expect(kept.position[2]).toBeCloseTo(-0.4, 5);
    expect(warnings).toEqual([]);
  });
});
