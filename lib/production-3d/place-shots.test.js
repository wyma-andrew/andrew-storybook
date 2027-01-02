import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { meshesOf, seenPixels } from "./camera-search.js";
import { buildDisplayPart } from "./display-part.js";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { explain } from "./review-issues.ts";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";
import { stageScene } from "./staging.js";

const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const camera = { position: [0, 5, 17], target: [0, 2.5, 0], fov: 45 };
/** A quay seen from its near end. The middle of the ground lies far behind the sea wall. */
const quay = (parts = [], view = camera, groundZ = -70) => compileSpace({ setting: "exterior", bounds: [200, 30, 200], camera: view, parts: [
  part("ground", "ground", [0, -0.1, groundZ], [200, 0.2, 200]), part("crate", "prop", [-3.5, 0.4, 1], [0.8, 0.8, 0.8]), part("barrel", "prop", [3.5, 0.4, -1], [0.8, 0.8, 0.8]),
  part("sea-wall", "wall", [0, 2, -45], [120, 4, 1]), part("beacon", "pillar", [9, 8, -52], [4, 16, 4]), ...parts,
] }, "quay", "Quay");
const people = ["a", "b", "c", "d"].map(id => ({ id, name: id.toUpperCase() }));
const actor = (characterId, partId, extra = {}) => ({ characterId, partId, placement: "on", pose: "stand", facingId: "", ...extra });
const walker = (characterId = "c", extra = {}) => actor(characterId, "ground", { pose: "walk", travel: {}, ...extra });
const sellers = [actor("a", "crate", { placement: "right" }), actor("b", "barrel", { placement: "left" })];
const stage = (space, ...actors) => Object.fromEntries(stageScene(space, { lighting: "", actors }, people, []).actors.map(entry => [entry.name.toLowerCase(), entry]));
const apart = (one, other) => Math.hypot(one.position[0] - other.position[0], one.position[2] - other.position[2]);

describe("someone planned on a ground whose middle is far from the scene", () => {
  it("starts near the others, in any order", () => {
    for (const actors of [[...sellers, walker()], [walker(), ...sellers]]) {
      const { a, b, c } = stage(quay(), ...actors);
      for (const other of [a, b]) {
        expect(apart(c, other)).toBeLessThan(10);
        expect(apart(c, other)).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it("does not measure from another one without a spot, or from someone who waits for them", () => {
    const { a, c, d } = stage(quay(), walker("c"), walker("d"), sellers[0]);
    expect(apart(c, a)).toBeLessThan(10);
    expect(apart(d, a)).toBeLessThan(10);
    const pair = stage(quay(), actor("b", "ground", { facingId: "c" }), walker("c"), sellers[0]);
    expect(apart(pair.c, pair.a)).toBeLessThan(10);
    expect(apart(pair.b, pair.c)).toBeLessThan(6);
  });

  it("stays on the side of a wall where the others are", () => {
    const space = quay([part("fence", "wall", [-3.5, 1.5, -0.4], [30, 3, 0.2]), part("boat", "prop", [-3.5, 0.5, 9], [2, 1, 2])]);
    const { a, c } = stage(space, sellers[0], walker("c", { facingId: "boat" }));
    expect(a.position[2]).toBeGreaterThan(0);
    expect(c.position[2]).toBeGreaterThan(0);
    expect(apart(a, c)).toBeLessThan(10);
  });

  it.each([["one person", ["c"]], ["a pair", ["c", "d"]]])("starts %s in the open, not under the roof behind the only other person", (_, ids) => {
    const roof = part("shed-roof", "roof", [-6.5, 3, 4], [6, 0.2, 8]);
    const walkers = ids.map((id, index) => walker(id, { facingId: index ? ids[0] : "beacon" }));
    const staged = stage(quay([roof]), ...walkers, sellers[0]);
    for (const id of ids) {
      const [x, , z] = staged[id].position;
      expect(Math.abs(x + 6.5) < 3 && Math.abs(z - 4) < 4).toBe(false);
      expect(apart(staged[id], staged.a)).toBeLessThan(10);
    }
  });

  it("starts a pair where the location image sees them, not behind a house", () => {
    const house = part("house", "wall", [-4, 2, 5.5], [3, 4, 0.5]);
    const { c, d } = stage(quay([house]), walker("c", { facingId: "beacon" }), walker("d", { facingId: "c" }), sellers[0]);
    for (const { position: [x, , z] } of [c, d]) {
      const share = (17 - 5.5) / (17 - z);
      expect(z < 5.5 && Math.abs(x * share + 4) < 1.5).toBe(false);
    }
  });

  it("still starts near the others when a roof covers everything around them", () => {
    const { a, c } = stage(quay([part("hall-roof", "roof", [0, 6, 0], [60, 0.2, 60])]), sellers[0], walker());
    expect(apart(a, c)).toBeLessThan(10);
  });

  it("starts where the location image looks when nobody else is there", () => {
    const { c } = stage(quay(), walker());
    expect(Math.hypot(c.position[0], c.position[2])).toBeLessThan(6);
  });

  it.each([["who face each other", "c"], ["of whom one faces the other", ""]])("keeps a pair %s together, near the others and on their side of a wall", (_, back) => {
    const pair = [actor("c", "ground", { facingId: "d" }), actor("d", "ground", { facingId: back })];
    const space = quay([part("fence", "wall", [-3.5, 1.5, -0.4], [30, 3, 0.2])]);
    for (const actors of [[...pair, sellers[0]], [sellers[0], ...pair]]) {
      const { a, c, d } = stage(space, ...actors);
      for (const entry of [c, d]) {
        expect(apart(entry, a)).toBeLessThan(10);
        expect(entry.position[2]).toBeGreaterThan(0);
      }
      expect(apart(c, d)).toBeCloseTo(0.8);
      expect(Math.sin(c.rotationY) * (d.position[0] - c.position[0]) + Math.cos(c.rotationY) * (d.position[2] - c.position[2])).toBeCloseTo(0.8);
    }
    const alone = stage(quay(), ...pair);
    expect(apart(alone.c, alone.d)).toBeCloseTo(0.8);
    expect(Math.hypot(alone.c.position[0], alone.c.position[2])).toBeLessThan(6);
  });

  it("does not put someone who came from elsewhere, and now stands, in the middle", () => {
    const { a, c } = stage(quay(), sellers[0], actor("c", "ground", { travel: { from: [6, 6] } }));
    expect(apart(a, c)).toBeLessThan(10);
  });

  it("keeps the middle when it is near", () => {
    const { c } = stage(quay([], camera, -6), ...sellers, walker());
    expect(c.position[0]).toBeCloseTo(0);
    expect(c.position[2]).toBeCloseTo(-6);
  });

  it("keeps a saved mark and a known start", () => {
    expect(stage(quay(), ...sellers, walker("c", { mark: [30, -80] })).c.position.map(Math.round)).toEqual([30, 0, -80]);
    expect(apart(stage(quay(), ...sellers, walker("c", { travel: { from: [20, -20] } })).c, { position: [20, 0, -20] })).toBeLessThan(9);
  });
});

const props = [{ id: "bead", name: "Bead", description: "", handheld: { shape: "small", size: 0.05, grip: "one-hand", color: "" } }, { id: "jar", name: "Jar", description: "", handheld: { shape: "vessel", size: 0.5, grip: "two-hands", color: "" } }];
const shot = extra => ({ id: "shot", action: "", unshown: [], type: "wide", focusId: "beacon", shoulderId: "", requiredIds: ["a", "b"], yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 3, ...extra });
function look(space, actors, given) {
  const result = resolveShot(space, { lighting: "", actors }, shot(given), people, props), { position, target, fov } = result.camera;
  const view = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 200);
  view.position.set(...position); view.lookAt(...target); view.updateMatrixWorld();
  const roots = space.parts.filter(entry => entry.kind !== "opening").map(entry => { const root = buildDisplayPart(entry, space.parts); root.updateMatrixWorld(true); return root; });
  const shows = id => seenPixels(meshesOf(roots.find(root => root.name === id), () => true), roots.filter(root => root.name !== id), view).pixels >= 10;
  const bodies = result.actors.map(entry => { const root = buildActor(entry); root.updateMatrixWorld(true); return root; });
  const open = index => { const { pixels, open: all } = seenPixels(meshesOf(bodies[index], mesh => mesh.name !== "held"), [...roots, ...bodies.filter((_, other) => other !== index)], view); return pixels / all; };
  const heldPixels = index => seenPixels(meshesOf(bodies[index], mesh => mesh.name === "held"), [...roots, ...bodies.filter((_, other) => other !== index), ...meshesOf(bodies[index], mesh => mesh.name !== "held")], view).pixels;
  const share = id => seenPixels(meshesOf(roots.find(root => root.name === id), () => true), roots.filter(root => root.name !== id), view).pixels / 57600;
  const size = index => { const { inside, height } = projectBounds(actorBounds(buildActor(result.actors[index])).body, view); return inside ? height : 0; };
  return { ...result, shows, size, open, heldPixels, share, tilt: Math.asin((position[1] - target[1]) / Math.hypot(...position.map((value, axis) => value - target[axis]))) * 180 / Math.PI };
}
const frame = ({ camera: { position, target, fov } }) => [...position, ...target, fov].map(value => Number(value.toFixed(3)));
const reference = [...camera.position, ...camera.target, camera.fov];

describe("a wide shot about a distant landmark", () => {
  it("uses the view of the location image when it shows the people and the landmark", () => {
    const view = look(quay(), sellers, {});
    expect(frame(view)).toEqual(reference);
    expect(view.shows("beacon")).toBe(true);
    expect(view.camera.review).toEqual([]);
    expect(view.camera.required).toEqual([0, 1]);
  });

  it("frames the people, and says so, when that view does not show the landmark", () => {
    const space = quay([part("tower", "pillar", [9, 8, 60], [4, 16, 4])]), view = look(space, sellers, { focusId: "tower" });
    expect(Math.min(view.size(0), view.size(1))).toBeGreaterThan(0.14);
    expect(view.camera.review).toEqual(["Camera — planned tower in view, but the frame does not show it."]);
    expect(explain(view.camera.review[0]).title).toBe("Camera");
  });

  it("frames the people when that view hides or loses one of them", () => {
    for (const space of [quay([part("screen", "wall", [-2, 1.5, 4], [3, 3, 0.2])]), quay([], { ...camera, position: [0, 12, 60] })]) {
      const view = look(space, sellers, {});
      expect(frame(view)).not.toEqual(frame({ camera: space.analysisCamera }));
      expect(Math.min(view.size(0), view.size(1))).toBeGreaterThan(0.14);
    }
  });

  it.each([2, 3])("does not hide %i walkers behind each other", count => {
    const walkers = ["a", "b", "c"].slice(0, count), view = look(quay(), walkers.map(id => walker(id)), { requiredIds: walkers });
    expect(frame(view)).toEqual(reference);
    for (const index of walkers.keys()) expect(view.open(index)).toBeGreaterThan(0.9);
  });

  it("leaves that view when someone stands behind another person there", () => {
    const view = look(quay(), [walker("a", { mark: [0, 1.2] }), walker("b", { mark: [0, 0] })], {});
    expect(frame(view)).not.toEqual(reference);
    for (const index of [0, 1]) expect(view.open(index)).toBeGreaterThan(2 / 3);
  });

  it("needs a held prop to be seen, as any wide shot does", () => {
    const holding = propId => [{ ...sellers[0], facingId: "barrel", held: { propId, hold: "carry" } }, sellers[1]];
    for (const given of [{}, { camera: { height: "high" } }]) {
      const small = look(quay(), holding("bead"), given);
      expect(small.camera.heldRequired).toMatchObject([{ index: 0, name: "Bead" }]);
      expect(frame(small)).not.toEqual(reference);
    }
    const large = look(quay(), holding("jar"), {});
    expect(large.camera.heldRequired).toMatchObject([{ index: 0, name: "Jar" }]);
    expect(frame(large)).toEqual(reference);
    expect(large.heldPixels(0)).toBeGreaterThanOrEqual(10);
  });

  it("measures a long landmark to its nearest point", () => {
    const space = quay([part("long-wall", "wall", [38, 2, -5], [90, 4, 0.5])]);
    expect(frame(look(space, sellers, { focusId: "long-wall" }))).toMatchInlineSnapshot(`
      [
        -17.009,
        5.881,
        -1.895,
        17.686,
        1.005,
        -1.895,
        42,
      ]
    `);
  });

  it("keeps a near landmark as it was", () => {
    const space = quay([part("post", "pillar", [0, 2, -5], [0.5, 4, 0.5])]);
    expect(frame(look(space, sellers, { focusId: "post" }))).toMatchInlineSnapshot(`
      [
        0,
        2.237,
        6.873,
        0,
        1.005,
        -1.895,
        42,
      ]
    `);
  });
});

describe("a height wished for a shot about a distant landmark", () => {
  it("is met when the whole landmark and the people stay in view", () => {
    const view = look(quay([part("hut", "wall", [8, 2, -36], [5, 4, 4])]), sellers, { focusId: "hut", camera: { height: "high" } });
    expect(view.tilt).toBeGreaterThanOrEqual(15);
    expect(view.shows("hut")).toBe(true);
    expect(Math.min(view.size(0), view.size(1))).toBeGreaterThan(0.08);
    expect(view.camera.conflicts).toEqual([]);
  });

  it("keeps the background of the location image as far as the wish allows", () => {
    const space = quay([part("hut", "wall", [8, 2, -36], [5, 4, 4]), part("ridge", "prop", [0, 15, -90], [160, 30, 10])]);
    const plain = look(space, sellers, { focusId: "hut" }), high = look(space, sellers, { focusId: "hut", camera: { height: "high" } });
    expect(frame(plain)).toEqual(reference);
    expect(high.camera.conflicts).toEqual([]);
    expect(high.tilt).toBeGreaterThanOrEqual(15);
    expect(high.share("ridge")).toBeGreaterThan(plain.share("ridge") * 2 / 3);
  });

  it("is reported when it would lose the landmark", () => {
    const view = look(quay(), sellers, { camera: { height: "overhead" } });
    expect(frame(view)).toEqual(reference);
    expect(view.camera.conflicts).toEqual([expect.stringMatching(/^Camera — planned a camera overhead, but the frame /)]);
  });
});

describe("a wish when the view of the location image does not show the landmark", () => {
  it("is followed for the people, and the missing landmark is reported", () => {
    const view = look(quay([part("tower", "pillar", [9, 8, 60], [4, 16, 4])]), sellers, { focusId: "tower", camera: { height: "high" } });
    expect(view.tilt).toBeGreaterThanOrEqual(15);
    expect(view.camera.conflicts).toEqual(["Camera — planned tower in view, but the frame does not show it."]);
  });
});

describe("a wide shot about the ground", () => {
  it("shows the place from its reference view when nobody is required", () => {
    const view = look(quay(), sellers, { focusId: "ground", requiredIds: [] });
    expect(frame(view)).toEqual(reference);
    expect(view.camera.required).toEqual([]);
    const high = look(quay(), sellers, { focusId: "ground", requiredIds: [], camera: { height: "high" } });
    expect(high.tilt).toBeGreaterThanOrEqual(15);
    expect(high.camera.conflicts).toEqual([]);
  });

  it("shows the required people too", () => {
    expect(frame(look(quay(), sellers, { focusId: "ground" }))).toEqual(reference);
  });
});

describe("cameras that do not change", () => {
  it.each([["yaw", { yaw: 20 }], ["height", { height: 1 }], ["distance", { distance: 0.8 }], ["lens", { fov: 50 }], ["repaired side", { view: "left" }], ["saved rules 2", { cameraRules: 2 }], ["no rules", { cameraRules: undefined }]])("%s", (_, extra) => {
    expect(["beacon", "ground"].map(focusId => frame(look(quay(), sellers, { focusId, ...extra })))).toMatchSnapshot();
  });
});
