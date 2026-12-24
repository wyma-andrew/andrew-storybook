import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { planWarnings, validLighting } from "./continuity.js";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { mergeScenes, planContext, sceneSchema } from "./model";
import { shotPrompt } from "./prompts.js";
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
const scene = (actors, extra = {}) => ({ locationId: "yard", action: "Waits", dialogue: "", lighting: "", actors, shots: [{ action: "Waits", type: "medium", focusId: "a", shoulderId: "" }], ...extra });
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
    const scenes = plan(scene([], { lighting: text, shots: [{ action: text, type: "wide", focusId: "", shoulderId: "" }] }));
    expect(review(scenes)).toHaveLength(2);
    expect(scenes[0].shots[0].action).toBe(text);
    const fields = sceneSchema.properties.scenes.items.properties;
    for (const field of [fields.action, fields.lighting, fields.shots.items.properties.action]) expect(field.description).toContain("English");
    expect(fields.dialogue).not.toHaveProperty("description");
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
