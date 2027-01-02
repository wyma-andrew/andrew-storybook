import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { meshesOf, seenPixels } from "./camera-search.js";
import { buildDisplayPart } from "./display-part.js";
import { buildActor } from "./geometry.js";
import { explain } from "./review-issues.ts";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const spot = (id, x, z) => part(id, "platform", [x, 0.01, z], [0.7, 0.02, 0.7]);
const yard = (...parts) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], camera: { position: [0, 2, 14], target: [0, 1, 0], fov: 42 },
  parts: [part("ground", "ground", [0, -0.1, 0], [60, 0.2, 60]), ...parts] }, "yard", "Yard");
const people = [{ id: "a", name: "Ama" }, { id: "b", name: "Bo" }];
const props = [{ id: "cup", name: "Cup", description: "", handheld: { shape: "vessel", size: 0.12, grip: "one-hand", color: "" } }, { id: "jar", name: "Jar", description: "", handheld: { shape: "vessel", size: 0.3, grip: "two-hand", color: "" } }];
const actor = (characterId, partId, facingId = "", extra = {}) => ({ characterId, partId, placement: "on", pose: "stand", facingId, ...extra });
const shot = extra => ({ id: "shot", action: "", unshown: [], type: "medium", focusId: "a", shoulderId: "", requiredIds: ["a"], yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 3, ...extra });
const isHeld = mesh => mesh.name === "held";

function look(space, actors, given) {
  const result = resolveShot(space, { lighting: "", actors }, shot(given), people, props), { position, target, fov } = result.camera;
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 200);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  const built = root => { root.updateMatrixWorld(true); return root; };
  const roots = result.actors.map(entry => built(buildActor(entry)));
  const scenery = space.parts.filter(entry => entry.kind !== "opening").map(entry => built(buildDisplayPart(entry, space.parts)));
  const shown = (index, test = mesh => !isHeld(mesh)) => { const { pixels, open } = seenPixels(meshesOf(roots[index], test), scenery, camera); return open ? pixels / open : 0; };
  const covers = id => {
    const group = scenery.find(root => root.name === id), ray = new THREE.Raycaster();
    let hits = 0;
    for (let x = 0; x < 32; x++) for (let y = 0; y < 18; y++) {
      ray.setFromCamera(new THREE.Vector2((x + 0.5) / 16 - 1, (y + 0.5) / 9 - 1), camera);
      if (ray.intersectObject(group, true).length) hits++;
    }
    return hits / 576;
  };
  const among = index => { const { pixels, open } = seenPixels(meshesOf(roots[index], mesh => !isHeld(mesh)), [...scenery, ...roots.filter((_, other) => other !== index)], camera); return open ? pixels / open : 0; };
  return { ...result, shown, among, covers };
}
const frame = ({ camera: { position, target, fov } }) => [...position, ...target, fov].map(value => Number(value.toFixed(3)));
const reported = view => view.warnings.filter(text => /obstructed|hidden|in front of/.test(text));

const holder = [actor("a", "spot", "", { held: { propId: "cup", hold: "carry" } })];
const insert = { type: "close-up", focusId: "cup", requiredIds: [] };
/** A post close to the camera of the usual view, off to the side where it leaves the subject itself visible. */
function postBeside(actors, given, spots, aside, share = 0.35, size = 0.14) {
  const { camera: { position, target } } = look(yard(...spots), actors, { ...given, cameraRules: 2 });
  const [dx, dz] = [target[0] - position[0], target[2] - position[2]], length = Math.hypot(dx, dz);
  const [x, z] = [position[0] + dx * share + dz / length * aside, position[2] + dz * share - dx / length * aside];
  return yard(...spots, part("post", "pillar", [x, 1.25, z], [size, 2.5, size]));
}

describe("scenery in front of what the shot is about", () => {
  it.each([0.12, -0.12, 0.14, -0.14])("moves a close-up of a prop away from a post beside it (%f m)", aside => {
    const space = postBeside(holder, insert, [spot("spot", 0, 0)], aside);
    const before = look(space, holder, { ...insert, cameraRules: 2 }), view = look(space, holder, insert);
    expect(before.shown(0, isHeld)).toBeGreaterThan(0.9);
    expect(before.covers("post")).toBeGreaterThan(0.15);
    expect(view.shown(0, isHeld)).toBeGreaterThan(0.9);
    expect(view.covers("post")).toBeLessThan(0.12);
  });

  it("measures the body, not a few points on it", () => {
    const pair = [actor("a", "left", "b", { pose: "kneel" }), actor("b", "right", "a", { pose: "sit-floor" })], given = { requiredIds: ["a", "b"] }, spots = [spot("left", -0.6, 0), spot("right", 0.6, 0)];
    let partly = 0;
    for (const aside of [-0.9, -0.75, -0.6, -0.45, 0.45, 0.6, 0.75, 0.9]) {
      const space = postBeside(pair, given, spots, aside, 0.5, 0.4), before = look(space, pair, { ...given, cameraRules: 2 }), view = look(space, pair, given);
      if (Math.min(before.shown(0), before.shown(1)) < 0.75) partly++;
      expect(Math.min(view.shown(0), view.shown(1)), String(aside)).toBeGreaterThan(0.8);
    }
    expect(partly).toBeGreaterThan(0);
  });

  it("prefers a small person in clear view to a large one behind a wall", () => {
    const hall = yard(spot("door", 0, 9), part("seat", "platform", [0, 0.42, -4], [1.8, 0.85, 1]), part("back", "wall", [0, 0.825, -5], [6.5, 1.65, 0.25]));
    const arrival = [actor("a", "door", "b", { pose: "walk", held: { propId: "jar", hold: "carry" } }), actor("b", "seat", "a", { pose: "sit-cross-legged" })], given = { type: "wide", requiredIds: ["a", "b"] };
    const before = look(hall, arrival, { ...given, cameraRules: 2 }), view = look(hall, arrival, given);
    expect(before.shown(1)).toBeLessThan(0.5);
    expect(Math.min(view.shown(0), view.shown(1))).toBeGreaterThan(0.9);
    expect(view.actors.map(entry => entry.position)).toEqual(before.actors.map(entry => entry.position));
  });

  it("does the same for a close-up of an object", () => {
    const jar = part("jar", "prop", [0, 0.3, 0], [0.4, 0.6, 0.4]), given = { type: "close-up", focusId: "jar", requiredIds: [] };
    const { camera: { position } } = look(yard(jar), [], { ...given, cameraRules: 2 });
    const space = yard(jar, part("post", "pillar", [position[0] * 0.6 + 0.16, 1, position[2] * 0.6], [0.2, 2, 0.2]));
    expect(look(space, [], { ...given, cameraRules: 2 }).covers("post")).toBeGreaterThan(0.35);
    expect(look(space, [], given).covers("post")).toBeLessThan(0.2);
  });

  it("says so when no camera is clear, and keeps the plan", () => {
    const fence = [0, 1, 2, 3, 4, 5, 6, 7].map(index => part(`fence-${index}`, "wall", [Math.sin(index * Math.PI / 4) * 0.8, 0.79, Math.cos(index * Math.PI / 4) * 0.8], [0.72, 1.5, 0.06], { yawDeg: index * 45 }));
    const space = yard(spot("spot", 0, 0), ...fence), actors = [actor("a", "spot")], given = { type: "wide" };
    const view = look(space, actors, given), plain = look(space, actors, { ...given, cameraRules: 2 });
    const text = "Ama: mostly hidden by the scenery, and no clearer camera was found.";
    expect(view.shown(0)).toBeLessThan(0.5);
    expect(view.warnings).toContain(text);
    expect(explain(text)).toMatchObject({ title: "Ama" });
    expect(view.camera.review).toEqual(plain.camera.review);
    expect(view.actors).toEqual(plain.actors);
  });
});

describe("what a clearer view must keep", () => {
  const pair = [actor("a", "left", "b"), actor("b", "right", "a")], spots = [spot("left", -0.8, 0), spot("right", 0.8, 0)];
  const types = [["wide", { requiredIds: ["a", "b"] }], ["medium", {}], ["medium", { requiredIds: ["a", "b"] }], ["close-up", {}], ["over-shoulder", { shoulderId: "b", requiredIds: ["a", "b"] }]];

  it.each(types)("keeps the frame of a %s shot that is already clear", (type, extra) => {
    expect(frame(look(yard(...spots), pair, { type, ...extra }))).toEqual(frame(look(yard(...spots), pair, { type, ...extra, cameraRules: 2 })));
  });

  it("keeps scenery at the edge that leaves the subject clear", () => {
    const given = { type: "medium" }, space = postBeside(pair, given, spots, -0.36, 0.35, 0.2);
    const before = look(space, pair, { ...given, cameraRules: 2 });
    expect(before.covers("post")).toBeGreaterThan(0.08);
    expect(before.shown(0)).toBeGreaterThan(0.99);
    expect(frame(look(space, pair, given))).toEqual(frame(before));
  });

  it("does not trade a low obstacle for a post right in front of the camera", () => {
    const actors = [actor("a", "spot")], given = { type: "medium" }, plain = look(yard(spot("spot", 0, 0)), actors, { ...given, cameraRules: 2 }).camera;
    const [dx, dz] = [plain.position[0] - plain.target[0], plain.position[2] - plain.target[2]], distance = Math.hypot(dx, dz), front = Math.atan2(dx, dz);
    const at = (turn, share, aside = 0) => [plain.target[0] + Math.sin(turn) * distance * share + Math.cos(turn) * aside, plain.target[2] + Math.cos(turn) * distance * share - Math.sin(turn) * aside];
    const [lowX, lowZ] = at(front, 0.35), low = part("low", "prop", [lowX, 0.55, lowZ], [1.1, 1.1, 0.1], { yawDeg: front * 180 / Math.PI });
    const posts = [-90, -75, -60, -45, 45, 60, 75, 90].map(turn => { const [x, z] = at(front + turn * Math.PI / 180, 0.7, 0.36); return part(`post${turn}`, "pillar", [x, 1.4, z], [0.14, 2.8, 0.14]); });
    const share = view => posts.reduce((sum, post) => sum + view.covers(post.id), 0), space = yard(spot("spot", 0, 0), low, ...posts);
    const before = look(space, actors, { ...given, cameraRules: 2 }), view = look(space, actors, given);
    expect(before.shown(0)).toBeLessThan(0.88);
    expect(share(view)).toBeLessThan(0.3);
  });

  it("does not count the foreground person of an over-shoulder shot as something in the way", () => {
    const given = { type: "over-shoulder", shoulderId: "b", requiredIds: ["a", "b"] }, view = look(yard(...spots), pair, given);
    expect(reported(view)).toEqual([]);
    expect(view.shown(1)).toBeGreaterThan(0.99);
  });

  it.each([["a person's camera", { yaw: 20 }], ["a camera side from an approved repair", { view: "left" }], ["the rules of a saved shot", { cameraRules: 2 }], ["a shot older than the rules", { cameraRules: undefined }]])("does not touch %s", (_, extra) => {
    const space = postBeside(holder, { ...insert, ...extra }, [spot("spot", 0, 0)], 0.1);
    expect(frame(look(space, holder, { ...insert, ...extra }))).toMatchSnapshot();
    if (!("cameraRules" in extra)) expect(frame(look(space, holder, { ...insert, ...extra }))).toEqual(frame(look(space, holder, { ...insert, ...extra, cameraRules: 2 })));
  });
});

describe("other people in front of what the shot is about", () => {
  const line = yard(spot("front", 0, 0), spot("rear", 0, 2), part("arch", "prop", [0, 1, -12], [1, 2, 1]));
  const column = [actor("a", "front", "arch", { pose: "walk" }), actor("b", "rear", "a", { pose: "walk" })];
  const followed = { type: "wide", camera: { side: "behind", height: "eye-level", framing: "in-place" } };

  it("looks past whoever follows, still from the wished side", () => {
    const view = look(line, column, followed);
    expect(view.among(0)).toBeGreaterThan(0.87);
    expect(view.camera.directed).toEqual(["a camera at eye level", "Ama from behind", "Ama small in the place"]);
    expect(view.camera.review).toEqual([]);
    expect(reported(view)).toEqual([]);
  });

  /** Someone on the line between a person and the camera that the older rules give this shot. */
  function interposed(given) {
    const pair = [actor("a", "front"), actor("b", "between")];
    let at = [0, 1];
    for (let round = 0; round < 8; round++) {
      const space = yard(spot("front", 0, 0), spot("between", ...at)), before = look(space, pair, { ...given, cameraRules: 2 });
      if (before.among(0) < 0.75) return { space, pair, before };
      const [x, , z] = before.camera.position, length = Math.hypot(x, z);
      at = [x / length * 0.9, z / length * 0.9];
    }
    throw Error("Nobody stands in the way.");
  }

  it.each([["medium", {}], ["medium", { requiredIds: [] }], ["close-up", {}]])("compares the usual cameras of a %s shot %o", (type, extra) => {
    const { space, pair } = interposed({ type, ...extra }), view = look(space, pair, { type, ...extra });
    expect(view.among(0)).toBeGreaterThan(0.87);
    expect(reported(view)).toEqual([]);
  });

  it.each([["a person's camera", { yaw: 0, height: 0.01 }], ["a camera side from an approved repair", { view: "right" }]])("does not touch %s", (_, extra) => {
    const given = { type: "medium", ...extra }, pair = [actor("a", "front"), actor("b", "between")], space = yard(spot("front", 0, 0), spot("between", 0.5, 0.8));
    expect(frame(look(space, pair, given))).toEqual(frame(look(space, pair, { ...given, cameraRules: 2 })));
  });

  const niche = (...more) => yard(spot("front", 0, 0), spot("between", 0, 0.9), part("back", "wall", [0, 2.5, -0.6], [1.6, 5, 0.2]),
    part("one", "wall", [-0.55, 2.5, 1], [0.2, 5, 3]), part("other", "wall", [0.55, 2.5, 1], [0.2, 5, 3]), ...more);
  const inside = [actor("a", "front", "b"), actor("b", "between")], facing = { type: "wide", camera: { side: "front", height: "eye-level", framing: "whole" } };

  it("names the person when no camera is clear", () => {
    const view = look(niche(), inside, facing), note = "Ama: mostly hidden behind Bo, and no clearer camera was found.";
    expect(view.among(0)).toBeLessThan(0.5);
    expect(view.warnings).toContain(note);
    expect(view.warnings).not.toContain("Ama: hidden behind another character.");
    expect(explain(note)).toMatchObject({ title: "Ama" });
    const partly = look(niche(), inside, { type: "wide" });
    expect(partly.among(0)).toBeGreaterThan(0.5);
    expect(partly.warnings.filter(text => text.includes("hidden"))).toEqual(["Ama: hidden behind another character."]);
  });

  it("names both the person and the scenery when each hides a part", () => {
    const view = look(niche(part("fence", "wall", [0, 0.5, 1.7], [0.9, 1, 0.1])), inside, facing);
    expect(view.warnings).toContain("Ama: mostly hidden behind Bo and the scenery, and no clearer camera was found.");
  });

  it("leaves someone in front who is wished there", () => {
    const view = look(line, column, { type: "medium", camera: { side: "behind", foregroundId: "b" } });
    expect(view.camera.directed).toContain("Bo in the foreground");
    expect(view.camera.review).toEqual([]);
    expect(reported(view)).toEqual([]);
  });
});
