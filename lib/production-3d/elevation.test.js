import { describe, expect, it } from "vitest";
import { continueStaging } from "./continuity.js";
import { explain } from "./review-issues";
import { compileSpace } from "./space.js";
import { stageScene } from "./staging.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const place = (setting, parts) => compileSpace({ setting, bounds: [30, 12, 30], parts: [part("floor", "ground", [0, -0.1, 0], [30, 0.2, 30]), ...parts] }, "place", "Place");
const people = [{ id: "a", name: "A" }, { id: "b", name: "B" }];
const props = [{ id: "jug", name: "Jug", description: "", handheld: { shape: "vessel", size: 0.25, grip: "one-hand", color: "#885533" } }];
const actor = (partId, placement, extra = {}) => ({ characterId: "a", partId, placement, pose: "stand", facingId: "", ...extra });
const stage = (space, ...actors) => stageScene(space, { lighting: "", actors }, people, props);
const SIDES = ["left", "right", "in-front", "behind"];

const hall = place("interior", [
  part("post", "pillar", [5, 1.5, 0], [0.6, 3, 0.6]), part("tall-post", "pillar", [8, 4, 6], [0.6, 8, 0.6]), part("sunken-post", "pillar", [2, 1, 4], [0.5, 4, 0.5]),
  part("gallery", "platform", [5, 3.2, 0], [12, 0.4, 16]), part("rail", "railing", [5, 3.9, 0], [4, 1, 0.1]), part("upper-window", "opening", [5, 5, -7.8], [1, 1, 0.2]),
  part("lamp", "prop", [5, 2.6, 4], [0.3, 0.4, 0.3], { usable: "passable" }), part("bench", "seat", [3, 0.225, -5], [2, 0.45, 0.6], { usable: "sit", frontDeg: 0 }),
]);
const tower = place("exterior", [
  part("deck-1", "platform", [0, 3, 0], [10, 0.3, 10]), part("deck-2", "platform", [0, 6, 0], [10, 0.3, 10]),
  ...[0.01, 3.15, 6.15].map((base, index) => part(`crate-${index}`, "prop", [2, base + 0.4, 2], [0.8, 0.8, 0.8])),
]);
const bridge = place("exterior", [part("deck", "platform", [0, 4, 0], [4, 0.4, 24]), part("rock", "prop", [0, 0.4, 3], [1, 0.8, 1])]);

describe("elevation of a planned placement", () => {
  it.each(["post", "tall-post", "sunken-post"].flatMap(id => SIDES.map(side => [side, id])))("keeps someone %s of %s on the floor it stands on", (side, id) => {
    const [staged] = stage(hall, actor(id, side)).actors;
    expect(staged.position[1]).toBeCloseTo(0);
    expect(staged.unplaced).toBeUndefined();
  });

  it.each([0, 1, 2].flatMap(level => SIDES.map(side => [side, level])))("keeps someone %s of a crate on storey %i of a tower", (side, level) => {
    const [staged] = stage(tower, actor(`crate-${level}`, side)).actors;
    expect(staged.position[1]).toBeCloseTo([0, 3.15, 6.15][level]);
    expect(staged.unplaced).toBeUndefined();
  });

  it("stands under a bridge beside a rock, and on the bridge when planned there", () => {
    expect(stage(bridge, actor("rock", "left")).actors[0].position[1]).toBeCloseTo(0);
    expect(stage(bridge, actor("deck", "on")).actors[0].position[1]).toBeCloseTo(4.2);
  });

  it("keeps placements on an upper storey there", () => {
    expect(stage(hall, actor("gallery", "on")).actors[0].position[1]).toBeCloseTo(3.4);
    expect(stage(hall, actor("rail", "in-front")).actors[0].position[1]).toBeCloseTo(3.4);
    expect(stage(hall, actor("upper-window", "in-front")).actors[0].position[1]).toBeCloseTo(3.4);
  });

  it("stands below something that hangs under an upper storey", () => {
    expect(stage(hall, actor("lamp", "in-front")).actors[0].position[1]).toBeCloseTo(0);
  });

  it("keeps ground placements under a storey that covers the middle of the ground", () => {
    const { actors, warnings } = stage(tower, actor("floor", "on"));
    expect(actors[0].position.map(value => Math.round(value * 100) / 100)).toEqual([0, 0, 0]);
    expect(warnings).toEqual([]);
  });

  it("still steps onto a low dais around a landmark", () => {
    const dais = place("interior", [part("dais", "platform", [0, 0.3, 0], [6, 0.6, 6]), part("column", "pillar", [0, 2, 0], [0.6, 4, 0.6])]);
    expect(stage(dais, actor("column", "left")).actors[0].position[1]).toBeCloseTo(0.6);
  });

  it("rests seated feet and a put-down prop on the floor below an upper storey", () => {
    const seated = stage(hall, actor("bench", "on", { pose: "sit-seat" }));
    expect(seated.actors[0].feetDrop).toBeCloseTo(0.46);
    expect(seated.warnings).toEqual([]);
    const [resting] = stage(hall, actor("post", "left", { held: { propId: "jug", hold: "rest" } })).actors;
    expect(resting.unplaced).toBeUndefined();
    expect(resting.held.position[1]).toBeLessThan(0.5);
  });

  it("leaves a prop on its storey when its owner goes to another one", () => {
    const placed = new Map(), scene = (id, planned) => ({ id, locationId: "place", versionId: "v", shots: [], lighting: "", actors: [planned] });
    const held = { propId: "jug", hold: "rest" };
    const first = scene("1", actor("crate-0", "left", { held }));
    first.actors = continueStaging(tower, first, {}, placed, people, props, []);
    const second = scene("2", actor("crate-1", "right", { held }));
    second.actors = continueStaging(tower, second, { a: "move" }, placed, people, props, [first]);
    const [staged] = stageScene(tower, second, people, props).actors;
    expect(staged.position[1]).toBeCloseTo(3.15);
    expect(staged.held.position[1]).toBeLessThan(0.5);
  });

  it("lets two people use the same spot on different storeys", () => {
    const { actors, warnings } = stage(tower, actor("crate-0", "left"), actor("crate-1", "left", { characterId: "b" }));
    expect(actors.map(item => Math.round(item.position[1] * 100) / 100)).toEqual([0, 3.15]);
    expect(actors[0].position[0]).toBeCloseTo(actors[1].position[0]);
    expect(warnings).toEqual([]);
  });

  it("keeps a saved position and its plan, and corrects only the storey", () => {
    const planned = actor("post", "left", { mark: [3.7, 0.4] }), before = structuredClone(planned);
    const [staged] = stage(hall, planned).actors;
    expect([staged.position[0], staged.position[2]]).toEqual([3.7, 0.4]);
    expect(staged.position[1]).toBeCloseTo(0);
    expect(planned).toEqual(before);
  });
});

describe("a storey that cannot be resolved", () => {
  it("asks for review when only another storey has room beside the landmark", () => {
    const cliff = place("exterior", [part("terrace", "platform", [0, 2, 0], [12, 4, 12]), part("marker", "prop", [0, 0.5, 0], [0.5, 1, 0.5])]);
    const [staged] = stage(cliff, actor("marker", "left")).actors;
    expect(staged.unplaced).toMatch(/^A: /);
  });

  it("asks for review when the side of an upper landmark is past the edge", () => {
    const ledge = place("exterior", [part("ledge", "platform", [0, 4, 0], [1.2, 0.4, 1.2]), part("statue", "prop", [0, 4.7, 0], [1, 1, 1])]);
    const [staged] = stage(ledge, actor("statue", "in-front")).actors;
    expect(staged.unplaced).toMatch(/^A: /);
  });

  it("asks for review when a full upper deck leaves only the ground", () => {
    const full = place("exterior", [part("deck", "platform", [0, 4, 0], [8, 0.4, 8]), part("crates", "prop", [0, 5, 0], [8, 1.6, 8])]);
    const [staged] = stage(full, actor("deck", "on")).actors;
    expect(staged.unplaced).toMatch(/^A: /);
  });

  it("asks for review when offering a prop takes someone to another storey", () => {
    const offer = { held: { propId: "jug", hold: "offer" }, facingId: "b" };
    const { actors } = stage(tower, actor("crate-0", "left", offer), actor("crate-1", "right", { characterId: "b" }));
    expect(actors[0].unplaced).toMatch(/another level/);
    expect(explain(actors[0].unplaced).title).toBe("A");
    expect(explain(actors[0].unplaced).expected).toBe("On the same level as crate-0");
  });
});
