import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { CAMERA_HEIGHTS, CAMERA_SIDES, cameraIntent, FRAMINGS, wishText } from "./camera-rules.js";
import { CAMERA_RULE, mergeScenes, sceneSchema } from "./model.ts";
import { shotPrompt } from "./prompts.js";
import { allowedFields } from "./repair.ts";
import { explain, issueCode } from "./review-issues.ts";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const spot = (id, x, z) => part(id, "platform", [x, 0.01, z], [0.7, 0.02, 0.7]);
const yard = (...parts) => compileSpace({ setting: "exterior", bounds: [60, 8, 60], camera: { position: [0, 2, 14], target: [0, 1, 0], fov: 42 },
  parts: [part("ground", "ground", [0, -0.1, 0], [60, 0.2, 60]), ...parts] }, "yard", "Yard");
const people = [{ id: "a", name: "Ama" }, { id: "b", name: "Bo" }];
const props = [{ id: "cup", name: "Cup", description: "", handheld: { shape: "vessel", size: 0.12, grip: "one-hand", color: "" } }];
const actor = (characterId, partId, facingId = "", extra = {}) => ({ characterId, partId, placement: "on", pose: "stand", facingId, ...extra });
const shot = extra => ({ id: "shot", action: "Ama waits.", unshown: [], type: "medium", focusId: "a", shoulderId: "", requiredIds: ["a"], yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 3, ...extra });

function look(space, actors, given) {
  const result = resolveShot(space, { lighting: "", actors }, shot(given), people, props), { position, target, fov } = result.camera;
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 200);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  const bounds = result.actors.map(entry => actorBounds(buildActor(entry)));
  const share = (index, region = "body") => { const seen = projectBounds(bounds[index][region], camera); return seen.visible ? seen.height : 0; };
  const [person] = result.actors;
  const angle = person && Math.abs(Math.atan2(Math.sin(Math.atan2(position[0] - person.position[0], position[2] - person.position[2]) - person.rotationY), Math.cos(Math.atan2(position[0] - person.position[0], position[2] - person.position[2]) - person.rotationY))) * 180 / Math.PI;
  return { ...result, share, angle, inside: (index, region) => projectBounds(bounds[index][region], camera).inside, distance: index => camera.position.distanceTo(bounds[index].center) };
}
const frame = ({ camera: { position, target, fov } }) => [...position, ...target, fov].map(value => Number(value.toFixed(4)));
const alone = [actor("a", "spot")], place = yard(spot("spot", 0, 0));
const met = view => { expect(view.camera.conflicts).toEqual([]); expect(view.camera.review).toEqual([]); };

describe("a wished angle", () => {
  const ranges = { front: [0, 32], "three-quarter": [20, 70], profile: [62, 118], behind: [118, 180] };
  it.each(CAMERA_SIDES)("stands on the side asked for: %s", side => {
    for (const type of ["wide", "medium", "close-up"]) {
      const view = look(place, alone, { type, camera: { side } });
      met(view);
      expect(view.angle, type).toBeGreaterThanOrEqual(ranges[side][0]);
      expect(view.angle, type).toBeLessThanOrEqual(ranges[side][1]);
      expect(view.warnings.join()).not.toMatch(/turned away/);
    }
  });
  it.each(CAMERA_HEIGHTS)("stands at the height asked for: %s", height => {
    const view = look(place, alone, { camera: { height } }), [, from] = view.camera.position, [, to] = view.camera.target;
    met(view);
    if (height === "low") expect(from).toBeLessThan(to);
    if (height === "high" || height === "overhead") expect(from).toBeGreaterThan(to + (height === "high" ? 0.3 : 1));
    expect(from).toBeGreaterThan(0.1);
  });
});

it("looks up from the ground it stands on when the place also has lower ground", () => {
  const space = yard(part("upper", "ground", [0, 0.7, 0], [30, 1.4, 30]), part("spot", "platform", [0, 1.41, 0], [0.7, 0.02, 0.7]));
  for (const framing of ["in-place", "whole", "waist-up"]) {
    const view = look(space, alone, { camera: { height: "low", framing } });
    met(view);
    expect(view.camera.position[1]).toBeGreaterThan(1.4);
    expect(view.camera.position[1]).toBeLessThan(view.camera.target[1]);
  }
});

describe("a wished framing", () => {
  it("sizes the subject from small in the place to a face, whatever the shot type", () => {
    for (const type of ["wide", "medium", "close-up"]) {
      const shares = ["in-place", "whole", "knees-up", "waist-up", "chest-up", "face"].map(framing => { const view = look(place, alone, { type, camera: { framing } }); met(view); return view.share(0); });
      expect(shares).toEqual([...shares].sort((x, y) => x - y));
      expect(shares[0]).toBeLessThan(0.3);
      expect(shares.at(-1)).toBeGreaterThan(3);
    }
  });
  it("may cut off the head on purpose, without asking for it back", () => {
    for (const framing of ["hands", "feet"]) {
      const view = look(place, alone, { camera: { framing } });
      met(view);
      expect(view.inside(0, "head")).toBe(false);
      expect(view.camera.subjects).toEqual([]);
      expect(view.warnings.join()).not.toMatch(/Ama|cropped/);
    }
  });
  it("fills the frame with a tiny prop instead of the arm that holds it", () => {
    const holder = [actor("a", "spot", "", { held: { propId: "cup", hold: "carry" } })], given = { type: "close-up", focusId: "cup", requiredIds: [] };
    const usual = look(place, holder, given), view = look(place, holder, { ...given, camera: { framing: "whole" } });
    met(view);
    expect(view.share(0, "held")).toBeGreaterThan(usual.share(0, "held") * 1.5);
  });
  it("keeps the subject's size when someone far away also has to be seen", () => {
    const space = yard(spot("spot", 0, 0), spot("far", 0, -9)), pair = [actor("a", "spot", "b"), actor("b", "far", "a")];
    const usual = look(space, pair, { type: "wide", focusId: "b", requiredIds: ["a", "b"] }), view = look(space, pair, { type: "wide", focusId: "b", requiredIds: ["a", "b"], camera: { framing: "whole" } });
    met(view);
    expect(view.share(1)).toBeGreaterThan(Math.max(0.5, usual.share(1)));
    expect(view.camera.hidden).toEqual([]);
    expect(view.share(0)).toBeGreaterThan(0);
  });
  it("applies to an object, and reports a framing an object does not have", () => {
    const space = yard(part("jar", "prop", [0, 0.3, 0], [0.4, 0.6, 0.4])), given = { type: "close-up", focusId: "jar", requiredIds: [] };
    const far = look(space, [], { ...given, camera: { framing: "in-place", height: "high" } }), near = look(space, [], { ...given, camera: { framing: "whole" } });
    met(far); met(near);
    const distance = view => Math.hypot(...view.camera.position) * Math.tan(view.camera.fov * Math.PI / 360);
    expect(distance(far)).toBeGreaterThan(distance(near) * 2);
    expect(look(space, [], { ...given, camera: { framing: "face" } }).camera.conflicts).toEqual([expect.stringContaining("jar as a face")]);
  });
  it("can raise the view of a place without people", () => {
    const view = look(place, [], { type: "wide", focusId: "", requiredIds: [], camera: { height: "high" } });
    met(view);
    expect(view.camera.position[1]).toBeGreaterThan(5);
  });
});

describe("wished composition", () => {
  it("puts a person or a part in front of the subject", () => {
    const space = yard(spot("spot", 0, 0), spot("near", 0.4, 3), part("post", "pillar", [-3, 1.25, 0.5], [0.3, 2.5, 0.3]));
    const pair = [actor("a", "spot", "b"), actor("b", "near", "a")];
    const past = look(space, pair, { camera: { foregroundId: "b" } });
    met(past);
    expect(past.distance(1)).toBeLessThan(past.distance(0));
    expect(past.share(1)).toBeGreaterThan(0);
    expect(past.warnings.join()).not.toMatch(/fills much of the frame|mostly hidden/);
    const post = look(space, pair, { camera: { foregroundId: "post" } });
    met(post);
    expect(Math.hypot(post.camera.position[0] + 3, post.camera.position[2] - 0.5)).toBeLessThan(post.distance(0));
  });
  it("looks through an opening", () => {
    const walls = [part("left", "wall", [-2.2, 1.4, 2], [3, 2.8, 0.2]), part("right", "wall", [2.2, 1.4, 2], [3, 2.8, 0.2])];
    const view = look(yard(spot("spot", 0, 0), ...walls, part("doorway", "opening", [0, 1.2, 2], [1.4, 2.4, 0.2], { usable: "passable" })), alone, { camera: { foregroundId: "doorway" } });
    met(view);
    expect(view.camera.position[2]).toBeGreaterThan(2);
  });
  it("measures the side of a wide shot of several people from the opening it is about", () => {
    const pair = [actor("a", "spot", "b"), actor("b", "side", "a")];
    for (const [frontDeg, x, z] of [[0, 0, 1], [90, 1, 0]]) {
      const doorway = part("doorway", "opening", [0, 1.2, -2], [1.4, 2.4, 0.2], { usable: "passable", yawDeg: frontDeg, frontDeg });
      const view = look(yard(spot("spot", -0.6, 0), spot("side", 0.6, 0), doorway), pair, { type: "wide", focusId: "doorway", requiredIds: ["a", "b"], camera: { side: "front" } });
      met(view);
      expect(view.camera.directed).toContain("doorway from the front");
      const [cameraX, , cameraZ] = view.camera.position, across = cameraX, along = cameraZ + 2;
      expect((across * x + along * z) / Math.hypot(across, along)).toBeGreaterThan(Math.cos(32 * Math.PI / 180) - 0.001);
      expect([view.share(0), view.share(1)].every(share => share > 0)).toBe(true);
    }
  });
  it("leaves someone partly hidden and does not call it a fault", () => {
    const space = yard(spot("spot", 0, 0), spot("side", 1.2, 0.3)), pair = [actor("a", "spot", "b"), actor("b", "side", "a")];
    const view = look(space, pair, { type: "close-up", requiredIds: ["a", "b"], camera: { concealedIds: ["b"] } });
    met(view);
    expect(view.inside(1, "body")).toBe(false);
    expect(view.camera.subjects).toEqual([0]);
    expect(view.warnings.join()).not.toMatch(/Bo/);
  });
});

describe("a wish in a large or uneven place", () => {
  it.each(["high", "overhead"])("keeps the shoulder in front when a %s camera cannot", height => {
    const view = look(yard(spot("near", -3, -3), spot("away", 4, 5)), [actor("a", "near", "b", { pose: "sit-floor" }), actor("b", "away", "a", { pose: "kneel" })], { type: "over-shoulder", shoulderId: "b", requiredIds: ["a", "b"], camera: { height } });
    expect(view.share(1)).toBeGreaterThan(0.3);
    expect(view.share(0)).toBeGreaterThan(0.1);
    expect(view.camera.conflicts).toEqual([expect.stringContaining("camera")]);
  });

  it("says when a wide shot does not show the thing it is about", () => {
    const behind = part("lamp", "prop", [0, 0.5, 25], [0.4, 1, 0.4]), lost = expect.stringContaining("lamp in view");
    const given = { type: "wide", focusId: "lamp", requiredIds: [] };
    expect(look(yard(behind), [], given).camera.conflicts).toEqual([lost]);
    expect(look(yard(part("lamp", "prop", [0, 0.5, 0], [0.4, 1, 0.4])), [], given).camera.conflicts ?? []).toEqual([]);
    expect(look(yard(behind), [], { ...given, camera: { height: "high" } }).camera.conflicts).toEqual([lost]);
  });

  it("raises and widens the view of a place whose ground the shot is about", () => {
    const town = compileSpace({ setting: "exterior", bounds: [400, 60, 400], camera: { position: [-1, 2.6, 31], target: [3, 2.6, -40], fov: 48 },
      parts: [part("ground", "ground", [0, -0.1, 0], [400, 0.2, 400], { usable: "stand" }), part("square", "ground", [0, 0.02, 0], [19, 0.04, 44], { usable: "stand" })] }, "town", "Town");
    for (const height of ["eye-level", "high"]) {
      const view = look(town, [actor("a", "ground")], { type: "wide", focusId: "square", requiredIds: [], camera: { height, framing: "in-place" } });
      met(view);
      expect(view.camera.directed).toContain("Town small in the place");
    }
  });

  it("looks past the shoulder of someone high above the subject", () => {
    const space = yard(part("crag", "platform", [-14, 3, -10], [4, 6, 4]), spot("spot", 12, 12));
    const view = look(space, [actor("a", "spot"), actor("b", "crag", "a", { pose: "sit-floor" })], { type: "over-shoulder", shoulderId: "b", requiredIds: ["a", "b"], camera: { height: "high", framing: "in-place" } });
    expect(view.share(1)).toBeGreaterThan(0.3);
    expect(view.distance(1)).toBeLessThan(6);
    expect(view.share(0)).toBeGreaterThan(0.1);
    expect(view.camera.conflicts.join()).not.toMatch(/foreground/);
  });
});

describe("a wish the place does not allow", () => {
  const box = [part("back", "wall", [0, 2, -1], [2.2, 4, 0.2]), part("left", "wall", [-1, 2, 0], [0.2, 4, 2.2]), part("right", "wall", [1, 2, 0], [0.2, 4, 2.2])];
  it("is reported, and the plan and the subject stay", () => {
    const space = yard(spot("spot", 0, 0), ...box), view = look(space, alone, { camera: { side: "behind", framing: "whole" } }), plain = look(space, alone, {});
    expect(view.camera.conflicts.length).toBeGreaterThan(0);
    for (const text of view.camera.conflicts) {
      expect(view.camera.review).toContain(text);
      expect(issueCode(text)?.code).toBe("camera-wish");
      expect(explain(text)).toMatchObject({ title: "Camera", expected: expect.stringContaining("Planned:") });
    }
    expect(view.actors).toEqual(plain.actors);
    expect(view.camera.hidden).toEqual([]);
  });
  it("names people and values that do not exist", () => {
    const view = look(place, alone, { camera: { side: "sideways", height: "low", foregroundId: "b", concealedIds: ["ghost"] } });
    expect(view.camera.conflicts).toEqual([expect.stringContaining('side "sideways"'), expect.stringContaining('"ghost"'), expect.stringContaining("Bo in the foreground")]);
    expect(view.camera.directed).toEqual(["a low camera looking up"]);
  });
});

describe("what wishes must not touch", () => {
  const wish = { camera: { side: "behind", height: "high", framing: "face" } };
  it.each([["yaw", { yaw: 20 }], ["height", { height: 0.4 }], ["distance", { distance: 1.3 }], ["fov", { fov: 40 }], ["an approved repair", { view: "left" }]])("a camera set by hand: %s", (_, manual) => {
    expect(frame(look(place, alone, { ...manual, ...wish }))).toEqual(frame(look(place, alone, manual)));
  });
  it("a shot whose plan leaves the camera open", () => {
    for (const camera of [undefined, {}, { side: "auto", height: "", framing: "auto", foregroundId: "", concealedIds: [] }]) expect(frame(look(place, alone, { camera }))).toEqual(frame(look(place, alone, {})));
  });
  it("lets no repair replace the director's camera", () => {
    const target = [{ key: "k", code: "hidden-character", shotId: "shot", characterIds: ["a"], message: "" }], scene = camera => ({ actors: alone, shots: [shot({ camera })] });
    expect(allowedFields(scene(undefined), target, "shot").views).toEqual(["shot"]);
    expect(allowedFields(scene({ side: "behind" }), target, "shot").views).toEqual([]);
  });
});

describe("planning", () => {
  const production = { characters: people, props, scenes: [], locations: [{ id: "yard", name: "Yard", versions: [{ id: "v", space: place, references: [] }] }] };
  const merge = camera => mergeScenes({ scenes: [{ locationId: "yard", action: "", dialogue: "", lighting: "Day", actors: alone, shots: [{ ...shot({}), camera }] }] }, production)[0].shots[0];
  it("saves only what the director asked for, as given", () => {
    expect(merge({ side: "auto", height: "low", framing: "auto", foregroundId: "", concealedIds: [] }).camera).toEqual({ height: "low" });
    expect(merge({ side: "upside-down", height: "auto", framing: "auto", foregroundId: "b", concealedIds: ["b", "b"] }).camera).toEqual({ side: "upside-down", foregroundId: "b", concealedIds: ["b"] });
    for (const camera of [undefined, null, "low", { side: "auto" }]) expect(merge(camera)).not.toHaveProperty("camera");
    expect(cameraIntent({ side: " auto " })).toBeUndefined();
  });
  it("offers every value with a way to leave it open, and prescribes none", () => {
    const { camera } = sceneSchema.properties.scenes.items.properties.shots.items.properties;
    expect(camera.properties.side.enum).toEqual(["auto", ...CAMERA_SIDES]);
    expect(camera.properties.height.enum).toEqual(["auto", ...CAMERA_HEIGHTS]);
    expect(camera.properties.framing.enum).toEqual(["auto", ...FRAMINGS]);
    for (const value of [...CAMERA_SIDES, ...CAMERA_HEIGHTS, ...FRAMINGS]) expect(CAMERA_RULE).toContain(value);
    expect(CAMERA_RULE).not.toMatch(/\b(\d+|must|always|never|at least|at most)\b/i);
  });
  it("tells the image prompt and the editor what was chosen", () => {
    const observation = { actors: [], objects: [], surfaces: [], spatialRelationships: [], keyLight: "" }, prompt = extra => shotPrompt({ shot: shot({}), space: { ...place, lightingNote: "Day" }, observation: { ...observation, ...extra }, attachments: [] });
    expect(prompt({ directed: ["a low camera looking up"] })).toContain("Camera, chosen on purpose: a low camera looking up.");
    expect(prompt({})).not.toContain("Camera, chosen on purpose");
    const actors = [{ name: "Ama", pose: "stand", view: "in profile facing screen-left", inFrame: true, region: "centre", bodyParts: [] }];
    const side = prompt({ actors, directed: ["Ama in three-quarter view", "Shrine from the front", "Ama from the knees up"] });
    expect(side).toContain("Camera, chosen on purpose: Shrine from the front; Ama from the knees up.");
    expect(side).toContain("- Ama (standing, in profile facing screen-left) at centre.");
    expect(wishText({ height: "low", framing: "waist-up", concealedIds: ["b"] }, () => "Bo")).toBe("low, waist up, Bo partly hidden");
    expect(wishText(undefined, String)).toBe("");
  });
});

describe("the side of each person in a shot of several people", () => {
  const facing = [actor("a", "left", "b"), actor("b", "right", "a")], apart = yard(spot("left", -1.2, 0), spot("right", 1.2, 0));
  const sides = view => view.camera.directed.filter(text => /from the front|three-quarter|profile|from behind/.test(text));
  const both = { type: "wide", requiredIds: ["a", "b"] };

  it("names what the frame shows of each, not the wished side for all", () => {
    const view = look(apart, facing, { ...both, camera: { side: "behind" } });
    expect(view.camera.conflicts).toEqual([]);
    expect(view.angle).toBeGreaterThanOrEqual(118);
    expect(sides(view)).toEqual(["Ama from behind", expect.stringMatching(/^Bo (from the front|in three-quarter view)$/)]);
  });

  it("follows the person in focus", () => {
    const view = look(apart, facing, { ...both, focusId: "b", camera: { side: "behind" } });
    expect(view.angle).toBeLessThanOrEqual(70);
    expect(sides(view)).toEqual([expect.stringMatching(/^Ama (from the front|in three-quarter view)$/), "Bo from behind"]);
  });

  it("gives both the same side when they face the same way", () => {
    const row = [actor("a", "left", "goal"), actor("b", "right", "goal")];
    const view = look(yard(spot("left", -0.6, 0), spot("right", 0.6, 0), part("goal", "prop", [0, 0.5, 12], [1, 1, 1])), row, { ...both, camera: { side: "behind" } });
    expect(sides(view)).toEqual(["Ama from behind", "Bo from behind"]);
  });

  it("names only the person in focus when the side cannot be met", () => {
    const wall = part("wall", "wall", [-2, 2, 0], [0.3, 4, 40]);
    const view = look(yard(spot("left", -1.2, 0), spot("right", 1.2, 0), wall), facing, { ...both, camera: { side: "behind" } });
    for (const text of view.camera.conflicts) expect(text).not.toMatch(/Ama and Bo/);
  });
});

describe("an incomplete plan", () => {
  const space = place, base = { script: "", characters: people, props, scenes: [], locations: [
    { id: "yard", name: "Yard", description: "", activeVersionId: "v1", versions: [{ id: "v1", references: [], space }] },
    { id: "bare", name: "Bare hill", description: "", versions: [] }] };
  const scene = extra => ({ locationId: "yard", action: "", dialogue: "", lighting: "Day", actors: alone, shots: [shot({})], ...extra });
  const merge = (...scenes) => () => mergeScenes({ scenes }, base);

  it("needs a scene, and a shot in every scene, in the schema", () => {
    expect(sceneSchema.properties.scenes.minItems).toBe(1);
    const { shots, actors } = sceneSchema.properties.scenes.items.properties;
    expect(shots.minItems).toBe(1);
    expect(shots.maxItems).toBeUndefined();
    expect(actors.minItems).toBeUndefined();
  });

  it("says which scenes have no shots", () => {
    expect(merge(scene({ shots: [] }))).toThrow("The AI plan is incomplete: scene 1 of 1 has no shots.");
    expect(merge(scene(), scene({ shots: [] }), scene({ shots: undefined }))).toThrow("The AI plan is incomplete: scenes 2 and 3 of 3 have no shots.");
  });

  it("tells a missing scene, list, location and 3D version apart", () => {
    expect(merge()).toThrow("The AI plan is incomplete: it has no scenes.");
    expect(() => mergeScenes({}, base)).toThrow("The AI plan is incomplete: it has no scenes.");
    expect(merge(scene({ actors: undefined }))).toThrow("The AI plan is incomplete: scene 1 of 1 has no list of characters.");
    expect(merge(scene({ locationId: "moon" }))).toThrow("Scene 1 of the AI plan uses a location that is not in this project.");
    expect(merge(scene({ locationId: "bare" }))).toThrow("Scene 1 takes place in Bare hill, which has no 3D version yet.");
  });

  it("accepts one shot, a scene without people and a plan without camera wishes", () => {
    expect(merge(scene({ actors: [] }))()[0].shots).toHaveLength(1);
    expect(merge(scene())()[0].shots[0].camera).toBeUndefined();
  });
});
