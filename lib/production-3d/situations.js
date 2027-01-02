import * as THREE from "three";
import { CAMERA_HEIGHTS, CAMERA_SIDES, FRAMINGS, SHOT_TYPES } from "./camera-rules.js";
import { drawnScenery, meshesOf, seenPixels, underground } from "./camera-search.js";
import { cameraInside } from "./camera-frame.js";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { violations } from "./invariants.ts";
import { resolveShot } from "./shot.js";
import { compileSpace, partTop } from "./space.js";

/**
 * Made-up places and plans, combined at random but always the same way, to find faults no story has shown yet.
 * The checks measure the result themselves. They must not ask the camera search what it thinks of its own frame.
 * "Situations sweep" in history/3d-continuity-poc.md.
 */
const part = (id, kind, position, dimensions, extra = {}) => ({ id, name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra });
const place = (id, setting, bounds, camera, parts) => compileSpace({ setting, bounds, camera, parts }, id, id);
const view = (position, target, fov = 45) => ({ position, target, fov });
const tree = (id, x, z, height = 9) => part(id, "tree", [x, height / 2, z], [height * 0.6, height, height * 0.6], { shape: "canopy-tree" });
const STANDING = ["stand", "stand", "walk", "kneel", "sit-floor", "sit-cross-legged", "lie"];
const SEATED = ["sit-seat", "sit-seat", "sit-cross-legged"];
const spot = (partId, placement = "on", poses = STANDING) => ({ partId, placement, poses });

/** `spots` are where people can be planned, `things` what a shot can be about. */
export const PLACES = [
  { space: place("open-field", "exterior", [60, 12, 60], view([0, 2, 14], [0, 1, 0]), [
    part("ground", "ground", [0, -0.1, 0], [60, 0.2, 60]), part("bench", "seat", [0, 0.25, 0], [2, 0.5, 0.6]), part("jar", "prop", [3, 0.4, 2], [0.5, 0.8, 0.5]), tree("old-tree", -6, -4)]),
    spots: [spot("bench", "on", SEATED), spot("bench", "in-front"), spot("jar", "left"), spot("jar", "behind"), spot("old-tree", "right"), spot("old-tree", "in-front")], things: ["ground", "jar", "old-tree"] },
  { space: place("city", "exterior", [300, 40, 300], view([-1, 2.6, 31], [3, 2.6, -40], 48), [
    part("ground", "ground", [0, -0.1, 0], [300, 0.2, 300]), part("market-square", "ground", [0, 0.02, 0], [19, 0.04, 44]), part("stall", "prop", [-6, 0.5, 4], [2, 1, 1]), part("well", "prop", [5, 0.5, -6], [1.4, 1, 1.4], { shape: "cylinder" }),
    part("gate-tower", "wall", [0, 6, -70], [10, 12, 6]), ...[-40, -20, 0, 20, 40].flatMap(z => [-16, 16, -30, 30].map(x => part(`house${x}-${z}`, "wall", [x, 2.5, z], [8, 5, 10])))]),
    spots: [spot("stall", "right"), spot("stall", "left"), spot("well", "left"), spot("well", "in-front"), spot("market-square"), spot("gate-tower", "in-front"), spot("house16-20", "left")], things: ["market-square", "gate-tower", "well"] },
  { space: place("small-room", "interior", [6, 3, 5], view([0, 1.6, 2.3], [0, 1, -1], 60), [
    part("floor", "ground", [0, -0.05, 0], [6, 0.1, 5]), part("back-wall", "wall", [0, 1.5, -2.5], [6, 3, 0.1]), part("left-wall", "wall", [-3, 1.5, 0], [0.1, 3, 5]), part("right-wall", "wall", [3, 1.5, 0], [0.1, 3, 5]), part("ceiling", "ceiling", [0, 3.05, 0], [6, 0.1, 5]),
    part("bed", "platform", [-1.9, 0.25, -1.2], [1.6, 0.5, 2.2]), part("stool", "seat", [1.2, 0.22, -0.8], [0.45, 0.44, 0.45]), part("table", "prop", [1.2, 0.4, 0.4], [1, 0.8, 0.7])]),
    spots: [spot("bed", "on", ["lie", "sit-cross-legged", "sit-floor"]), spot("bed", "right", ["stand", "kneel", "sit-floor"]), spot("stool", "on", SEATED), spot("table", "left", ["stand", "kneel"]), spot("table", "in-front", ["stand", "kneel", "sit-floor"])], things: ["bed", "table"] },
  { space: place("pillared-hall", "interior", [18, 7, 26], view([0, 2, 12], [0, 1.6, -8], 50), [
    part("floor", "ground", [0, -0.05, 0], [18, 0.1, 26]), part("end-wall", "wall", [0, 3.5, -13], [18, 7, 0.2]), part("west-wall", "wall", [-9, 3.5, 0], [0.2, 7, 26]), part("east-wall", "wall", [9, 3.5, 0], [0.2, 7, 26]), part("ceiling", "ceiling", [0, 7.1, 0], [18, 0.2, 26]),
    ...[-8, -4, 0, 4, 8].flatMap(z => [-4, 4].map(x => part(`pillar${x}-${z}`, "pillar", [x, 3.5, z], [0.7, 7, 0.7], { shape: "cylinder" }))),
    part("dais", "platform", [0, 0.5, -10], [7, 1, 4]), part("throne", "seat", [0, 1.25, -10.5], [1.1, 0.5, 0.8]), part("oil-lamp", "prop", [2.4, 0.5, -5], [0.3, 1, 0.3])]),
    spots: [spot("throne", "on", SEATED), spot("dais"), spot("dais", "in-front"), spot("oil-lamp", "left"), spot("pillar4-4", "left"), spot("pillar-4-0", "right"), spot("pillar-4-8", "right")], things: ["throne", "oil-lamp", "floor"] },
  { space: place("forest-rock", "exterior", [70, 20, 70], view([10, 3, 24], [0, 2, 0], 50), [
    part("ground", "ground", [0, -0.1, 0], [70, 0.2, 70]), part("forest-path", "ground", [8, 0.02, 6], [3, 0.04, 40]), part("high-rock", "platform", [-14, 3.2, -8], [7, 6.4, 6]), part("fallen-log", "seat", [6, 0.25, -6], [4, 0.5, 0.6]),
    ...[[-4, 2], [-8, 8], [2, -12], [14, -4], [13, 9], [4, 15], [-18, 4], [18, 16], [-3, -18], [0, 9]].map(([x, z], index) => tree(`tree${index}`, x, z, 11))]),
    spots: [spot("high-rock"), spot("high-rock", "in-front"), spot("forest-path"), spot("fallen-log", "on", SEATED), spot("fallen-log", "in-front"), spot("tree3", "left"), spot("tree0", "right")], things: ["high-rock", "fallen-log", "forest-path"] },
  { space: place("river-steps", "exterior", [90, 20, 90], view([0, 5, 24], [0, 1, -6]), [
    part("bank", "ground", [0, -0.1, 15], [90, 0.2, 40]), part("river", "ground", [0, -1.6, -25], [90, 0.2, 40], { usable: "blocked" }), ...[0, 1, 2, 3].map(step => part(`step${step}`, "platform", [0, -0.3 - step * 0.35, -5.4 - step * 0.8], [12, 0.3, 0.8])),
    part("jetty", "platform", [12, 0.1, -10], [3, 0.2, 12]), part("boat", "prop", [16, -1, -12], [2, 1.2, 6]), part("shrine", "wall", [-12, 2.5, 8], [5, 5, 5]), part("post", "pillar", [10, 1, -3], [0.3, 2, 0.3])]),
    spots: [spot("step0"), spot("step2"), spot("jetty"), spot("shrine", "in-front"), spot("shrine", "right"), spot("post", "left")], things: ["boat", "shrine", "bank", "jetty"] },
  { space: place("terrace", "exterior", [50, 20, 50], view([0, 6, 22], [0, 3, -4]), [
    part("court", "ground", [0, -0.1, 0], [50, 0.2, 50]), part("upper-floor", "platform", [0, 1.75, -10], [20, 3.5, 10]), part("stair", "platform", [0, 0.9, -4], [4, 1.8, 2]), part("parapet", "railing", [-6, 4, -5.1], [8, 1, 0.2]),
    part("upper-seat", "seat", [5, 3.75, -9], [1.6, 0.5, 0.7]), part("fountain", "prop", [5, 0.5, 4], [2, 1, 2], { shape: "cylinder" }), part("arch", "wall", [-9, 2.5, 6], [6, 5, 1], { shape: "arch" })]),
    spots: [spot("upper-floor"), spot("upper-seat", "on", SEATED), spot("upper-seat", "left"), spot("fountain", "left"), spot("fountain", "in-front"), spot("arch", "in-front"), spot("stair", "in-front")], things: ["fountain", "upper-floor", "arch"] },
];

const NAMES = [["a", "Ama"], ["b", "Bo"], ["c", "Cho"], ["d", "Dan"], ["e", "Eve"]];
export const PEOPLE = NAMES.map(([id, name]) => ({ id, name }));
export const PROPS = [
  { id: "cup", name: "Cup", description: "", handheld: { shape: "vessel", size: 0.12, grip: "one-hand", color: "" } },
  { id: "staff", name: "Staff", description: "", handheld: { shape: "rod", size: 1.5, grip: "one-hand", color: "" } },
  { id: "tray", name: "Tray", description: "", handheld: { shape: "flat", size: 0.4, grip: "two-hands", color: "" } },
];

function randomFrom(seed) {
  let state = seed >>> 0;
  const next = () => {
    state = state + 0x6d2b79f5 | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
  return { pick: list => list[Math.floor(next() * list.length)], chance: share => next() < share };
}

/** Situation number `seed`. The same number always gives the same one. */
export function situation(seed) {
  const { pick, chance } = randomFrom(seed * 7919 + 13);
  const { space, spots, things } = PLACES[seed % PLACES.length];
  const free = [...spots], count = pick([0, 1, 1, 2, 2, 2, 2, 3, 3, 5]), actors = [];
  while (actors.length < count && free.length) {
    const { partId, placement, poses } = free.splice(free.indexOf(pick(free)), 1)[0], pose = pick(poses), characterId = NAMES[actors.length][0];
    actors.push({ characterId, partId, placement, pose, facingId: "", ...(pose === "walk" ? { travel: {} } : {}),
      ...(!["lie"].includes(pose) && chance(0.25) ? { held: { propId: PROPS[actors.length % 3].id, hold: chance(0.7) ? "carry" : "rest" } } : {}) });
  }
  const ids = actors.map(actor => actor.characterId);
  for (const actor of actors) actor.facingId = pick([...ids.filter(id => id !== actor.characterId), ...ids.filter(id => id !== actor.characterId), pick(things)]);
  const type = count > 1 ? pick(SHOT_TYPES) : count ? pick(SHOT_TYPES.slice(0, 3)) : "wide";
  const about = !count || type === "wide" && chance(0.3) ? pick(things) : pick(ids);
  const other = pick(ids.filter(id => id !== about)), shoulderId = type === "over-shoulder" ? other : "";
  const requiredIds = !count || !ids.includes(about) && chance(0.6) ? [] : type === "over-shoulder" ? [about, shoulderId] : type === "wide" ? ids : [...new Set([ids.includes(about) ? about : ids[0], ...(other && chance(0.3) ? [other] : [])])];
  const person = ids.includes(about), wish = {};
  if (chance(0.6)) wish.height = pick(CAMERA_HEIGHTS);
  if (person && type !== "over-shoulder" && chance(0.4)) wish.side = pick(CAMERA_SIDES);
  if (chance(0.5)) wish.framing = pick(person ? FRAMINGS : ["in-place", "whole"]);
  const shot = { id: "shot", action: "", unshown: [], type, focusId: about, shoulderId, requiredIds, yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 3, ...(Object.keys(wish).length ? { camera: wish } : {}) };
  return { seed, place: space.id, space, scene: { lighting: "", actors }, shot, characters: PEOPLE, props: PROPS };
}

const RAD = Math.PI / 180;
const lens = ({ position, target, fov }) => {
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 600);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
};
const pitchOf = ({ position: p, target: t }) => Math.atan2(p[1] - t[1], Math.hypot(p[0] - t[0], p[2] - t[2])) / RAD;
// Wider than what the search itself asks for, so a frame at the edge of a wish is not called a fault.
const PITCH = { low: [-90, 6], "eye-level": [-16, 16], high: [12, 62], overhead: [50, 91] };
const TURN = { front: [0, 40], "three-quarter": [14, 76], profile: [54, 126], behind: [110, 181] };
// What a better frame has to meet, well inside each wish.
const GOOD_PITCH = { low: [-14, -9], "eye-level": [0, 6], high: [20, 30], overhead: [65, 75] };
const GOOD_TURN = { front: [0, 20], "three-quarter": [30, 55], profile: [75, 105], behind: [135, 180] };
const turnOf = (drawn, head, [x, , z]) => {
  const angle = Math.atan2(x - head.x, z - head.z) - drawn.rotationY;
  return Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) / RAD;
};
const nearest = (points, position) => Math.min(...points.map(point => point.distanceTo(position)));
const faces = mesh => ["head", "nose"].includes(mesh.name);
const body = mesh => mesh.name !== "held";

/** The look of a frame, measured without the engine's own verdict. */
function measure(setup, spec) {
  const camera = lens(spec);
  return setup.roots.map((root, index) => {
    const others = [...setup.scenery, ...setup.roots.filter((_, at) => at !== index)];
    const seen = seenPixels(meshesOf(root, body), others, camera), whole = projectBounds(setup.bounds[index].body, camera);
    return { pixels: seen.pixels, clear: seen.open ? seen.pixels / seen.open : 0, head: seenPixels(meshesOf(root, faces), others, camera).pixels,
      size: whole.visible ? whole.height : 0, inside: whole.inside, headSize: projectBounds(setup.bounds[index].head, camera).height };
  });
}

/** Where the region a framing takes in starts, as a share of the body from the feet up. */
const REGION = { whole: 0, "in-place": 0, "knees-up": 0.28, "waist-up": 0.5, "chest-up": 0.68, face: 0.86 };
const TRIES = 250;
const FILL = { "in-place": 0.22 };

/** A camera that meets every wish and shows everyone required, found by plain trying. Null when none is found. */
function witness({ space, shot }, setup, lead, shoulder, wish = shot.camera ?? {}) {
  const needed = setup.required;
  const box = new THREE.Box3().setFromPoints(lead >= 0 ? setup.bounds[lead].body : setup.thing);
  if (box.isEmpty() || ["hands", "feet"].includes(wish.framing) || wish.height === "overhead" && wish.framing && !["whole", "in-place"].includes(wish.framing)) return null;
  const upright = lead < 0 || setup.actors[lead].pose !== "lie", height = box.max.y - box.min.y;
  const low = upright ? box.min.y + height * (REGION[wish.framing] ?? 0) : box.min.y;
  const center = box.getCenter(new THREE.Vector3()).setY((low + box.max.y) / 2);
  const size = Math.max(box.max.y - low, lead >= 0 && wish.framing && !["whole", "in-place"].includes(wish.framing) ? 0 : Math.hypot(box.max.x - box.min.x, box.max.z - box.min.z) * 9 / 16);
  const pitches = wish.height ? GOOD_PITCH[wish.height] : [4, 15], fills = wish.framing ? [FILL[wish.framing] ?? 0.8] : [0.7, 0.45, 0.28, 0.15];
  let measured = 0;
  const turns = Array.from({ length: 24 }, (_, index) => index * 15);
  if (shoulder >= 0) {
    const head = setup.bounds[shoulder].center;
    turns.push(...[-8, -5, -3, 3, 5, 8].map(add => (Math.atan2(head.x - center.x, head.z - center.z) - (setup.actors[lead]?.rotationY ?? 0)) / RAD + add));
  }
  const tries = fills.flatMap(fill => [24, 35, 50, 62].flatMap(fov => pitches.flatMap(pitch => turns.map(turn => ({ fov, pitch, turn, distance: size / fill / 2 / Math.tan(fov * RAD / 2) })))));
  if (shoulder >= 0) {
    // Just behind the person in front and a little above, whatever level they are on.
    const head = setup.bounds[shoulder].center, across = Math.hypot(head.x - center.x, head.z - center.z);
    for (const back of [1, 1.6, 2.4]) for (const up of [0.15, 0.4, 0.8]) for (const turn of turns.slice(24)) {
      const distance = Math.hypot(across + back, head.y + up - center.y), pitch = Math.atan2(head.y + up - center.y, across + back) / RAD;
      for (const fov of wish.framing ? [Math.atan(size / fills[0] / 2 / distance) * 2 / RAD] : [24, 35, 50]) if (fov >= 12 && fov <= 70 && (!wish.height || pitch >= PITCH[wish.height][0] + 3 && pitch <= PITCH[wish.height][1] - 3)) tries.unshift({ fov, pitch, turn, distance });
    }
  }
  for (const { fov, pitch, turn, distance } of tries) {
    const yaw = (lead >= 0 ? setup.actors[lead].rotationY : 0) + turn * RAD;
    const position = [center.x + Math.sin(yaw) * Math.cos(pitch * RAD) * distance, center.y + Math.sin(pitch * RAD) * distance, center.z + Math.cos(yaw) * Math.cos(pitch * RAD) * distance];
    const spec = { position, target: center.toArray(), fov };
    if (wish.side && wish.height !== "overhead") { const at = turnOf(setup.actors[lead], setup.bounds[lead].center, position); if (at < GOOD_TURN[wish.side][0] || at > GOOD_TURN[wish.side][1]) continue; }
    if (Math.abs(position[0]) > space.bounds[0] / 2 || Math.abs(position[2]) > space.bounds[2] / 2) continue;
    const camera = lens(spec);
    if (needed.some(index => !projectBounds([setup.bounds[index].center], camera).inside)) continue;
    const point = new THREE.Vector3(...position);
    if (buried(setup, point)) continue;
    if (shoulder >= 0 && !(setup.bounds[shoulder].center.distanceTo(point) < setup.bounds[lead].center.distanceTo(point) * 0.6 && projectBounds(setup.bounds[shoulder].body, camera).height > 0.25)) continue;
    if (++measured > TRIES) return null;
    const seen = measure(setup, spec);
    if (needed.some(index => seen[index].pixels < 40 || seen[index].clear < 0.6 || wish.side !== "behind" && index === lead && wish.height !== "overhead" && seen[index].head < 3)) continue;
    if (lead < 0 && seenPixels(setup.thingMeshes, [...setup.scenery.filter(root => root !== setup.thingRoot), ...setup.roots], camera).pixels < 60) continue;
    return spec;
  }
  return null;
}

function buried({ scenery, grounds, roots }, point) {
  return cameraInside(point, [...scenery, ...roots]) || underground(point, grounds);
}

const overlap = (one, other) => Math.min(one.max.x, other.max.x) - Math.max(one.min.x, other.min.x) > 0.3 && Math.min(one.max.y, other.max.y) - Math.max(one.min.y, other.min.y) > 0.3 && Math.min(one.max.z, other.max.z) - Math.max(one.min.z, other.min.z) > 0.3;

/**
 * Every fault of one situation, as `{ rule, detail }`. `silent` ones contradict the plan without a message;
 * `gave-up` ones report a wish as impossible although a plain search finds a camera that meets all of them.
 */
export function faults(item, { search = true } = {}) {
  const { space, scene, shot } = item, found = [];
  const add = (rule, detail) => found.push({ rule, detail });
  let result;
  try { result = resolveShot(space, scene, shot, item.characters, item.props); } catch (error) { return [{ rule: "crash", detail: String(error) }]; }
  const { actors, camera, warnings } = result, wish = shot.camera ?? {}, conflicts = camera.conflicts ?? [], messages = [...camera.review, ...warnings];
  if (![...camera.position, ...camera.target, camera.fov, ...actors.flatMap(actor => [...actor.position, actor.rotationY])].every(Number.isFinite)) return [{ rule: "crash", detail: "a position is not a number" }];
  const scenery = drawnScenery(space.parts), solid = space.parts.filter(entry => entry.kind !== "opening");
  const roots = actors.map(actor => { const root = buildActor(actor); root.updateMatrixWorld(true); return root; }), bounds = roots.map(actorBounds);
  const indexOf = id => scene.actors.findIndex(actor => actor.characterId === id), lead = indexOf(shot.focusId), shoulder = shot.type === "over-shoulder" ? indexOf(shot.shoulderId) : -1;
  const thingRoot = scenery[solid.findIndex(entry => entry.id === shot.focusId)], thingMeshes = thingRoot ? meshesOf(thingRoot, () => true) : [];
  const setup = { actors, roots, bounds, scenery, grounds: scenery.filter((_, index) => ["ground", "platform"].includes(solid[index].kind)), required: shot.requiredIds.map(indexOf).filter(index => index >= 0), thingRoot, thingMeshes,
    thing: thingRoot ? (({ min, max }) => [min, max])(new THREE.Box3().setFromObject(thingRoot)) : [] };
  const says = (name, pattern) => messages.some(text => text.includes(name) && pattern.test(text));

  for (const { index, violation } of violations(space, scene.actors, actors, warnings)) add(`staging: ${violation.rule}`, `${actors[index].name}, ${scene.actors[index].pose} ${scene.actors[index].placement} ${scene.actors[index].partId}: ${violation.actual}`);
  const boxes = roots.map(root => new THREE.Box3().setFromPoints(actorBounds(root).body));
  for (const [index, actor] of actors.entries()) {
    if (says(actor.name, /./) && warnings.some(text => text.startsWith(actor.name) && /intersects|overlap|placed|planned at|using/.test(text))) continue;
    const torso = new THREE.Box3().setFromPoints(bounds[index].medium);
    for (const entry of solid) {
      if (["ground", "ceiling"].includes(entry.kind) || entry.shape !== "box" || entry.yawDeg) continue;
      const [x, y, z] = entry.position, [w, h, d] = entry.dimensions;
      if (overlap(torso, new THREE.Box3(new THREE.Vector3(x - w / 2, y - h / 2, z - d / 2), new THREE.Vector3(x + w / 2, y + h / 2, z + d / 2)))) add("staging: body inside an object", `${actor.name} (${actor.pose}) in ${entry.id}`);
    }
    for (let other = index + 1; other < actors.length; other++) if (overlap(torso, new THREE.Box3().setFromPoints(bounds[other].medium))) add("staging: two bodies overlap", `${actor.name} (${actor.pose}) and ${actors[other].name} (${actors[other].pose})`);
    const under = solid.filter(entry => ["ground", "platform", "seat"].includes(entry.kind) && Math.abs(entry.position[0] - actor.position[0]) <= entry.dimensions[0] / 2 + 0.3 && Math.abs(entry.position[2] - actor.position[2]) <= entry.dimensions[2] / 2 + 0.3).map(partTop);
    if (!under.some(top => Math.abs(boxes[index].min.y - top) < 0.25)) add("staging: body floats or sinks", `${actor.name} (${actor.pose}, ${scene.actors[index].placement} ${scene.actors[index].partId}) lowest point ${boxes[index].min.y.toFixed(2)}, floors ${under.map(top => top.toFixed(2)).join(" ")}`);
  }

  if (buried(setup, new THREE.Vector3(...camera.position))) add("silent: camera inside something", camera.position.map(value => value.toFixed(1)).join(", "));
  const seen = measure(setup, camera), missing = [];
  for (const index of setup.required) {
    const reported = camera.hidden.includes(index) || says(actors[index].name, /visible|hidden|obstructed|foreground|cropped/);
    if (seen[index].pixels < 10) missing.push(index); // The drawn frame always reports them.
    else if (seen[index].clear < 0.3 && seen[index].head < 3 && seen[index].size > 0.1 && !reported) add("silent: required person mostly hidden", `${actors[index].name}, ${Math.round(seen[index].clear * 100)}% clear`);
  }
  const pitch = pitchOf(camera), told = conflicts.length > 0;
  if (wish.height && !told && (pitch < PITCH[wish.height][0] || pitch > PITCH[wish.height][1])) add("silent: height not met", `${wish.height}, pitch ${pitch.toFixed(0)}`);
  if (lead >= 0) {
    const { size, headSize } = seen[lead], turn = turnOf(actors[lead], bounds[lead].center, camera.position), upright = actors[lead].pose !== "lie";
    if (upright && wish.side && wish.height !== "overhead" && !told && (turn < TURN[wish.side][0] || turn > TURN[wish.side][1])) add("silent: side not met", `${wish.side}, ${turn.toFixed(0)} degrees`);
    if (upright && !told && wish.framing === "in-place" && size > 0.5) add("silent: size not met", `in-place, fills ${size.toFixed(2)}`);
    if (upright && !told && wish.height !== "overhead" && wish.framing === "whole" && (size < 0.3 || !seen[lead].inside && size > 1.1)) add("silent: size not met", `whole, fills ${size.toFixed(2)}`);
    if (upright && !told && wish.height !== "overhead" && wish.framing === "face" && headSize < 0.3) add("silent: size not met", `face, head fills ${headSize.toFixed(2)}`);
    if (upright && !wish.framing && !messages.length && setup.required.includes(lead) && size < { wide: 0.05, medium: 0.3, "close-up": 0.6, "over-shoulder": 0.05 }[shot.type]) add("silent: subject very small", `${shot.type}, fills ${size.toFixed(2)}`);
  } else if (thingMeshes.length && !told && seenPixels(thingMeshes, [...scenery.filter(root => root !== thingRoot), ...roots], lens(camera)).pixels < 10) add("silent: the thing it is about is not seen", shot.focusId);
  if (shoulder >= 0 && !told && !(nearest(bounds[shoulder].body, lens(camera).position) < nearest(bounds[lead].body, lens(camera).position) && seen[shoulder].size > 0.15)) add("silent: no shoulder in front", `${actors[shoulder].name} fills ${seen[shoulder].size.toFixed(2)}`);
  if (search && (conflicts.length || missing.length)) {
    const better = witness(item, setup, lead, shoulder);
    if (better) add(`gave up: ${conflicts.length ? [...new Set(conflicts.map(kindOf))].join(" + ") : "required person"}`, `${[...conflicts, ...missing.map(index => `${actors[index].name} not seen`)].join(" ")} Possible from ${better.position.map(value => value.toFixed(1)).join(", ")} toward ${better.target.map(value => value.toFixed(1)).join(", ")} with fov ${better.fov.toFixed(0)}.`);
    else if (shoulder >= 0 && conflicts.some(text => kindOf(text) === "foreground")) {
      const plain = witness(item, setup, lead, shoulder, {});
      if (plain) add("gave up: over the shoulder", `${conflicts.join(" ")} Without the other wishes it is possible from ${plain.position.map(value => value.toFixed(1)).join(", ")}.`);
    }
  }
  return found;
}

const kindOf = text => /in the foreground/.test(text) ? "foreground" : /camera (?:looking|at eye|overhead)/.test(text) ? "height" : /three-quarter view|from the front|profile|from behind/.test(text) ? "side" : /smaller|larger|whole/.test(text) ? "size" : "subject";
