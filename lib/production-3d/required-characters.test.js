import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { observedIssues, shotReview } from "./acceptance.ts";
import { meshesOf, seenPixels } from "./camera-search.js";
import { handConflicts } from "./continuity.js";
import { bugReport } from "./diagnosis-report.ts";
import { buildDisplayPart } from "./display-part.js";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { mergeScenes, REQUIRED_RULE, sceneSchema } from "./model.ts";
import { missingCharacters, shotAttachments, shotPrompt, shotStatus } from "./prompts.js";
import { unseenReasons } from "./render.js";
import { findings, intentProblems } from "./repair.ts";
import { issueCode } from "./review-issues.ts";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";
import { headSeen, visibleObject } from "./visibility.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const spot = (id, x, z) => part(id, "platform", [x, 0.01, z], [0.7, 0.02, 0.7]);
const yard = (...parts) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], camera: { position: [0, 2, 14], target: [0, 1, 0], fov: 42 },
  parts: [part("ground", "ground", [0, -0.1, 0], [60, 0.2, 60]), ...parts] }, "yard", "Yard");
const people = [{ id: "a", name: "Ama" }, { id: "b", name: "Bo" }, { id: "c", name: "Cho" }, { id: "d", name: "Dana" }];
const props = [{ id: "cup", name: "Cup", description: "", handheld: { shape: "vessel", size: 0.14, grip: "one-hand", color: "" } }];
const actor = (characterId, partId, facingId = "", extra = {}) => ({ characterId, partId, placement: "on", pose: "stand", facingId, ...extra });
const shot = extra => ({ id: "shot", action: "They share a quiet moment.", unshown: [], type: "medium", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 2, ...extra });
const cameraOf = ({ position, target, fov }) => {
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 200);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
};

/** What the renderer's check reports, counted without a browser. */
function look(space, actors, given) {
  const planned = { lighting: "", actors }, item = shot(given), result = resolveShot(space, planned, item, people, props), camera = cameraOf(result.camera);
  const roots = result.actors.map(entry => { const root = buildActor(entry); root.updateMatrixWorld(true); return root; });
  const scenery = space.parts.filter(entry => entry.kind !== "opening").map(entry => { const root = buildDisplayPart(entry, space.parts); root.updateMatrixWorld(true); return root; });
  const count = (index, test) => seenPixels(meshesOf(roots[index], test), [...scenery, ...roots.filter((_, at) => at !== index), ...meshesOf(roots[index], mesh => !test(mesh))], camera);
  const seen = result.actors.map((entry, index) => {
    const body = seenPixels(meshesOf(roots[index], () => true), [...scenery, ...roots.filter((_, at) => at !== index)], camera);
    const inFrame = visibleObject(body), missing = result.camera.hidden.includes(index) || (result.camera.required.includes(index) && !inFrame);
    const head = count(index, mesh => mesh.name === "head" || mesh.name === "nose");
    return { name: entry.name, pose: entry.pose, inFrame, ...(missing ? { missing: true } : {}), bodyParts: [{ name: "head", ...head }], ...(entry.held ? { held: { ...entry.held, ...count(index, mesh => mesh.name === "held") } } : {}) };
  });
  const observation = { actors: seen, review: [...result.camera.review, ...unseenReasons(seen, result.camera)] };
  const issues = observedIssues(observation), scene = { id: "s", locationId: "yard", versionId: "v", action: "", dialogue: "", lighting: "", actors, shots: [item] };
  const production = { characters: people, props, locations: [{ id: "yard", name: "Yard", versions: [{ id: "v", space, references: [] }] }], scenes: [scene], characterImages: {} };
  return { ...result, observation, issues, production, scene, shot: item,
    status: shotStatus({ located: true, final: false, review: shotReview(production, scene, item, issues).review }),
    clear: index => seen[index].inFrame && !seen[index].missing && headSeen(seen[index].bodyParts[0]),
    head: index => projectBounds(actorBounds(roots[index]).head, camera) };
}
const frame = ({ camera: { position, target, fov } }) => [...position, ...target, fov].map(value => Number(value.toFixed(4)));

const pair = gap => [yard(spot("left", -gap / 2, 0), spot("right", gap / 2, 0)), [actor("a", "left", "b"), actor("b", "right", "a")]];
const group = [yard(spot("one", -1, 0.4), spot("two", 1, 0.4), spot("three", 0, -0.8)), [actor("a", "one", "b"), actor("b", "two", "a"), actor("c", "three", "a")]];

describe("a plan that names who must be seen", () => {
  it.each(["medium", "close-up", "wide"].flatMap(type => [1.6, 3, 5].map(gap => [type, gap])))("shows both people in a %s shot at %f m", (type, gap) => {
    const view = look(...pair(gap), { type, requiredIds: ["a", "b"] });
    expect([view.clear(0), view.clear(1)]).toEqual([true, true]);
    expect(view.head(0).inside && view.head(1).inside).toBe(true);
    expect(view.camera.required).toEqual([0, 1]);
    expect(view.status).toBe("3D ready");
  });

  it.each(["medium", "close-up", "wide", "over-shoulder"])("shows a group of three in a %s shot, whoever it is mainly about", type => {
    for (const focusId of ["a", "b", "c"]) {
      const view = look(...group, { type, focusId, requiredIds: ["a", "b", "c"] });
      expect([0, 1, 2].map(view.clear), focusId).toEqual([true, true, true]);
      expect(view.camera.required).toHaveLength(3);
      expect(view.status).toBe("3D ready");
    }
  });

  it("keeps the main person's face toward the camera", () => {
    for (const focusId of ["a", "b"]) {
      const { actors, camera } = look(...pair(1.6), { focusId, requiredIds: ["a", "b"] }), main = actors[focusId === "a" ? 0 : 1];
      const toCamera = new THREE.Vector3(...camera.position).sub(new THREE.Vector3(...main.position)).setY(0).normalize();
      expect(toCamera.dot(new THREE.Vector3(Math.sin(main.rotationY), 0, Math.cos(main.rotationY)))).toBeGreaterThan(0.2);
    }
  });

  it("does not depend on the order or on repeats", () => {
    const [space, actors] = group;
    expect(frame(look(space, actors, { requiredIds: ["c", "a", "a"] }))).toEqual(frame(look(space, actors, { requiredIds: ["a", "c"] })));
  });

  it("shows the holder too when a close-up is about a held prop", () => {
    const [space, [first, second]] = pair(1.6), actors = [{ ...first, held: { propId: "cup", hold: "offer" } }, second];
    const plain = look(space, actors, { type: "close-up", focusId: "cup" }), both = look(space, actors, { type: "close-up", focusId: "cup", requiredIds: ["a", "b"] });
    expect(plain.camera.required).toEqual([]);
    expect([both.clear(0), both.clear(1)]).toEqual([true, true]);
    expect(both.camera.heldRequired).toHaveLength(1);
    expect(both.status).toBe("3D ready");
  });

  it("uses a required person as the foreground when the plan names none", () => {
    expect(look(...group, { type: "over-shoulder", requiredIds: ["a", "c"] }).camera.required).toEqual([0, 2]);
  });
});

describe("shots that need only what their structure already shows", () => {
  it.each([["medium", ["a"]], ["close-up", ["a"]], ["over-shoulder", ["a", "b"]], ["wide", ["a", "b"]]])("draws the same %s frame", (type, requiredIds) => {
    const given = { type, shoulderId: "b" };
    const named = look(...pair(1.6), { ...given, requiredIds }), legacy = look(...pair(1.6), given);
    expect({ frame: frame(named), required: named.camera.required, warnings: named.warnings }).toEqual({ frame: frame(legacy), required: legacy.camera.required, warnings: legacy.warnings });
  });

  it("keeps a single person alone in the frame", () => {
    const actors = [actor("a", "left")], [space] = pair(2);
    for (const type of ["medium", "close-up", "wide"]) expect(frame(look(space, actors, { type, requiredIds: ["a"] }))).toEqual(frame(look(space, actors, { type })));
  });
});

describe("a required person the frame cannot show", () => {
  const booth = (x, z) => [part("north", "wall", [x, 1.5, z - 0.7], [1.6, 3, 0.1]), part("south", "wall", [x, 1.5, z + 0.7], [1.6, 3, 0.1]), part("west", "wall", [x - 0.75, 1.5, z], [0.1, 3, 1.5]), part("east", "wall", [x + 0.75, 1.5, z], [0.1, 3, 1.5]), part("lid", "roof", [x, 3.05, z], [1.7, 0.1, 1.7])];
  const enclosed = [yard(spot("left", -2, 0), spot("right", 2, 0), ...booth(2, 0)), [actor("a", "left"), actor("b", "right")]];

  it.each(["medium", "close-up", "wide", "over-shoulder"])("needs review in a %s shot when walls enclose them", type => {
    const view = look(...enclosed, { type, shoulderId: "b", requiredIds: ["a", "b"] });
    expect(view.status).toBe("Needs review");
    expect(view.issues.map(message => issueCode(message)?.code)).toContain("hidden-character");
    expect(view.issues.join()).toContain("Bo");
  });

  it("finds another side when only one is blocked", () => {
    const space = yard(spot("left", -0.8, 0), spot("right", 0.8, 0), part("screen", "wall", [0.9, 1.5, 0.8], [1, 3, 0.1]));
    expect(look(space, [actor("a", "left"), actor("b", "right")], { requiredIds: ["a", "b"] }).status).toBe("3D ready");
  });

  it("judges foliage by the shape the frame draws", () => {
    const space = yard(spot("left", -1, 0), spot("right", 1, 0), part("crown", "tree", [1, 4, 0], [4, 3, 4], { name: "Oak canopy", shape: "mass", usable: "passable" }));
    expect(look(space, pair(2)[1], { requiredIds: ["a", "b"] }).status).toBe("3D ready");
  });

  it("does not put the camera inside a bush to show them", () => {
    const bushes = Array.from({ length: 8 }, (_, index) => part(`bush-${index}`, "tree", [Math.sin(index / 8 * 2 * Math.PI) * 3, 1, Math.cos(index / 8 * 2 * Math.PI) * 3], [3, 2, 3], { shape: "mass", usable: "blocked" }));
    const { warnings } = look(yard(spot("left", -1, 0), spot("right", 1, 0), ...bushes), pair(2)[1], { requiredIds: ["a", "b"] });
    expect(warnings).not.toContain("Camera intersects scene geometry.");
  });

  it("notes people who are small because they stand far apart", () => {
    const note = "Expected subject is too small for this shot size.";
    expect(look(...pair(1.6), { requiredIds: ["a", "b"] }).warnings).not.toContain(note);
    expect(look(...pair(9), { requiredIds: ["a", "b"] }).warnings).toContain(note);
  });

  it("needs review when a person's own camera leaves them out, and keeps that camera", () => {
    const manual = { distance: 0.35, yaw: 40 }, view = look(...pair(6), { ...manual, requiredIds: ["a", "b"] });
    expect(view.status).toBe("Needs review");
    const wide = look(...pair(6), { type: "wide", yaw: 25, requiredIds: ["a", "b"] });
    expect(frame(wide)).toEqual(frame(look(...pair(6), { type: "wide", yaw: 25 })));
  });

  it("needs review when they are not in the scene at all", () => {
    const view = look(...pair(1.6), { requiredIds: ["a", "d"] });
    expect(view.status).toBe("Needs review");
    expect(view.issues).toEqual(["Dana: required in this shot, but not placed in this scene. Generate the scenes again, or accept the shot without them."]);
    expect(issueCode(view.issues[0])).toEqual({ code: "required-absent", names: ["Dana"] });
    expect(findings(view.production, view.scene, [{ shotId: "shot", failed: false, missing: [], reasons: view.issues, notes: [] }])[0]).toMatchObject({ code: "required-absent", characterIds: [] });
  });

  it("attaches their reference image and stops the Flow prompt", () => {
    const view = look(...enclosed, { requiredIds: ["a", "b"] }), version = view.production.locations[0].versions[0];
    expect(missingCharacters(view.observation)).toEqual(["Bo"]);
    const characterImages = Object.fromEntries(people.map(({ id }) => [id, { path: id, direction: "" }])), observation = { ...view.observation, objects: [], actors: view.observation.actors.map(entry => ({ view: "in profile", screen: "centre", ...entry })) };
    const attachments = shotAttachments({ version, scene: view.scene, shot: view.shot, characters: people, characterImages, props, observation, blockingFilename: "blocking.png" });
    expect(attachments.filter(file => file.role === "character").map(file => file.label)).toEqual(["Ama", "Bo"]);
    const prompt = shotPrompt({ shot: view.shot, space: version.space, observation, attachments });
    expect(prompt).toContain("REVIEW REQUIRED, do not generate yet: Bo must be visible in this shot");
  });
});

describe("a person who is meant to stay unseen", () => {
  const hidden = [yard(spot("left", -1, 0), spot("right", 1, 0), spot("away", 0, -14), part("screen", "wall", [0, 1.5, -13], [6, 3, 0.2])), [actor("a", "left", "b"), actor("b", "right", "a"), actor("c", "away", "a")]];

  it.each(["medium", "close-up", "wide"])("does not hold up or widen a %s shot", type => {
    const view = look(...hidden, { type, requiredIds: ["a", "b"] });
    expect(view.camera.required).toEqual([0, 1]);
    expect(missingCharacters(view.observation)).toEqual([]);
    expect(view.status).toBe("3D ready");
    expect(frame(view)).toEqual(frame(look(hidden[0], hidden[1].slice(0, 2), { type, requiredIds: ["a", "b"] })));
  });

  it.each(["medium", "close-up", "wide"])("requires nobody in a %s shot when the plan says so, even the person it is about", type => {
    for (const focusId of ["", "b"]) {
      const { camera } = look(...hidden, { type, focusId, requiredIds: [] });
      expect([camera.required, camera.subjects, camera.hidden]).toEqual([[], [], []]);
    }
    expect(look(...hidden, { type, focusId: "c", requiredIds: ["a"] }).camera.required).toEqual([0]);
  });

  it("still needs the foreground person an over-shoulder shot is built on", () => {
    expect(look(...hidden, { type: "over-shoulder", shoulderId: "b", requiredIds: ["a"] }).camera.required).toEqual([0, 1]);
  });
});

describe("a plan saved before this", () => {
  it.each([["wide", [0, 1, 2]], ["medium", [0]], ["close-up", [0]], ["over-shoulder", [0, 1]]])("requires what a %s shot always required", (type, required) => {
    const { camera } = look(...group, { type });
    expect(camera.required).toEqual(required);
    expect(camera.subjects).toEqual(type === "wide" ? required : [0]);
  });
});

describe("planning", () => {
  const production = { characters: people, props, scenes: [], locations: [{ id: "yard", name: "Yard", versions: [{ id: "v", space: pair(2)[0], references: [] }] }] };
  const merge = requiredIds => mergeScenes({ scenes: [{ locationId: "yard", action: "They meet.", dialogue: "", lighting: "Day", actors: pair(2)[1], shots: [{ ...shot({}), requiredIds }] }] }, production)[0].shots[0];

  it("asks the director for it on every shot", () => {
    const { properties, required } = sceneSchema.properties.scenes.items.properties.shots.items;
    expect(properties.requiredIds).toMatchObject({ type: "array", items: { type: "string" } });
    expect(required).toContain("requiredIds");
  });
  it("explains it without shot types, names or numbers", () => {
    expect(REQUIRED_RULE).toMatch(/requiredIds/);
    expect(REQUIRED_RULE).not.toMatch(/\b(wide|medium|close-up|over-shoulder)\b|\d/i);
  });
  it("saves the director's list as given, without repeats", () => {
    expect(merge(["b", "a", "b", "d", "stranger"]).requiredIds).toEqual(["b", "a", "d", "stranger"]);
    expect(merge([]).requiredIds).toEqual([]);
    for (const given of [undefined, "a"]) expect(merge(given)).not.toHaveProperty("requiredIds");
  });
  it("reports an ID that is no character instead of dropping it", () => {
    const view = look(...pair(1.6), { requiredIds: ["a", "stranger"] });
    expect(view.status).toBe("Needs review");
    expect(view.issues.map(message => issueCode(message)?.code)).toEqual(["required-absent"]);
  });
});

describe("what else reads a shot", () => {
  it("checks the hands of a person a close shot must also show", () => {
    const [space, [first, second]] = pair(1.6), actors = [first, { ...second, held: { propId: "cup", hold: "carry" }, freeHands: "both" }];
    const { production, scene } = look(space, actors, {});
    const conflicts = requiredIds => handConflicts(production, scene, shot({ type: "close-up", unshown: ["Bo waves"], ...(requiredIds ? { requiredIds } : {}) }));
    expect(conflicts()).toEqual([]);
    expect(conflicts(["a", "b"])).toHaveLength(1);
  });
  it("does not let a repair ask for fewer people, and reports the list to a developer", () => {
    const { production } = look(...pair(1.6), { requiredIds: ["a", "b"] }), after = structuredClone(production);
    after.scenes[0].shots[0].requiredIds = ["a"];
    expect(intentProblems(production, after, "s")).toHaveLength(1);
    expect(bugReport(production, "s", { cause: "code", certainty: "suspected", route: "defect-report", code: null, characterIds: [], shotIds: ["shot"], keys: [], fields: [], ruledOut: [], evidence: [] })).toContain('"requiredIds"');
  });
});
