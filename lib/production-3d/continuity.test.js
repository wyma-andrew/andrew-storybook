import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { handConflicts, planWarnings, validLighting } from "./continuity.js";
import { actorBounds, buildActor, buildPart, projectBounds } from "./geometry.js";
import { restSize } from "./pose-contacts.js";
import { HANDS_RULE, LANGUAGE_RULE, LOCATION_RULE, mergeScenes, planContext, sceneSchema } from "./model";
import { missingCharacters, needsReview, reviewReasons, shotAttachments, shotPrompt, shotStatus, unreferencedCharacters } from "./prompts.js";
import { unseenReasons } from "./render.js";
import { semanticColorsForShot } from "./semantic-colors";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";

const space = compileSpace({ setting: "exterior", bounds: [60, 6, 60], appearanceSummary: "Grey stone yard. Cool morning light with long shadows.", parts: [
  { id: "field", name: "Field", kind: "ground", shape: "box", position: [0, -0.05, -20], dimensions: [60, 0.1, 60], yawDeg: 0 },
  { id: "lane", name: "Lane", kind: "ground", shape: "box", position: [4, -0.04, 3], dimensions: [2, 0.1, 4], yawDeg: 0 },
  { id: "bench", name: "Bench", kind: "seat", shape: "box", usable: "sit", position: [-4, 0.25, 2], dimensions: [1.8, 0.5, 1], yawDeg: 0, frontDeg: 0 },
] }, "yard", "Yard");
const characters = [{ id: "a", name: "Courier" }, { id: "b", name: "Keeper" }];
const props = [
  { id: "crate", name: "Crate", description: "", handheld: { shape: "flat", size: 0.4, grip: "two-hands", color: "" } },
  { id: "torch", name: "Torch", description: "", handheld: { shape: "rod", size: 1, grip: "one-hand", color: "" } },
  { id: "coin", name: "Coin", description: "", handheld: { shape: "small", size: 0.05, grip: "one-hand", color: "" } },
  { id: "jug", name: "Jug", description: "", handheld: { shape: "vessel", size: 0.3, grip: "two-hands", color: "" } },
];
const location = id => ({ id, name: id, description: "", references: [], versions: [{ id: `${id}-v1`, references: [], space }] });
const production = { characters, props, locations: [location("yard"), location("dock")], scenes: [] };
const actor = (characterId, partId, extra = {}) => ({ characterId, partId, pose: "stand", placement: "on", facingId: characterId === "a" ? "b" : "a", ...extra });
const scene = (actors, extra = {}) => ({ locationId: "yard", action: "Waits", dialogue: "", lighting: "", actors, shots: [{ action: "Waits", type: "medium", focusId: "a", shoulderId: "", unshown: [] }], ...extra });
const plan = (...scenes) => mergeScenes({ scenes }, production);
const staged = item => resolveShot(space, item, item.shots[0], characters, props);
const position = (item, id) => staged(item).actors[item.actors.findIndex(entry => entry.characterId === id)].position.map(value => Number(value.toFixed(6)));
const gap = (item) => { const [p, q] = [position(item, "a"), position(item, "b")]; return Math.hypot(p[0] - q[0], p[2] - q[2]); };

describe("staging continuity", () => {
  it("keeps actors in place when only the anchor or pose changes", () => {
    const [first, second, third] = plan(
      scene([actor("a", "lane"), actor("b", "lane", { pose: "sit-floor" })]),
      scene([actor("a", "field", { pose: "kneel" }), actor("b", "field", { pose: "sit-floor" })]),
      scene([actor("a", "field", { movement: "stay" })]),
    );
    for (const id of ["a", "b"]) expect(position(second, id)).toEqual(position(first, id));
    expect(position(third, "a")).toEqual(position(first, "a"));
    expect(second.actors[0]).toMatchObject({ partId: "lane", pose: "kneel" });
    expect(second.actors[0]).not.toHaveProperty("movement");
  });

  it("relocates only for a planned move, a walk, a seat or a new location", () => {
    const from = scene([actor("a", "lane")]);
    const moved = [{ movement: "move" }, { pose: "walk" }].map(extra => plan(from, scene([actor("a", "field", extra)]))[1]);
    for (const item of moved) expect(item.actors[0]).toMatchObject({ partId: "field" });
    for (const item of [...moved, plan(from, scene([actor("a", "field")], { locationId: "dock" }))[1], plan(from, scene([actor("a", "bench", { pose: "sit-seat" })]))[1]]) expect(item.actors[0]).not.toHaveProperty("mark");
    expect(plan(from, scene([actor("a", "bench", { pose: "sit-seat" })]))[1].actors[0].partId).toBe("bench");
    const arrived = plan(scene([actor("a", "field", { pose: "walk" })]), scene([actor("a", "lane")]));
    expect(arrived[1].actors[0].partId).toBe("lane");
    const seated = plan(scene([actor("b", "bench", { pose: "sit-cross-legged" })]), scene([actor("b", "field", { pose: "sit-cross-legged" })]));
    expect(position(seated[1], "b")).toEqual(position(seated[0], "b"));
  });

  it("does not let a newcomer displace an actor who stays", () => {
    const [first, second] = plan(scene([actor("b", "field")]), scene([actor("a", "field"), actor("b", "field")]));
    expect(position(second, "b")).toEqual(position(first, "b"));
    expect(gap(second)).toBeGreaterThanOrEqual(0.75);
  });

  it("closes the distance for an offer without moving the recipient", () => {
    const [first, second] = plan(
      scene([actor("a", "lane", { held: { propId: "jug", hold: "carry" } }), actor("b", "field", { pose: "sit-floor" })]),
      scene([actor("a", "lane", { pose: "kneel", held: { propId: "jug", hold: "offer" } }), actor("b", "field", { pose: "sit-floor" })]),
    );
    expect(gap(first)).toBeGreaterThan(1.45);
    expect(gap(second)).toBeLessThanOrEqual(1.45);
    expect(position(second, "b")).toEqual(position(first, "b"));
    expect(staged(second).warnings).toContain("Courier: moved within reach to offer the prop.");
  });
});

describe("handheld prop focus", () => {
  const shot = { type: "close-up", focusId: "", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0 };
  it("frames any held prop from its resolved geometry", () => {
    for (const prop of props) for (const hold of ["carry", "offer"]) {
      const item = { actors: [actor("b", "lane"), actor("a", "lane", { held: { propId: prop.id, hold } })] };
      const result = resolveShot(space, item, { ...shot, focusId: prop.id }, characters, props);
      const points = actorBounds(buildActor(result.actors[1])).held;
      const camera = new THREE.PerspectiveCamera(result.camera.fov, 16 / 9, 0.05, 200);
      camera.position.set(...result.camera.position);
      camera.lookAt(...result.camera.target);
      camera.updateMatrixWorld();
      expect(projectBounds(points, camera).inside, `${prop.name} ${hold}`).toBe(true);
      expect(result.camera.warnings, `${prop.name} ${hold}`).toEqual([]);
      const holder = resolveShot(space, item, { ...shot, focusId: "a" }, characters, props);
      expect(holder.camera.target).not.toEqual(result.camera.target);
      expect(holder.camera.framing.heads[0]).toMatchObject({ name: "Courier", visible: true });
    }
  });
  it("reports a focus prop that nobody holds", () => {
    const result = resolveShot(space, { actors: [actor("a", "lane")] }, { ...shot, focusId: "jug" }, characters, props);
    expect(result.warnings).toContain('Focus prop "Jug" is not held in this scene; framing Courier instead.');
  });
});

describe("plan review", () => {
  const review = scenes => { const before = JSON.stringify(scenes); const result = planWarnings({ scenes, characters, props }, scenes.at(-1), scenes.at(-1).shots[0]); expect(JSON.stringify(scenes)).toBe(before); return result; };
  const holding = (id, propId, hold = "carry", extra = {}) => actor(id, "lane", { held: { propId, hold }, ...extra });
  it("compares the hands an action needs with the grip", () => {
    const needs = (propId, freeHands) => review(plan(scene([holding("a", propId, "carry", { freeHands })]))).length;
    expect([needs("jug", "none"), needs("jug", "one"), needs("jug", "both"), needs("torch", "one"), needs("torch", "both")]).toEqual([0, 1, 1, 0, 1]);
    const [conflict] = plan(scene([holding("a", "jug", "carry", { freeHands: "both" })]));
    expect(conflict.actors[0].held).toEqual({ propId: "jug", hold: "carry" });
    expect(review(plan(scene([actor("a", "lane", { freeHands: "both" })])))).toEqual([]);
  });
  it("reports unsupported transfers and vanished props once", () => {
    const start = scene([holding("a", "jug"), actor("b", "lane")]);
    const offered = scene([holding("a", "jug", "offer"), actor("b", "lane")]);
    const taken = scene([actor("a", "lane"), holding("b", "jug")]);
    const empty = scene([actor("a", "lane"), actor("b", "lane")]);
    expect(review(plan(start, taken))).toEqual(["Jug: passes from Courier to Keeper without an offer between them."]);
    expect(review(plan(offered, taken))).toEqual([]);
    expect(review(plan(start, empty))[0]).toContain("last held by Courier and no longer held");
    expect(review(plan(start, empty, empty))).toEqual([]);
    expect(review(plan(start, scene([]), start))).toEqual([]);
  });
  it("flags non-English prompt text and asks the director for English", () => {
    const text = "လမ်းလျှောက်သည်";
    const scenes = plan(scene([], { lighting: text, shots: [{ action: text, type: "wide", focusId: "", shoulderId: "", unshown: [] }] }));
    expect(review(scenes)).toHaveLength(2);
    expect(scenes[0].shots[0].action).toBe(text);
    const fields = sceneSchema.properties.scenes.items.properties;
    for (const field of [fields.action, fields.lighting, fields.shots.items.properties.action]) expect(field.description).toContain("English");
    expect(fields.dialogue.description).toContain("original language");
    expect(LANGUAGE_RULE).toMatch(/shot actions.*in English.*dialogue in the original language/);
  });
  it("reports dialogue that left the narrative's language", () => {
    const spoken = (script, dialogue) => planWarnings({ scenes: [], characters, props, script }, scene([], { dialogue }), scene([]).shots[0]);
    const burmese = "မင်္ဂလာပါ";
    expect(spoken(burmese, "Hello")).toEqual(["Dialogue is not in the language of the narrative; restore the original wording."]);
    expect(spoken("He greets them.", burmese)).toHaveLength(1);
    expect([spoken(burmese, `Courier: ${burmese}${burmese}`), spoken("He greets them.", "Hello"), spoken(burmese, ""), spoken(undefined, "Hello")]).toEqual([[], [], [], []]);
  });
});

describe("unsupported actions", () => {
  const shots = unshown => [{ action: "Courier waves", type: "medium", focusId: "a", shoulderId: "", ...(unshown ? { unshown } : {}) }];
  const observation = { actors: [], objects: [], keyLight: "" };
  it("reports what the director says the frame cannot show, in the review and the prompt", () => {
    const scenes = plan(scene([actor("a", "lane")], { shots: shots([" Courier raises one hand. ", "Courier raises one hand", "", "None.", 4]) }));
    const [shot] = scenes[0].shots;
    expect(shot.unshown).toEqual(["Courier raises one hand"]);
    expect(planWarnings({ scenes, characters, props }, scenes[0], shot)).toEqual(["Not shown in the blocking frame: Courier raises one hand."]);
    const prompt = shotPrompt({ shot, space, observation, attachments: [] });
    expect(prompt).toContain("Courier waves\nThe 3D blocking frame does not show these parts of the action: Courier raises one hand.");
    expect(sceneSchema.properties.scenes.items.properties.shots.items.required).toContain("unshown");
  });
  it("never presents an undeclared plan as checked and leaves its prompt unchanged", () => {
    const scenes = plan(scene([actor("a", "lane")], { shots: shots() }));
    const [shot] = scenes[0].shots;
    expect(shot).not.toHaveProperty("unshown");
    expect(planWarnings({ scenes, characters, props }, scenes[0], shot)[0]).toContain("Action not checked");
    expect(shotPrompt({ shot, space, observation, attachments: [] })).toBe(shotPrompt({ shot: { ...shot, unshown: [] }, space, observation, attachments: [] }));
  });
});

describe("hand conflicts in a shot", () => {
  const holder = extra => actor("a", "lane", { held: { propId: "jug", hold: "carry" }, freeHands: "both", ...extra });
  const shot = extra => ({ action: "Courier waves with both arms", type: "medium", focusId: "a", shoulderId: "", unshown: ["Courier waves with both arms"], ...extra });
  const conflicts = (extra, first = holder()) => handConflicts(production, { actors: [first, actor("b", "lane")] }, shot(extra));
  it("flags a declared or unchecked gesture, only in a shot framed on the holder", () => {
    expect(conflicts()).toEqual(["Courier: the action needs both hands free while holding the Jug. Change the holding or the action."]);
    expect(conflicts({ unshown: [] })).toEqual([]);
    expect(conflicts({ unshown: undefined })).toEqual([expect.stringMatching(/^Courier: this action is not checked against the held Jug/)]);
    expect(conflicts({ unshown: undefined, type: "close-up", focusId: "b" })).toEqual([]);
    expect(conflicts({ unshown: undefined }, holder({ held: undefined }))).toEqual([]);
    expect(conflicts({ unshown: undefined }, holder({ freeHands: undefined }))).toEqual([]);
    expect(conflicts({ type: "close-up", focusId: "b" })).toEqual([]);
    expect(conflicts({ type: "close-up", focusId: "jug" })).toHaveLength(1);
    expect(conflicts({ type: "over-shoulder", focusId: "b", shoulderId: "a" })).toHaveLength(1);
    expect(conflicts({}, holder({ freeHands: undefined }))).toEqual([]);
    expect(conflicts({}, holder({ held: undefined }))).toEqual([]);
    expect(conflicts({}, holder({ held: { propId: "torch", hold: "carry" }, freeHands: "one" }))).toEqual([]);
  });
  it("blocks the prompt without changing the plan", () => {
    const observation = { actors: [], objects: [], keyLight: "" };
    const text = list => shotPrompt({ shot: shot(), space, observation, attachments: [], conflicts: list });
    expect(text(conflicts())).toMatch(/^REVIEW REQUIRED, do not generate yet: Courier: the action needs both hands free while holding the Jug\./);
    expect(text([])).not.toContain("REVIEW REQUIRED");
    expect(text(conflicts())).toContain("Courier waves with both arms\n");
    expect(HANDS_RULE).toContain("never drop, duplicate or pass on a prop");
    expect(HANDS_RULE).toContain("word putting the prop down as already done");
  });
});

describe("location version authority", () => {
  it("gives the director the approved look and keeps the script wording as context", () => {
    const version = (id, note) => ({ id, references: [], propAssociations: { stool: ["bench"], [`seen-${id}`]: ["bench"] }, space: { ...space, appearanceSummary: `Yard ${id}.` },
      designGroups: [{ name: "Bench", description: note, rootIds: ["bench"] }] });
    const yard = { ...location("yard"), description: "Marble court where they meet", versions: [version("v1", "Marble bench"), version("v2", "Log bench")] };
    const project = { ...production, locations: [yard], props: [...props, { id: "stool", name: "Seat", description: "Marble seat of the keeper" },
      { id: "seen-v1", name: "Old", description: "Marble", source: "location" }, { id: "seen-v2", name: "New", description: "Log", source: "location" }] };
    const context = planContext(project);
    expect(context.locations[0]).toMatchObject({ scriptDescription: "Marble court where they meet", appearance: "Yard v2." });
    expect(context.locations[0]).not.toHaveProperty("description");
    expect(context.locations[0].objects[0]).toEqual({ propId: "stool", partIds: ["bench"], design: "Log bench" });
    const listed = Object.fromEntries(context.props.map(item => [item.id, item]));
    expect(listed.stool).toEqual({ id: "stool", name: "Seat", scriptDescription: "Marble seat of the keeper" });
    expect(listed.jug).toHaveProperty("description");
    expect(Object.keys(listed)).not.toContain("seen-v1");
    expect(planContext({ ...project, locations: [{ ...yard, activeVersionId: "v1" }] }).locations[0]).toMatchObject({ appearance: "Yard v1." });
    expect(LOCATION_RULE).toContain("follow the approved version");
  });
});

describe("arrival and departure", () => {
  const court = compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
    { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
    { id: "deck", name: "Deck", kind: "platform", shape: "box", position: [0, 0.125, -4], dimensions: [8, 0.25, 10], yawDeg: 0 },
    { id: "sill", name: "Sill", kind: "platform", shape: "box", position: [0, 0.065, 1.3], dimensions: [1.8, 0.13, 0.5], yawDeg: 0 },
    { id: "bench", name: "Bench", kind: "seat", shape: "box", usable: "sit", position: [0, 0.5, -8], dimensions: [1.8, 0.5, 1], yawDeg: 0, frontDeg: 0 },
  ] }, "court", "Court");
  const site = { ...production, locations: [{ ...location("yard"), versions: [{ id: "court-v1", references: [], space: court }] }] };
  const host = actor("b", "bench", { pose: "sit-seat" });
  const scenes = mergeScenes({ scenes: [
    scene([host, actor("a", "sill", { pose: "walk", movement: "move" })], { shots: [{ action: "Arrives", type: "wide", focusId: "deck", shoulderId: "" }] }),
    scene([host, actor("a", "bench", { placement: "in-front", movement: "move" })]),
    scene([host, actor("a", "bench", { placement: "in-front", pose: "kneel", movement: "stay" })]),
    scene([host, actor("a", "sill", { pose: "walk", movement: "move", facingId: "ground" })]),
    scene([host, actor("a", "ground", { pose: "walk", movement: "move", facingId: "" })]),
  ] }, site);
  const resolved = scenes.map(item => resolveShot(court, item, item.shots[0], characters, props));
  const guest = resolved.map(item => item.actors[1]);
  const distance = (p, q) => Math.hypot(p[0] - q[0], p[2] - q[2]);
  const sill = [0, 0, 1.3];
  it("keeps an arrival and a departure at the planned way in, then approaches", () => {
    for (const index of [0, 3]) {
      expect(distance(guest[index].position, sill)).toBeLessThan(2.5);
      expect(guest[index].position[2]).toBeGreaterThan(1.3);
    }
    expect(Math.cos(guest[0].rotationY)).toBeLessThan(-0.9);
    expect(Math.cos(guest[3].rotationY)).toBeGreaterThan(0.9);
    expect(distance(guest[1].position, resolved[1].actors[0].position)).toBeLessThan(2.5);
    expect(guest[2].position).toEqual(guest[1].position);
    expect(resolved.flatMap(item => item.warnings).filter(text => /exceeds 6 m|underfoot|interaction position/.test(text))).toEqual([]);
  });
  it("keeps a walker's planned direction when staging moves them past what they head for", () => {
    const porch = compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
      ...court.parts.map(({ id, name, kind, shape, usable, position, dimensions, yawDeg, frontDeg }) => ({ id, name, kind, shape, usable, position, dimensions, yawDeg, frontDeg })),
      { id: "gate", name: "Gate", kind: "opening", shape: "box", position: [0, 1.3, 1.1], dimensions: [4, 2.1, 0.05], yawDeg: 0 },
    ] }, "porch", "Porch");
    const walk = (facingId, travel, pose = "walk") => {
      const item = scene([host, actor("a", "gate", { pose, facingId, travel })]);
      return resolveShot(porch, item, item.shots[0], characters, props).actors[1];
    };
    const leaving = walk("sill", { from: [0, -6] });
    expect(leaving.position[2]).toBeGreaterThan(1.3);
    expect(Math.cos(leaving.rotationY)).toBeGreaterThan(0.9);
    expect(leaving).not.toHaveProperty("plannedAt");
    for (const facingId of ["b", "bench", "deck"]) expect(Math.cos(walk(facingId, {}).rotationY), facingId).toBeLessThan(-0.9);
    expect(Math.cos(walk("sill", { from: [0, -6] }, "kneel").rotationY)).toBeLessThan(-0.9);
  });
  it("leaves onto open ground from where the actor was", () => {
    expect(distance(guest[4].position, guest[3].position)).toBeGreaterThan(2.9);
    expect(distance(guest[4].position, guest[3].position)).toBeLessThan(8.1);
    expect(guest[4].position[2]).toBeGreaterThan(guest[3].position[2]);
  });
  it("changes nothing for plans saved without travel", () => {
    const saved = { ...scenes[0], actors: scenes[0].actors.map(item => { const copy = { ...item }; delete copy.travel; return copy; }) };
    expect(resolveShot(court, saved, saved.shots[0], characters, props).warnings).toContain("Courier: adjusted to a supported interaction position.");
  });
  it("avoids or reports a wide shot where one actor hides another", () => {
    const row = [{ ...actor("b", "ground"), mark: [0, 10] }, { ...actor("a", "ground"), mark: [0, 11] }];
    const shot = { action: "", type: "wide", focusId: "", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0 };
    const item = { locationId: "yard", actors: row };
    expect(resolveShot(court, item, shot, characters, props).warnings.join()).not.toContain("hidden behind");
    const reference = court.analysisCamera.position[0] - court.analysisCamera.target[0];
    expect(reference).toBe(0);
    expect(resolveShot(court, item, { ...shot, yaw: 0.01 }, characters, props).warnings).toContain("Keeper: hidden behind another character.");
  });
});

describe("placement beside a landmark", () => {
  const well = extra => compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
    { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
    { id: "paving", name: "Paving", kind: "ground", shape: "box", position: [-4, -0.04, 1], dimensions: [3, 0.1, 3], yawDeg: 0 },
    { id: "well", name: "Well", kind: "prop", shape: "box", usable: "blocked", position: [0, 0.5, 0], dimensions: [1, 1, 1], yawDeg: 0 },
    ...extra,
  ] }, "court", "Court");
  // Low enough to stand on, too high for one corner of a seated body.
  const kerb = { id: "kerb", name: "Kerb", kind: "prop", shape: "box", usable: "stand", position: [0.36, 0.12, 0.76], dimensions: [0.1, 0.24, 0.1], yawDeg: 0 };
  const shot = { action: "Rests", type: "wide", focusId: "b", shoulderId: "", unshown: [], yaw: 0, height: 0, distance: 1, fov: 0 };
  const rest = (space, extra = {}) => resolveShot(space, { actors: [actor("b", "well", { pose: "sit-floor", placement: "in-front", facingId: "", ...extra })] }, shot, characters, props).actors[0];

  it("stays at the landmark when no facing is planned and the default direction does not fit", () => {
    const seated = rest(well([kerb])), exact = rest(well([]));
    expect(exact.position).toEqual([0, 0, 1.3]);
    expect(seated.position).not.toEqual(exact.position);
    expect(Math.hypot(seated.position[0], seated.position[2] - 1.3)).toBeLessThanOrEqual(1.001);
    expect(seated.rotationY).toBe(exact.rotationY);
    expect(seated).not.toHaveProperty("unplaced");
  });

  it("keeps a planned facing and a saved position", () => {
    const facing = rest(well([kerb]), { facingId: "paving" });
    expect(facing.rotationY).toBeCloseTo(Math.atan2(-4 - facing.position[0], 1 - facing.position[2]));
    expect(facing).not.toHaveProperty("unplaced");
    expect(rest(well([kerb]), { mark: [1.5, 1.5] }).position).toEqual([1.5, 0, 1.5]);
  });

  it("asks for review when the landmark has no room or the saved position is away from it", () => {
    const fence = { id: "fence", name: "Fence", kind: "prop", shape: "box", usable: "blocked", position: [0, 0.6, 0], dimensions: [7, 1.2, 7], yawDeg: 0 };
    const shut = rest(well([fence])), away = rest(well([]), { mark: [-8, 1] });
    expect(away.position).toEqual([-8, 0, 1]);
    for (const item of [shut, away]) expect(item.unplaced).toContain("Keeper: planned at Well");
    const observation = { objects: [], actors: [{ name: "Keeper", pose: "sit-floor", inFrame: true, bodyParts: [], unplaced: away.unplaced }], keyLight: "" };
    expect(shotPrompt({ shot, space: well([]), observation, attachments: [] })).toMatch(/^REVIEW REQUIRED, do not generate yet: Keeper: planned at Well/);
    expect(rest(well([]), { partId: "gone" }).unplaced).toContain("does not exist");
  });

  it("measures the distance from the landmark's edge, whatever its size, and allows an arrival more room", () => {
    for (const size of [0.3, 1, 12]) {
      const space = compileSpace({ setting: "exterior", bounds: [60, 6, 60], parts: [
        { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [60, 0.1, 60], yawDeg: 0 },
        { id: "well", name: "Well", kind: "prop", shape: "box", usable: "blocked", position: [0, 0.5, 0], dimensions: [size, 1, size], yawDeg: 0 },
      ] }, "court", "Court");
      const at = (gap, extra) => rest(space, { mark: [0, size / 2 + gap], ...extra }).unplaced;
      expect(at(1.7)).toBeUndefined();
      expect(at(2.2)).toContain("planned at Well");
      expect(at(3, { travel: {} })).toBeUndefined();
      expect(at(3.6, { travel: {} })).toContain("planned at Well");
    }
  });
});

describe("required character visibility", () => {
  const ground = { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [60, 0.1, 60], yawDeg: 0 };
  const panel = (id, position, dimensions) => ({ id, name: id, kind: "prop", shape: "box", position, dimensions, yawDeg: 0 });
  const place = parts => compileSpace({ setting: "exterior", bounds: [60, 10, 60], parts: [ground, ...parts], camera: { position: [0, 1.6, 12], target: [0, 1, 0], fov: 42 } }, "field", "Field");
  const cast = [{ ...actor("a", "ground", { facingId: "b" }), mark: [0, 3] }, { ...actor("b", "ground", { facingId: "a" }), mark: [0, -3] }];
  const shot = extra => ({ action: "", type: "wide", focusId: "b", shoulderId: "a", yaw: 0, height: 0, distance: 1, fov: 0, ...extra });
  const resolve = (space, extra, actors = cast) => resolveShot(space, { locationId: "field", actors }, shot(extra), characters, props);
  const headVisible = (space, result, index) => {
    const root = buildActor(result.actors[index]);
    const camera = new THREE.PerspectiveCamera(result.camera.fov, 16 / 9, 0.05, 200);
    camera.position.set(...result.camera.position);
    camera.lookAt(...result.camera.target);
    camera.updateMatrixWorld();
    const { center } = actorBounds(root);
    const walls = space.parts.map(part => { const group = buildPart(part); group.updateMatrixWorld(true); return group; });
    const ray = new THREE.Raycaster(camera.position, center.clone().sub(camera.position).normalize(), 0.02, camera.position.distanceTo(center) - 0.2);
    return projectBounds([center], camera).inside && !ray.intersectObjects(walls, true).length;
  };
  const enclosed = place([panel("north", [0, 2, -5], [4, 4, 0.2]), panel("south", [0, 2, -1], [4, 4, 0.2]), panel("east", [2, 2, -3], [0.2, 4, 4.2]), panel("west", [-2, 2, -3], [0.2, 4, 4.2]), panel("cover", [0, 4, -3], [4.2, 0.2, 4.2])]);

  it("finds another camera for each shot type without touching staging or geometry", () => {
    const alcove = [panel("front", [0, 1.25, -2.2], [2.6, 2.5, 0.2]), panel("east", [1.3, 1.25, -3.6], [0.2, 2.5, 3]), panel("west", [-1.3, 1.25, -3.6], [0.2, 2.5, 3])];
    const screens = {
      wide: [panel("screen", [0, 1.5, 0], [30, 3, 0.2]), panel("back", [0, 1.5, -14], [30, 3, 0.2])],
      "over-shoulder": [panel("fence", [0, 0.85, -1.6], [2, 1.7, 0.1])],
      medium: alcove,
      "close-up": alcove,
    };
    for (const [type, parts] of Object.entries(screens)) {
      const space = place(parts), before = JSON.stringify(space);
      const open = resolve(place([]), { type }), result = resolve(space, { type });
      expect(result.camera.hidden, type).toEqual([]);
      expect(headVisible(space, result, 1), type).toBe(true);
      expect(result.actors, type).toEqual(open.actors);
      expect(JSON.stringify(space), type).toBe(before);
    }
  });
  it("keeps a camera that already shows the required characters", () => {
    for (const type of ["wide", "medium", "close-up", "over-shoulder"]) {
      const result = resolve(place([]), { type });
      expect(result.camera.hidden).toEqual([]);
      expect(result.warnings.join()).not.toContain("required in this shot");
    }
  });
  it("requires only the characters the shot is framed on", () => {
    const required = (extra, actors) => resolve(enclosed, extra, actors).camera.required;
    expect(required({ type: "wide" })).toEqual([0, 1]);
    expect(required({ type: "over-shoulder" }).sort()).toEqual([0, 1]);
    expect(required({ type: "medium", focusId: "a", shoulderId: "" })).toEqual([0]);
    expect(resolve(enclosed, { type: "medium", focusId: "a", shoulderId: "" }).warnings.join()).not.toContain("required in this shot");
    expect(required({ type: "close-up", focusId: "jug" }, [{ ...cast[0], held: { propId: "jug", hold: "carry" } }, cast[1]])).toEqual([]);
    expect(required({ type: "medium", focusId: "north" }, [])).toEqual([]);
  });
  it("names a required character no camera can show and leaves the operator's own camera alone", () => {
    const blocked = resolve(enclosed, { type: "wide" });
    expect(blocked.camera.hidden).toEqual([1]);
    expect(blocked.warnings).toContain("Keeper: required in this shot but not visible. Change the camera.");
    const space = place([panel("screen", [0, 1.5, 0], [30, 3, 0.2])]);
    const chosen = resolve(space, { type: "wide", yaw: 1 }), plain = resolve(place([]), { type: "wide", yaw: 1 });
    expect(chosen.camera.position).toEqual(plain.camera.position);
    expect(resolve(space, { type: "wide" }).camera.hidden).toEqual([]);
    for (const manual of [{ yaw: 1 }, { height: 0.1 }, { distance: 0.9 }, { fov: 40 }]) {
      expect(resolve(space, { type: "wide", ...manual }).camera.hidden, JSON.stringify(manual)).toEqual([1]);
    }
  });
  it("keeps the prompt, references and review status in step", () => {
    const seen = { name: "Courier", pose: "stand", view: "front view", inFrame: true, bodyParts: [], pixels: 100, screen: "centre", cropped: false };
    const lost = { ...seen, name: "Keeper", inFrame: false };
    const images = { a: { path: "a.jpg", direction: "" }, b: { path: "b.jpg", direction: "" } };
    const flow = (second, characterImages = images) => {
      const observation = { objects: [], actors: [seen, second] };
      const attachments = shotAttachments({ version: production.locations[0].versions[0], scene: { actors: cast }, shot: {}, characters, characterImages, props, observation, blockingFilename: "f.png" });
      return { observation, labels: attachments.map(item => item.label), prompt: shotPrompt({ shot: { action: "They meet" }, space, observation, attachments }) };
    };
    const unresolved = flow({ ...lost, missing: true });
    expect(missingCharacters(unresolved.observation)).toEqual(["Keeper"]);
    expect(unresolved.labels).toContain("Keeper");
    expect(unresolved.prompt).toMatch(/^REVIEW REQUIRED, do not generate yet: Keeper must be visible/);
    expect(unresolved.prompt).toContain("Keeper (standing), required but not visible in the 3D blocking frame");
    const offScreen = flow(lost);
    expect(missingCharacters(offScreen.observation)).toEqual([]);
    expect(offScreen.labels).not.toContain("Keeper");
    expect(offScreen.prompt).not.toMatch(/Keeper|REVIEW REQUIRED/);
    expect(unreferencedCharacters({ actors: cast }, unresolved.observation, { a: images.a })).toEqual(["Keeper"]);
    expect(unreferencedCharacters({ actors: cast }, offScreen.observation, { a: images.a })).toEqual([]);
  });
});

describe("shot readiness", () => {
  const cast = held => [actor("a", "lane", { held }), actor("b", "field")];
  const resolve = (extra, held = { propId: "jug", hold: "carry" }) => resolveShot(space, scene(cast(held)), { action: "", type: "wide", focusId: "a", shoulderId: "b", yaw: 0, height: 0, distance: 1, fov: 0, ...extra }, characters, props).camera;
  const head = pixels => ({ name: "head", pixels });

  it("requires a held prop in wide shots and in shots about it, and lets other shots crop it", () => {
    const jug = [{ index: 0, name: "Jug" }];
    expect(resolve({ type: "wide" }).heldRequired).toEqual(jug);
    expect(resolve({ type: "close-up", focusId: "jug" }).heldRequired).toEqual(jug);
    for (const type of ["medium", "close-up", "over-shoulder"]) expect(resolve({ type }).heldRequired, type).toEqual([]);
    expect(resolve({ type: "wide" }, { propId: "jug", hold: "rest" }).heldRequired).toEqual(jug);
    expect(resolve({ type: "wide", yaw: 20 }, { propId: "jug", hold: "rest" }).heldRequired).toEqual([]);
    expect(resolve({ type: "wide" }, undefined)).toMatchObject({ review: [] });
  });
  it("reports a prop the shot is about that nobody holds, and a planned prop that is not drawn", () => {
    const bare = resolveShot(space, scene([actor("a", "lane")]), { action: "", type: "close-up", focusId: "jug", yaw: 0, height: 0, distance: 1, fov: 0 }, characters, props);
    expect(bare.camera.review).toEqual(["Jug: this shot is about it, but nobody in the scene holds it. Change the holding or the focus."]);
    const lying = [actor("a", "field", { pose: "lie", held: { propId: "jug", hold: "carry" } })];
    const review = type => resolveShot(space, scene(lying), { action: "", type, focusId: "a", yaw: 0, height: 0, distance: 1, fov: 0 }, characters, props).camera.review.join();
    expect(review("wide")).toContain("the planned Jug is not in the 3D blocking frame");
    expect(review("medium")).not.toContain("Jug");
  });
  it("asks for review when the subject or a required prop is not clearly visible", () => {
    const seen = { name: "Courier", inFrame: true, bodyParts: [head(40)], held: { pixels: 60, cropped: false } };
    const spec = { subjects: [0], heldRequired: [{ index: 0, name: "Jug" }] };
    const reasons = extra => unseenReasons([{ ...seen, ...extra }], spec);
    expect(reasons({})).toEqual([]);
    expect(reasons({ bodyParts: [head(2)] })).toEqual(["Courier: too small or too hidden to recognize in this shot. Change the camera."]);
    expect(reasons({ held: { pixels: 4, cropped: false } })[0]).toContain("Courier: the Jug must be visible in this shot");
    expect(reasons({ held: undefined })).toHaveLength(1);
    expect(reasons({ missing: true, bodyParts: [], held: undefined })).toEqual([]);
    expect(unseenReasons([{ ...seen, bodyParts: [] }], { subjects: [], heldRequired: [] })).toEqual([]);
  });
  it("never calls a shot ready when its frame failed or was not checked", () => {
    const seen = { objects: [], review: [], actors: [{ name: "Courier", inFrame: true, bodyParts: [] }] };
    expect(needsReview(null)).toBe(true);
    expect(needsReview(seen)).toBe(false);
    expect(needsReview({ ...seen, review: ["Courier: too small"] })).toBe(true);
    for (const extra of [{ missing: true }, { unplaced: "Courier: planned at Bench" }]) expect(needsReview({ ...seen, actors: [{ ...seen.actors[0], ...extra }] })).toBe(true);
    for (const final of [true, false]) {
      expect(shotStatus({ located: true, review: true, final })).toBe("Needs review");
      expect(shotStatus({ located: true, review: undefined, final })).toBe("Checking view");
      expect(shotStatus({ located: true, review: false, final })).toBe(final ? "Final ready" : "3D ready");
      expect(shotStatus({ located: false, review: undefined, final })).toBe("Awaiting location");
    }
  });
  it("blocks the prompt for a review reason but keeps the character in it", () => {
    const observation = { objects: [], review: ["Courier: too small"], actors: [{ name: "Courier", pose: "stand", view: "head out of view", inFrame: true, bodyParts: [], pixels: 40, screen: "centre", cropped: false }] };
    expect(reviewReasons(observation)).toEqual(["Courier: too small"]);
    const prompt = shotPrompt({ shot: { action: "Waits" }, space, observation, attachments: [] });
    expect(prompt).toMatch(/^REVIEW REQUIRED, do not generate yet: Courier: too small/);
    expect(prompt).toContain("Courier (standing, head out of view)");
  });
});

describe("semantic color identity", () => {
  it("keeps markers and references on the character, not the actor order", () => {
    const version = production.locations[0].versions[0];
    const images = { a: { path: "a.jpg", direction: "" }, b: { path: "b.jpg", direction: "" } };
    const held = { propId: "jug", hold: "carry" };
    const list = [actor("a", "lane", { held }), actor("b", "lane")];
    const read = actors => {
      const colors = semanticColorsForShot(production, version, { actors });
      const observation = { objects: [], actors: actors.map(item => ({ name: characters.find(({ id }) => id === item.characterId).name, pose: "stand", view: "front view", inFrame: true, bodyParts: [], pixels: 100, screen: "centre", cropped: false })) };
      const files = shotAttachments({ version, scene: { actors }, shot: {}, characters, characterImages: images, props, observation, blockingFilename: "f.png" });
      return Object.fromEntries(actors.map((item, index) => [item.characterId, [colors.actors[index], colors.held[index]?.colorName, files.find(file => file.label === observation.actors[index].name).image.path]]));
    };
    expect(read([...list].reverse())).toEqual(read(list));
    expect(read(list).a[2]).toBe("a.jpg");
    expect(read(list).a[0].color).not.toBe(read(list).b[0].color);
  });
});

describe("lighting continuity", () => {
  it("reuses the established light until the plan changes it", () => {
    const lights = plan(
      scene([], { lighting: "Pale dawn", lightingChanges: false }),
      scene([], { lighting: "Bright glow", lightingChanges: false }),
      scene([], { lighting: "Harsh noon", locationId: "dock", lightingChanges: false }),
      scene([], { lighting: "same as before" }),
      scene([], { lighting: "Moonlight", lightingChanges: true }),
      scene([], { lighting: "" }),
    ).map(item => item.lighting);
    expect(lights).toEqual(["Pale dawn", "Pale dawn", "Harsh noon", "Pale dawn", "Moonlight", "Moonlight"]);
    expect(["", " ", "None.", "N/A", "unchanged"].some(validLighting)).toBe(false);
  });
  it("describes the approved location light when a scene has none", () => {
    const observation = { actors: [], objects: [], keyLight: "Key light from frame left." };
    const prompt = lightingNote => shotPrompt({ shot: { action: "Empty yard" }, space: { ...space, lightingNote }, observation, attachments: [] });
    expect(prompt("")).toContain("Lighting: Cool morning light with long shadows. Key light from frame left.");
    expect(prompt("Dusk")).toContain("Lighting: Dusk\n");
    expect(planContext(production).locations[0].lighting).toBe("Cool morning light with long shadows");
  });
});

describe("a prop at rest", () => {
  const holding = (hold, propId = "jug", extra = {}) => actor("a", "lane", { held: { propId, hold }, ...extra });
  const keeper = actor("b", "field", { pose: "sit-floor", placement: "in-front" });
  const world = staging => {
    const root = buildActor(staging);
    root.updateMatrixWorld(true);
    return new THREE.Box3().setFromObject(root.getObjectByName("held"));
  };

  it("lies on a surface at its own scale, clear of everyone, and frees both hands", () => {
    for (const { id, handheld } of props) for (const pose of ["stand", "kneel", "sit-floor", "sit-cross-legged", "walk", "lie"]) {
      const [item] = plan(scene([holding("rest", id, { pose, freeHands: "both", facingId: "" }), keeper]));
      const { actors, warnings } = staged(item);
      expect(actors[0].unplaced, `${id} ${pose}`).toBeUndefined();
      expect(actors[0].held).toMatchObject({ propId: id, hold: "rest", shape: handheld.shape, size: handheld.size, grip: handheld.grip });
      expect(warnings.join()).not.toContain("omitted");
      const box = world(actors[0]), size = box.getSize(new THREE.Vector3());
      expect(box.min.y).toBeCloseTo(0.01, 1);
      expect(Math.max(...size.toArray())).toBeLessThanOrEqual(handheld.size * 1.3);
      expect(size.y).toBeCloseTo(restSize(actors[0].held)[1], 1);
      const free = buildActor({ ...actors[0], held: undefined }), resting = buildActor(actors[0]);
      expect(actorBounds(resting).body).toEqual(actorBounds(free).body);
      expect(handConflicts({ characters, props }, item, { type: "wide", focusId: "a", shoulderId: "", unshown: ["Courier waves"] })).toEqual([]);
    }
  });

  it("stays where it was put down while its owner moves, then returns to the hands", () => {
    const [carried, put, turned, left, taken, again] = plan(
      scene([holding("carry"), keeper]), scene([holding("rest", "jug", { pose: "kneel" }), keeper]), scene([holding("rest", "jug", { facingId: "bench" }), keeper]),
      scene([holding("rest", "jug", { partId: "field", movement: "move" }), keeper]), scene([holding("offer", "jug", { movement: "stay" }), keeper]), scene([holding("rest"), keeper]));
    expect(carried.actors[0].held).toEqual({ propId: "jug", hold: "carry" });
    const place = item => { const box = world(staged(item).actors[0]); return [...box.min.toArray(), ...box.max.toArray()].map(value => Number(value.toFixed(4))); };
    expect(put.actors[0].held.spot).toHaveLength(3);
    expect(gap(left)).not.toBe(gap(put));
    expect(position(left, "a")).not.toEqual(position(put, "a"));
    for (const item of [turned, left]) {
      expect(item.actors[0].held).toEqual(put.actors[0].held);
      expect(place(item)).toEqual(place(put));
    }
    expect(taken.actors[0].held).toEqual({ propId: "jug", hold: "offer" });
    expect(staged(taken).actors[0].held).not.toHaveProperty("position");
    expect(again.actors[0].held.spot).toHaveLength(3);
  });

  it("does not carry a resting place into another location", () => {
    const [, away] = plan(scene([holding("rest")]), scene([holding("rest")], { locationId: "dock" }));
    const production = { characters, props, script: "" };
    const scenes = plan(scene([holding("rest")]), scene([holding("rest")], { locationId: "dock" }));
    expect(away.actors[0].held.spot).toHaveLength(3);
    expect(planWarnings({ ...production, scenes }, scenes[1], scenes[1].shots[0])).toEqual(["Jug: was left resting in another location and is not carried here first."]);
    const alone = plan(scene([holding("rest"), keeper]), scene([keeper]));
    expect(planWarnings({ ...production, scenes: alone }, alone[1], alone[1].shots[0])).toEqual(["Jug: left resting here by Courier, who is not in this scene, so it is not shown."]);
  });

  it("clears thin posts and roots lying down, and rests only on a real surface", () => {
    const yard = parts => compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
      { id: "lane", name: "Lane", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 }, ...parts] }, "yard", "Yard");
    const lay = (parts, propId, handheld = {}) => {
      const item = scene([holding("rest", propId, { facingId: "" })]);
      return resolveShot(yard(parts), item, item.shots[0], characters, props.map(prop => ({ ...prop, handheld: { ...prop.handheld, ...handheld } }))).actors[0];
    };
    const open = lay([], "torch", { size: 2 }).held.position;
    const post = { id: "post", name: "Post", kind: "pillar", shape: "cylinder", position: [open[0], 1, open[2] + 0.35], dimensions: [0.08, 2, 0.08], yawDeg: 0 };
    const root = { id: "root", name: "Root", kind: "tree", shape: "cylinder", usable: "blocked", position: [open[0], 0.1, open[2] - 1.2], dimensions: [0.2, 1.2, 0.2], yawDeg: 0, pitchDeg: 90 };
    for (const part of [post, root]) expect(lay([part], "torch", { size: 2 }).held.position, part.id).not.toEqual(open);
    const box = world(lay([], "torch", { size: 2 }));
    expect(box.min.y).toBeCloseTo(0, 3);
    const slab = { id: "slab", name: "Boulder", kind: "prop", shape: "box", usable: "stand", position: [open[0], 0.15, 0], dimensions: [0.9, 0.3, 40], yawDeg: 0 };
    expect(lay([slab], "jug").held.supportId).toBe("lane");
  });

  it("asks for review instead of inventing or moving a place", () => {
    const ledge = compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
      { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -3, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
      { id: "lane", name: "Ledge", kind: "platform", shape: "box", usable: "stand", position: [0, -0.05, 0], dimensions: [1, 0.1, 1], yawDeg: 0 },
    ] }, "cliff", "Cliff");
    const item = scene([holding("rest", "jug", { facingId: "" })]);
    const narrow = resolveShot(ledge, item, item.shots[0], characters, props).actors[0];
    expect(narrow.unplaced).toContain("Jug: no clear level surface near Courier");
    expect(narrow).not.toHaveProperty("held");
    const [put] = plan(scene([holding("rest"), keeper]));
    const [x, z] = put.actors[0].held.spot;
    const crowded = { ...put, actors: [put.actors[0], { ...put.actors[1], mark: [x, z] }] };
    const { actors } = staged(crowded);
    expect(actors[0].held.spot).toEqual(put.actors[0].held.spot);
    expect(actors[0].unplaced).toContain("Keeper is placed on the spot where it was put down");
  });

  it("never moves a camera the user set", () => {
    const [item] = plan(scene([holding("rest"), keeper]));
    const free = { ...item, actors: item.actors.map(entry => ({ ...entry, held: undefined })) };
    for (const type of ["wide", "medium", "close-up", "over-shoulder"]) for (const manual of [{ yaw: 40 }, { height: 1 }, { distance: 1.4 }, { fov: 40 }]) {
      const view = current => { const { position, target, fov } = resolveShot(space, current, { ...item.shots[0], type, ...manual }, characters, props).camera; return { position, target, fov }; };
      expect(view(item), `${type} ${JSON.stringify(manual)}`).toEqual(view(free));
    }
  });

  it("tells Flow that nobody holds it", () => {
    const [item] = plan(scene([holding("rest")]));
    const { actors } = staged(item);
    const visible = { screen: "left", region: "bottom left", edges: [], cropped: false, pixels: 200 };
    const observation = { keyLight: "", spatialRelationships: [], objects: [], actors: [{ name: "Courier", pose: "stand", view: "in profile", inFrame: true, bodyParts: [], ...visible, held: { ...actors[0].held, ...visible } }] };
    const prompt = shotPrompt({ shot: item.shots[0], space, observation, attachments: [], props });
    expect(prompt).toContain("Courier (standing, in profile, one side of the face toward the camera)");
    expect(prompt).toContain("Resting object: the Jug that belongs with Courier rests on the Lane (bottom left).");
    expect(prompt).toContain("Nobody holds or touches it.");
    expect(prompt).not.toContain("Handheld object:");
    expect(prompt).not.toContain("Moment shown:");
    const moment = (unshown, held = observation.actors[0].held) => shotPrompt({ shot: { ...item.shots[0], unshown }, space, observation: { ...observation, actors: [{ ...observation.actors[0], held }] }, attachments: [], props });
    for (const unshown of [["Courier lowers the jug"], undefined]) expect(moment(unshown)).toContain("\nMoment shown: with the Jug already at rest");
    for (const held of [null, { ...observation.actors[0].held, hold: "carry" }, { ...observation.actors[0].held, pixels: 0 }]) expect(moment(["Courier waves"], held)).not.toContain("Moment shown:");
    const colors = semanticColorsForShot(production, production.locations[0].versions[0], item);
    expect(colors.held[0].label).toBe("Jug");
  });
});

describe("placement on a surface", () => {
  const box = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
  const court = (...parts) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], parts: [box("ground", "ground", [0, -0.05, 0], [60, 0.1, 60]), ...parts] }, "court", "Court");
  const slab = box("slab", "platform", [0, 0.15, 0], [3, 0.3, 1.2]);
  const narrow = box("slab", "platform", [0, 0.15, 0], [0.5, 0.3, 0.3]);
  const urn = box("urn", "prop", [0, 0.55, 0], [0.4, 0.5, 0.4], { usable: "blocked" });
  const roof = box("roof", "roof", [0, 1.9, 0], [4, 0.1, 3], { pitchDeg: 12 });
  const shot = { action: "", type: "wide", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0 };
  const show = (place, actors, extra = {}, cast = characters) => resolveShot(place, { locationId: "yard", actors }, { ...shot, ...extra }, cast, props);
  const on = (id, extra) => actor(id, "slab", { facingId: "", ...extra });
  const merge = (place, scenes) => mergeScenes({ scenes }, { ...production, locations: [{ ...location("yard"), versions: [{ id: "v1", references: [], space: place }] }] });
  const onSlab = item => item.position[1] > 0.25;

  it("uses the nearest clear spot when an object stands in the middle", () => {
    const place = court(slab, urn);
    for (const pose of ["stand", "kneel", "sit-floor", "sit-cross-legged"]) {
      const { actors: [seated], warnings } = show(place, [on("a", { pose })]);
      expect(onSlab(seated), pose).toBe(true);
      expect(seated.unplaced, pose).toBeUndefined();
      expect(warnings, pose).toContain("Courier: moved to the nearest clear spot on slab.");
      const [x, , z] = seated.position;
      expect(Math.abs(x) <= 1.5 && Math.abs(z) <= 0.6, pose).toBe(true);
      expect(Math.max(Math.abs(x), Math.abs(z)), pose).toBeGreaterThan(0.4);
      expect(show(place, [on("a", { pose })]).actors, pose).toEqual([seated]);
      expect(show(court(slab), [on("a", { pose })]).actors[0].position, pose).toEqual([0, 0.3, 0]);
    }
  });

  it("asks for review when the surface has no room", () => {
    const { actors: [kneeling] } = show(court(narrow), [on("a", { pose: "kneel" })]);
    expect(onSlab(kneeling)).toBe(false);
    expect(kneeling.unplaced).toContain("planned at slab");
  });

  it("leaves saved positions, offers and the operator's camera values alone", () => {
    const place = court(slab, urn);
    expect(show(place, [on("a", { mark: [1, 0.1] })]).actors[0].position).toEqual([1, 0.3, 0.1]);
    const reach = [on("a", { facingId: "b", held: { propId: "jug", hold: "offer" } }), actor("b", "ground", { mark: [6, 0] })];
    const offered = show(place, reach);
    expect(offered.warnings).toContain("Courier: moved within reach to offer the prop.");
    expect(offered.actors[0].unplaced).toBeUndefined();
    const heading = ({ camera }) => Math.atan2(camera.position[0] - camera.target[0], camera.position[2] - camera.target[2]);
    for (const type of ["wide", "medium", "close-up"]) {
      const manual = { type, yaw: 40, height: 0.5, distance: 1.3, fov: 37 };
      const moved = show(place, [on("a", { pose: "sit-cross-legged" })], manual), planned = show(court(slab), [on("a", { pose: "sit-cross-legged" })], manual);
      expect(moved.actors[0].position, type).not.toEqual(planned.actors[0].position);
      expect(moved.camera.fov, type).toBe(37);
      expect(heading(moved), type).toBeCloseTo(heading(planned), 6);
    }
  });

  it("flags someone who relocated to a surface without room, but not a walk past a small landmark", () => {
    for (const travel of [{}, { from: [8, 8] }]) {
      for (const pose of ["kneel", "sit-floor", "lie"]) {
        const [item] = show(court(narrow), [on("a", { pose, travel })]).actors;
        expect(onSlab(item), pose).toBe(false);
        expect(item.unplaced, pose).toContain("planned at slab");
      }
      expect(show(court(narrow), [on("a", { pose: "walk", travel })]).actors[0].unplaced).toBeUndefined();
    }
  });

  it("flags a kept character whose new pose no longer fits the surface", () => {
    const place = court(slab, urn, roof);
    const scenes = merge(place, [
      scene([on("a", { pose: "sit-cross-legged" })]),
      scene([on("a", { movement: "stay" })]),
      scene([on("a", { pose: "sit-cross-legged", movement: "stay" })]),
    ]);
    const kept = scenes.map(item => show(place, item.actors).actors[0]);
    expect(onSlab(kept[0])).toBe(true);
    expect(kept.map(item => onSlab(item) || Boolean(item.unplaced))).toEqual([true, true, true]);
  });

  it("does not flag someone who stays where a walk past a small landmark left them", () => {
    const place = court(narrow);
    const scenes = merge(place, [
      scene([on("a", { pose: "walk", movement: "move" })]),
      scene([on("a", { movement: "stay" })]),
      scene([on("a", { pose: "kneel", movement: "stay" })]),
    ]);
    const kept = scenes.map(item => show(place, item.actors).actors[0]);
    expect(kept.map(item => item.unplaced)).toEqual([undefined, undefined, undefined]);
    expect(kept[1].position).toEqual(kept[0].position);
    expect(kept[2].position).toEqual(kept[0].position);
  });

  it("does not flag someone who stays where they stepped to offer a prop", () => {
    const place = court(slab, box("rug", "platform", [3, 0.01, 0], [2, 0.02, 2]));
    const holding = hold => on("a", { facingId: "b", movement: "stay", held: { propId: "jug", hold } });
    const scenes = merge(place, ["carry", "offer", "carry"].map(hold => scene([holding(hold), actor("b", "rug", { movement: "stay" })])));
    const [, offered, stayed] = scenes.map(item => show(place, item.actors).actors[0]);
    expect(onSlab(offered)).toBe(false);
    expect(stayed.position).toEqual(offered.position);
    expect([offered.unplaced, stayed.unplaced]).toEqual([undefined, undefined]);
  });

  it("never lets a character planned twice in one scene pass as ready", () => {
    const place = court(slab);
    for (const copy of [actor("a", "ground", { pose: "kneel", facingId: "" }), on("a")]) {
      const [item] = merge(place, [scene([on("a"), actor("b", "ground"), copy])]);
      for (const type of ["wide", "medium", "close-up", "over-shoulder"]) {
        expect(show(place, item.actors, { type, shoulderId: "b" }).camera.review.join(), type).toContain("Courier: planned more than once in this scene");
      }
    }
    expect(show(place, [on("a"), actor("b", "ground")]).camera.review).toEqual([]);
  });

  it("asks for review when the drawn pose is not the planned one", () => {
    const stool = box("stool", "seat", [4, 0.2, 0], [0.4, 0.4, 0.4], { usable: "sit" });
    const review = (partId, pose) => show(court(slab, stool), [actor("a", partId, { pose, facingId: "" })]).camera.review.join();
    expect(review("slab", "hover")).toContain('pose "hover" not supported');
    expect(review("ground", "sit-seat")).toContain("sit-seat without a usable level seat");
    expect(review("stool", "sit-cross-legged")).toContain("seat cannot support folded legs");
    expect([review("stool", "sit-seat"), review("slab", "sit-cross-legged"), review("ground", "sit-floor")]).toEqual(["", "", ""]);
  });

  it("gives a group on one surface room, whatever the order", () => {
    const cast = ["a", "b", "c", "d", "e"].map(id => ({ id, name: `Person ${id}` }));
    const place = court(box("slab", "platform", [0, 0.15, 0], [6, 0.3, 3]));
    for (const pose of ["stand", "kneel", "sit-floor", "sit-cross-legged"]) for (const count of [2, 3, 5]) {
      const group = cast.slice(0, count).map(({ id }) => on(id, { pose }));
      for (const actors of [group, group.toReversed()]) {
        const result = show(place, actors, {}, cast);
        expect(result.actors.every(item => onSlab(item) && !item.unplaced), `${count} ${pose}`).toBe(true);
        expect(result.warnings.join(), `${count} ${pose}`).not.toMatch(/overlap|intersects/);
        const separations = result.actors.flatMap((one, index) => result.actors.slice(index + 1).map(other => Math.hypot(one.position[0] - other.position[0], one.position[2] - other.position[2])));
        expect(Math.min(...separations), `${count} ${pose}`).toBeGreaterThan(0.75);
      }
    }
  });

  // Known gap: staging looks up partners by name. See "Reliability of the ready status" in history/3d-continuity-poc.md.
  it.fails("keeps two characters with the same name apart", () => {
    const place = court(box("slab", "platform", [0, 0.15, 0], [6, 0.3, 3]));
    const row = [actor("a", "ground", { mark: [0, 6], facingId: "" }), actor("b", "ground", { mark: [-6, 0], facingId: "c" }), actor("c", "ground", { mark: [6, 0], facingId: "b" })];
    const turn = names => show(place, row, {}, ["a", "b", "c"].map((id, index) => ({ id, name: names[index] }))).actors.map(item => item.rotationY);
    expect(turn(["Guard", "Porter", "Guard"])).toEqual(turn(["Guard", "Porter", "Keeper"]));
  });
});
