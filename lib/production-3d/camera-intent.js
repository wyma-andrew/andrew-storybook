import * as THREE from 'three';
import { buildPart, disposeGeometry, projectBounds } from './geometry.js';
import { ASPECT, RAD, cameraFor, cameraInside, centerOf, clamp, clarity, clarityNotes, covered, direction, fitFov, fittedDistance, heldPoints, isHead, isHeld, restrict, vector, viewObstruction } from './camera-frame.js';
import { CAMERA_HEIGHTS, CAMERA_SIDES, FRAMINGS } from './camera-rules.js';
import { insideBackdrop } from './backdrop.js';
import { drawnScenery, meshesOf, seenPixels, underground } from './camera-search.js';
import { headSeen, visibleObject } from './visibility.js';

// Degrees between the way the subject faces and the camera: the angles tried first to last, and the range that counts as this side.
const SIDE = {
  front: { tried: [0, 10, -10, 20, -20], from: 0, to: 32, text: 'from the front' },
  'three-quarter': { tried: [40, -40, 30, -30, 50, -50, 60, -60], from: 20, to: 70, text: 'in three-quarter view' },
  profile: { tried: [90, -90, 80, -80, 100, -100, 70, -70], from: 62, to: 118, text: 'in profile' },
  behind: { tried: [180, 165, -165, 150, -150, 135, -135], from: 118, to: 180, text: 'from behind' },
};
/** A wish for the side a subject is seen from. */
export const isSideWish = text => Object.values(SIDE).some(side => text.endsWith(` ${side.text}`));
// `tilt` is half a degree inside what `heightMet` asks, for a frame that turns no farther than it must.
const HEIGHT = {
  low: { tried: [-15, -22, -8, -3], tilt: -7.5, text: 'a low camera looking up' },
  'eye-level': { tried: [3, 0, 6, -4, 10], tilt: 12.5, text: 'a camera at eye level' },
  high: { tried: [28, 22, 35, 18, 42], tilt: 15.5, text: 'a high camera looking down' },
  overhead: { tried: [78, 70, 62, 57], tilt: 55.5, text: 'a camera overhead' },
};
/** `fill` is the share of the frame the region takes, `fov` the usual lens. */
const FRAMING = {
  'in-place': { fill: 0.22, fov: 42, text: 'small in the place' },
  whole: { fill: 0.8, fov: 42, text: 'whole' },
  'knees-up': { fill: 0.86, fov: 36, text: 'from the knees up' },
  'waist-up': { fill: 0.84, fov: 36, text: 'from the waist up' },
  'chest-up': { fill: 0.84, fov: 30, text: 'from the chest up' },
  face: { fill: 0.72, fov: 26, text: 'as a face filling the frame' },
  hands: { fill: 0.6, fov: 30, text: 'as a detail of the hands' },
  feet: { fill: 0.6, fov: 30, text: 'as a detail of the feet' },
};
const HEADLESS = ['hands', 'feet'];
const AROUND = [0, ...Array.from({ length: 11 }, (_, index) => (index + 1) * 15).flatMap(turn => [turn, -turn]), 180];
const LENSES = [55, 24];
// Frames looked at closely, and how many while something the shot needs is still missing.
const CHECKED = 90;
const CHECKED_LONG = 300;
const UNMET = 40;
const LOOMING = 0.12;
const IN_FRONT = 0.02;
// Over a shoulder, the person in front is what the shot is, so losing them costs more than losing a height and a size.
const SHOULDER_LOST = 90;
// Metres between the head of the person in front and the subject. On level ground they differ by less.
const RAISED = 1.5;
const PARTLY_HIDDEN = 0.25;
const GONE = 0.97;

const wrap = angle => Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle)));
/** Degrees between the way something faces and the direction to the camera. */
const turnFrom = (facing, center, position) => wrap(Math.atan2(position.x - center.x, position.z - center.z) - facing) / RAD;
const sideSeen = angle => Object.values(SIDE).find(item => angle <= item.to).text;
const pointsOf = meshes => meshes.flatMap(mesh => {
  mesh.geometry.computeBoundingBox();
  const { min, max } = mesh.geometry.boundingBox;
  return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map(z => new THREE.Vector3(x, y, z).applyMatrix4(mesh.matrixWorld))));
});
const cornersOf = root => {
  const { min, max } = new THREE.Box3().setFromObject(root);
  return [min.x, max.x].flatMap(x => [min.y, max.y].flatMap(y => [min.z, max.z].map(z => new THREE.Vector3(x, y, z))));
};

/** The points of a person that a framing takes in. A prop the shot is about stays in it. */
function regionOf({ root, bounds }, framing, prop) {
  if (prop && framing === 'whole') return prop;
  const named = (...names) => pointsOf(meshesOf(root, mesh => names.includes(mesh.name)));
  // `buildActor` adds the thigh and then the shin of each leg.
  const thighs = () => pointsOf(meshesOf(root, mesh => mesh.name === 'legs').filter((_, index) => index % 2 === 0));
  const points = { whole: () => bounds.body, 'in-place': () => bounds.body, 'knees-up': () => [...named('head', 'nose', 'torso', 'hips'), ...thighs()],
    'waist-up': () => named('head', 'nose', 'torso', 'hips'), 'chest-up': () => bounds.close, face: () => bounds.head,
    hands: () => named('hands'), feet: () => named('feet') }[framing]();
  return prop ? [...points, ...prop] : points;
}

/** The height of the ground below or above a place. A location can have ground at several heights. */
function floorAt({ x, z }, grounds, fallback) {
  return new THREE.Raycaster(new THREE.Vector3(x, 1000, z), new THREE.Vector3(0, -1, 0)).intersectObjects(grounds, true)[0]?.point.y ?? fallback;
}

const pitchOf = ({ position, target }) => Math.asin(clamp((position.y - target.y) / position.distanceTo(target), -1, 1)) / RAD;

function heightMet(height, candidate, floor) {
  const pitch = pitchOf(candidate);
  // From far away even a camera near the ground looks up only a little.
  const above = candidate.position.y - floor;
  if (height === 'low') return pitch <= -7 || above <= 0.9 && pitch < 0 || above <= 0.6 && pitch <= 5;
  if (height === 'eye-level') return Math.abs(pitch) <= 13;
  return height === 'high' ? pitch >= 15 && pitch < 57 : pitch >= 55;
}

const heightSeen = candidate => {
  const pitch = pitchOf(candidate);
  return pitch >= 55 ? 'looks straight down' : pitch >= 13 ? 'looks down' : pitch <= -7 ? 'looks up' : 'is level';
};

/** The share of the frame where these things are the nearest, in front of the subject. */
function inFront(camera, meshes, blockers, reach) {
  const ray = new THREE.Raycaster();
  let hits = 0;
  for (let x = 0; x < 24; x++) for (let y = 0; y < 14; y++) {
    ray.setFromCamera(new THREE.Vector2((x + 0.5) / 12 - 1, (y + 0.5) / 7 - 1), camera);
    ray.far = reach;
    const own = ray.intersectObjects(meshes, false)[0];
    if (!own) continue;
    ray.far = own.distance - 0.01;
    if (!ray.intersectObjects(blockers, true).length) hits++;
  }
  return hits / 336;
}

/** How much of someone the frame keeps from view, including what lies outside of it. */
function keptFromView(record, camera, scenery, records) {
  if (!projectBounds(record.bounds.body, camera).visible) return 1;
  const meshes = meshesOf(record.root, mesh => !isHeld(mesh)), middles = meshes.map(mesh => mesh.getWorldPosition(new THREE.Vector3()));
  const { pixels, open } = seenPixels(meshes, [...scenery, ...records.filter(item => item !== record).map(item => item.root)], camera);
  return open ? 1 - pixels / open * middles.filter(point => projectBounds([point], camera).inside).length / middles.length : 1;
}

/** 2 when the face can be seen, 1 when only some of the body can, 0 when nothing can. */
function seenOf(record, candidate, camera, scenery, records) {
  const others = [...scenery, ...records.filter(item => item !== record).map(item => item.root)];
  if (!visibleObject(seenPixels(meshesOf(record.root, mesh => !isHeld(mesh)), others, camera))) return 0;
  const { center } = record.bounds;
  const clear = projectBounds([center], camera).inside && !viewObstruction(candidate.position, [center], others);
  return clear && headSeen(seenPixels(meshesOf(record.root, isHead), others, camera)) ? 2 : 1;
}

/**
 * The camera for a plan that says how its shot should look. It tries cameras that follow the wishes, measures what each
 * frame really shows, and names every wish the best one cannot meet. Nothing is dropped without a message.
 *
 * `subject` is what the shot is about: a name, the way it faces, its points, and the people it consists of, if any.
 * Of several people, `lead` is the one a side is measured from.
 * `group` holds the points and fill used without a wished framing. `others` have to be seen beside the subject, and so do
 * the things held by `props`. `usual` is the camera without wishes: what the plan leaves open stays near it.
 * `landmark` is a part of the place that `usual` shows with everyone, and that no wish may cost the frame.
 */
export function compileIntent({ space, intent, subject, group, records, others, fronts, axis, limits, usual: ordinary, watched, props, nameOf, landmark, about }) {
  const scenery = drawnScenery(space.parts);
  const grounds = scenery.filter(root => space.parts.some(part => part.id === root.name && part.kind === 'ground'));
  const conflicts = [];
  const known = (key, values) => {
    if (!intent[key] || values.includes(intent[key])) return intent[key];
    conflicts.push(`Camera — planned ${key} "${intent[key]}", but the frame uses the automatic ${key}.`);
    return undefined;
  };
  const side = known('side', CAMERA_SIDES), height = known('height', CAMERA_HEIGHTS);
  let framing = known('framing', FRAMINGS);
  if (framing && !subject.records.length && !['whole', 'in-place'].includes(framing)) {
    conflicts.push(`Camera — planned ${subject.name} ${FRAMING[framing].text}, but the frame shows it whole.`);
    framing = 'whole';
  }
  const concealed = (intent.concealedIds ?? []).flatMap(id => records.filter(record => record.id === id));
  for (const id of intent.concealedIds ?? []) if (!concealed.some(record => record.id === id)) conflicts.push(`Camera — planned ${nameOf(id)} partly hidden, but the frame has no such character in this scene.`);

  const wantedPart = space.parts.find(part => part.id === intent.foregroundId);
  const wantedPerson = intent.foregroundId && records.find(record => record.id === intent.foregroundId);
  if (intent.foregroundId && !wantedPart && !wantedPerson) conflicts.push(`Camera — planned ${nameOf(intent.foregroundId)} in the foreground, but the frame has nothing like that here.`);
  const family = part => [part, ...space.parts.filter(item => item.parentId === part.id)].flatMap(item => {
    if (item.kind !== 'opening') return scenery.filter(root => root.name === item.id);
    const root = buildPart(item);
    root.updateMatrixWorld(true);
    return [root];
  });
  const wanted = [
    ...(wantedPart ? [{ name: wantedPart.name, roots: family(wantedPart), through: wantedPart.kind === 'opening' }] : []),
    ...[...new Set([wantedPerson, ...fronts])].filter(Boolean).map(record => ({ name: record.actor.name, roots: [record.root], record })),
  ].filter(item => {
    if (!subject.records.includes(item.record)) return true;
    conflicts.push(`Camera — planned ${item.name} in the foreground, but the frame is built around them.`);
    return false;
  }).map(item => {
    const box = new THREE.Box3();
    for (const root of item.roots) box.expandByObject(root);
    const size = box.getSize(new THREE.Vector3());
    return { ...item, meshes: item.roots.flatMap(root => meshesOf(root, () => true)), center: box.getCenter(new THREE.Vector3()), radius: Math.min(size.x, size.z) / 2 };
  });
  const wantedRoots = new Set(wanted.flatMap(item => item.roots));
  const plain = scenery.filter(root => !wantedRoots.has(root) && !subject.roots?.includes(root));
  const solid = wanted.filter(item => !item.record && !item.through).flatMap(item => item.meshes);

  // What the shot is about is framed as asked. When the others cannot be seen beside it, everyone is framed together.
  const usual = framing ? FRAMING[framing] : { fill: group.fill, fov: group.fov };
  const region = framing ? subject.region(framing) : group.points;
  const sizes = [{ points: region, fill: usual.fill, change: 0 }];
  if (framing && others.length) sizes.push({ points: [...region, ...others.flatMap(record => regionOf(record, framing === 'in-place' ? 'whole' : HEADLESS.includes(framing) ? 'waist-up' : framing))], fill: usual.fill, change: 2 });
  const lowest = Math.min(...region.map(point => point.y));
  const { facing, lead = subject } = subject;
  const around = centerOf(group.points), offset = ordinary.position.clone().sub(around), yaw = Math.atan2(offset.x, offset.z);
  const base = side ? facing ?? yaw : yaw;
  const open = others.length || wanted.length || concealed.length;
  const turns = side ? SIDE[side].tried : open ? AROUND : AROUND.filter(turn => Math.abs(turn) <= 90);
  const pitches = height ? HEIGHT[height].tried : [group.pitch, ...(open ? [-4, 16] : [])];
  const lenses = [usual.fov, ...(open || framing === 'in-place' ? LENSES : [])];

  const settle = (position, target, points, fill, fov) => {
    let placed = restrict(position, limits);
    const floor = floorAt(placed, grounds, lowest);
    if (placed.y < floor + 0.15) placed = placed.clone().setY(floor + 0.15);
    const clamped = placed.distanceToSquared(position) > 0.0001;
    return { position: placed, target: target.clone(), fov: clamped || !fov ? fitFov(placed, target, points, fill) : fov, clamped };
  };
  // Leave room on the side people look to, or where the others and the foreground are.
  const compose = (candidate, points) => {
    const camera = cameraFor(candidate.position, candidate.target, candidate.fov), { bounds } = projectBounds(points, camera);
    const right = new THREE.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
    const beside = [...wanted.map(item => item.center), ...others.map(record => record.bounds.center)];
    const toward = beside.length ? centerOf(beside).sub(candidate.target).dot(right) : facing === undefined ? 0 : direction(facing, 0).dot(right) * 0.5;
    const room = clamp(0.9 - (bounds.max.x - bounds.min.x) / 2, 0, beside.length ? 0.4 : 0.17);
    if (Math.abs(toward) > 0.1 && candidate.fov < 80) candidate.target.addScaledVector(right, Math.sign(toward) * room * candidate.position.distanceTo(candidate.target) * Math.tan(candidate.fov * RAD / 2) * ASPECT);
    return candidate;
  };

  // Without a wished side, one person's face should be in a frame that comes near them.
  const faces = subject.records.length === 1 && !HEADLESS.includes(framing) && (framing ? !['in-place', 'whole'].includes(framing) : group.near);
  let candidates = [];
  const add = (candidate, size, change, composed = compose(candidate, size.points), raised = false) => {
    const camera = cameraFor(composed.position, composed.target, composed.fov);
    const shown = projectBounds(region, camera), extent = Math.max(shown.height, (shown.bounds.max.x - shown.bounds.min.x) / 2) / usual.fill;
    const center = centerOf(region), from = { position: composed.position, target: landmark ? composed.target : center };
    const angle = facing === undefined ? 0 : turnFrom(facing, lead.center ?? center, composed.position);
    const unmet = [];
    // Straight from above there is no front or back to see.
    if (side && facing !== undefined && height !== 'overhead' && (angle < SIDE[side].from || angle > SIDE[side].to)) unmet.push(`Camera — planned ${lead.name} ${SIDE[side].text}, but the frame shows them ${sideSeen(angle)}.`);
    if (height && !heightMet(height, from, floorAt(composed.position, grounds, lowest))) unmet.push(`Camera — planned ${HEIGHT[height].text}, but the frame ${heightSeen(from)}.`);
    if (framing && (extent < 0.62 || extent > 1.5)) unmet.push(`Camera — planned ${subject.name} ${FRAMING[framing].text}, but the frame shows them ${extent < 1 ? 'smaller' : 'larger'}.`);
    const crosses = Boolean(axis) && composed.position.clone().sub(axis.center).dot(axis.normal) < -0.01;
    const turned = !side && faces && angle > 75;
    const cheap = unmet.length * UNMET + change + size.change + (crosses ? 5 : 0) + (shown.inside ? 0 : landmark ? 100 : 10) + (turned ? 10 : 0);
    candidates.push({ ...composed, camera, unmet, crosses, cheap, shown, raised });
  };
  // Only the height is wished, so the usual frame is raised or lowered.
  if (height && !side && !framing) HEIGHT[height].tried.forEach((pitch, step) => [0, 10, -10, 20, -20, 35, -35].forEach((turn, index) => {
    const moved = offset.clone().setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), turn * RAD), reach = offset.length();
    const position = around.clone().addScaledVector(moved.normalize(), Math.cos(pitch * RAD) * reach).setY(around.y + Math.sin(pitch * RAD) * reach);
    const candidate = { ...settle(position, ordinary.target, group.points, group.fill, ordinary.fov), fov: ordinary.fov };
    // Turned down only as far as the wish needs, so the background of the image stays.
    if (landmark) candidate.target.setY(candidate.position.y - Math.tan(HEIGHT[height].tilt * RAD) * Math.hypot(candidate.position.x - candidate.target.x, candidate.position.z - candidate.target.z));
    add(candidate, sizes[0], index * (landmark ? 3 : 0.3) + step * 0.5 - 1, candidate);
  }));
  const propose = (pitches, turns) => { for (const size of sizes) {
    const target = centerOf(size.points);
    pitches.forEach((pitch, step) => {
      turns.forEach((turn, index) => lenses.forEach((fov, lens) => {
        const heading = direction(base + turn * RAD, pitch * RAD);
        const distance = fittedDistance(size.points, target, heading, fov, size.fill);
        add(settle(target.clone().addScaledVector(heading, distance), target, size.points, size.fill, fov), size, (side ? index * 0.3 : Math.abs(turn) / 45) + step * 0.5 + lens * 0.7);
      }));
      const [front] = wanted;
      if (!front) return;
      const line = front.center.clone().sub(target).setY(0), reach = line.length();
      if (reach < 0.2) return;
      line.normalize();
      const across = new THREE.Vector3(line.z, 0, -line.x);
      for (const [near, gap] of [0.9, 1.5, 2.4, 3.8].entries()) for (const [far, aside] of [0.35, 0.6, 0.9, 1.3].entries()) for (const sign of front.through && !far ? [0, 1, -1] : [1, -1]) {
        const distance = reach + front.radius + gap;
        const position = target.clone().addScaledVector(line, distance).addScaledVector(across, sign * (aside + (front.record ? 0.2 : front.through ? 0 : front.radius)));
        const rise = front.record ? front.record.bounds.center.y - target.y : 0, change = near * 0.4 + far * 0.3;
        if ((Math.abs(rise) > RAISED || height && fronts.includes(front.record)) && !step) add(settle(position.clone().setY(target.y + rise / reach * distance), target, size.points, size.fill), size, change, undefined, true);
        position.y += Math.tan(pitch * RAD) * distance;
        add(settle(position, target, size.points, size.fill), size, change + step * 0.5);
      }
    });
  } };
  propose(pitches, turns);
  if (landmark) add(ordinary, sizes[0], -2, ordinary);

  // Someone meant to stand in front of a person is not in the way.
  const meant = wanted.flatMap(item => item.record ? item.roots : []);
  const targets = watched.filter(item => !concealed.includes(item.record)).map(item => ({ ...item, others: [...(item.record ? item.others.filter(root => !meant.includes(root)) : item.others), ...solid] }));
  const loose = plain.filter(root => !space.parts.some(part => part.id === root.name && ['ground', 'platform', 'stairs', 'corridor', 'wall', 'roof', 'ceiling', 'beam'].includes(part.kind)));
  const bodies = records.map(record => record.root);
  /** What a frame really shows. Stops as soon as it cannot be better than `limit`. */
  const look = (candidate, limit = Infinity) => {
    const { camera, position } = candidate, unmet = [...candidate.unmet], reach = position.distanceTo(centerOf(region));
    let cost = candidate.cheap;
    if (landmark && !landmark.shownIn(camera)) {
      unmet.push(landmark.lost);
      cost += 100;
    }
    if (about && !about.shownIn(camera)) {
      unmet.push(about.lost);
      cost += 100;
    }
    if (cost >= limit) return null;
    const seen = others.map(record => seenOf(record, candidate, camera, scenery, records));
    cost += seen.reduce((sum, value, index) => sum + (value === 0 ? 100 : value === 1 && !concealed.includes(others[index]) ? 60 : 0), 0);
    // Past a shoulder means that the head beside it is in the picture too.
    cost += fronts.filter(record => !projectBounds(record.bounds.head, camera).visible).length * 8;
    if (cost >= limit) return null;
    for (const record of props) {
      const prop = seenPixels(meshesOf(record.root, isHeld), [...scenery, ...meshesOf(record.root, mesh => !isHeld(mesh)), ...bodies.filter(root => root !== record.root)], camera);
      // Only the shot type asks for a prop the shot is not about, so it weighs less than a wish. The drawn frame can count
      // a few pixels fewer than these rays.
      cost += !visibleObject(prop) ? watched.some(item => !item.record && item.holder === record) ? 60 : 30 : prop.pixels < 20 ? 15 : 0;
    }
    if (cost >= limit) return null;
    for (const item of wanted) if (inFront(camera, item.meshes, [...plain, ...bodies.filter(root => !item.roots.includes(root))], reach * 0.92) < IN_FRONT) {
      unmet.push(`Camera — planned ${item.name} in the foreground, but the frame does not show it in front of ${subject.name}.`);
      cost += fronts.includes(item.record) ? SHOULDER_LOST : UNMET;
    }
    for (const record of concealed) if (keptFromView(record, camera, scenery, records) < PARTLY_HIDDEN) {
      unmet.push(`Camera — planned ${record.actor.name} partly hidden, but the frame shows them clearly.`);
      cost += UNMET;
    }
    cost += Math.max(0, covered(camera, reach * 0.5, loose) - LOOMING) * 60;
    if (cost >= limit) return null;
    const view = targets.length ? clarity(candidate, targets, plain) : { seen: [], hidden: 0, crowded: 0 };
    cost += view.hidden * 45 + view.crowded * 20 + (view.seen.some(item => item.hidden > (landmark ? 1 / 3 : GONE)) ? 100 : 0);
    return { ...candidate, unmet, view, seen, cost };
  };
  const middle = centerOf(region), covers = [];
  let best, checked;
  const consider = candidate => {
    checked++;
    const looked = look(candidate, best?.cost);
    if (looked && (!best || looked.cost < best.cost)) best = looked;
  };
  const search = () => { checked = 0; for (const candidate of candidates.sort((a, b) => b.raised - a.raised || a.cheap - b.cheap)) {
    if (!candidate.raised && best && candidate.cheap >= best.cost || checked >= (landmark || best?.cost < UNMET ? CHECKED : CHECKED_LONG)) break;
    if (cameraInside(candidate.position, [...scenery, ...bodies]) || underground(candidate.position, grounds) || insideBackdrop(space, candidate.position)) continue;
    if (records.some(record => record.bounds.body.length && new THREE.Box3().setFromPoints(record.bounds.body).distanceToPoint(candidate.position) < 0.12)) continue;
    // One ray rules out most cameras behind a wall. They only count when there is no other.
    if (subject.records.length === 1 && !concealed.includes(subject.records[0]) && viewObstruction(candidate.position, [middle], plain)) covers.push(candidate);
    else consider(candidate);
  } };
  // Looked at first, so the search is for a frame that meets the wishes and loses nothing this one shows.
  if (landmark) best = look(candidates.at(-1));
  search();
  const [first] = candidates;
  // Where the place blocks the wished side or height, another one is better than losing sight of someone.
  const lost = candidate => candidate.seen.includes(0) || candidate.view.seen.some(item => item.hidden > GONE);
  if ((side || height) && (!best || lost(best))) {
    candidates = [];
    propose([...new Set([...pitches, group.pitch])], side ? AROUND : turns);
    search();
  }
  if (!best) for (const candidate of covers.slice(0, 20)) consider(candidate);
  // Every camera stands inside something. The first one still shows what was meant.
  const blocked = !best;
  best ??= look(first);

  conflicts.push(...best.unmet);
  const met = (wish, text) => wish && !best.unmet.some(item => item.includes(` ${text}, but`)) ? [text] : [];
  const directed = [
    ...met(height, HEIGHT[height]?.text),
    ...met(side && facing !== undefined && height !== 'overhead', `${lead.name} ${SIDE[side]?.text}`).flatMap(text => lead === subject ? [text] : [
      ...(lead.record ? [] : [text]),
      ...subject.records.filter(record => record === lead.record || projectBounds([record.bounds.center], best.camera).inside)
        .map(record => record === lead.record ? text : `${record.actor.name} ${sideSeen(turnFrom(record.actor.rotationY, record.bounds.center, best.position))}`)]),
    ...met(framing, `${subject.name} ${FRAMING[framing]?.text}`),
    ...wanted.flatMap(item => met(true, `${item.name} in the foreground`)),
    ...concealed.flatMap(record => met(true, `${record.actor.name} partly hidden`)),
  ];
  for (const item of wanted) if (item.through) for (const root of item.roots) disposeGeometry(root);
  const warnings = [...clarityNotes([], best.view),
    ...(blocked ? ['Camera intersects scene geometry.'] : []),
    ...(best.crosses ? ['Camera crosses the dialogue axis.'] : []),
    ...(!framing && !best.shown.inside ? ['Expected shot region is cropped.'] : [])];
  if (best.clamped) warnings.unshift('Camera adjusted to the actual location bounds; framing revalidated.');
  return { position: best.position.toArray(), target: best.target.toArray(), fov: best.fov, warnings, conflicts, directed, headless: HEADLESS.includes(framing), concealed,
    unseen: [...others.filter((_, index) => best.seen[index] === 0), ...best.view.seen.filter(item => item.record && item.hidden > GONE).map(item => item.record)], framing: { regionHeight: best.shown.height, heads: [] } };
}

/** What a shot about a person, or about the prop they hold, frames. */
export function personSubject(record, prop, framing) {
  const ofProp = prop && (!framing || framing === 'whole');
  return { records: [record], name: ofProp ? `the held prop of ${record.actor.name}` : record.actor.name, facing: record.actor.rotationY,
    region: wish => regionOf(record, wish, prop && (wish === 'whole' ? heldPoints(record.bounds.held, 0.12) : record.bounds.held)) };
}

/** Several people the shot is about together. */
export function groupSubject(records, lead) {
  return { records, lead, facing: lead.facing, name: records.map(record => record.actor.name).join(' and '), region: framing => records.flatMap(record => regionOf(record, framing)) };
}

/**
 * Whether a frame shows a part of the place, and what to report when it does not. Against a frame that already shows it,
 * the other has to keep it whole if it was whole, and at least half as large and as open: a strip at the edge is lost.
 */
/** `smaller` when the plan asks for a wider view than the reference, in which the landmark has to shrink. */
export function landmarkCheck(space, part, reference, smaller = false) {
  const scenery = drawnScenery(space.parts), drawn = scenery.find(item => item.name === part.id), root = drawn ?? buildPart(part);
  root.updateMatrixWorld(true);
  const own = [part.id, ...space.parts.filter(item => item.parentId === part.id).map(item => item.id)];
  const meshes = meshesOf(root, () => true), points = cornersOf(root), blockers = scenery.filter(item => !own.includes(item.name));
  const whole = camera => projectBounds(points, camera).inside, wasWhole = reference && whole(reference);
  const least = reference && !smaller ? seenPixels(meshes, blockers, reference).pixels / 2 : 0;
  const shownIn = camera => {
    if (wasWhole && !whole(camera)) return false;
    const seen = seenPixels(meshes, blockers, camera);
    return visibleObject(seen) && seen.pixels >= least;
  };
  return { lost: `Camera — planned ${part.name} in view, but the frame does not show it.`, shownIn };
}

export function objectSubject(space, part) {
  // An opening is not drawn, but a shot can still be about it.
  const drawn = drawnScenery(space.parts).find(item => item.name === part.id), root = drawn ?? buildPart(part);
  const reference = vector(space.analysisCamera.position).sub(vector(part.position));
  const points = cornersOf(root), own = new Set([part.id, ...space.parts.filter(item => item.parentId === part.id).map(item => item.id)]);
  if (!drawn) disposeGeometry(root);
  return { records: [], roots: drawnScenery(space.parts).filter(item => own.has(item.name)), name: part.name, facing: Number.isFinite(part.frontDeg) ? part.frontDeg * RAD : Math.atan2(reference.x, reference.z), region: () => points };
}

/** The place itself, at the distance of its reference view. */
export function placeSubject(space) {
  const target = vector(space.analysisCamera.target), half = vector(space.analysisCamera.position).distanceTo(target) * Math.tan(space.analysisCamera.fov * RAD / 2) * 0.6;
  const points = [-half, half].flatMap(y => [-0.01, 0.01].map(x => target.clone().add(new THREE.Vector3(x, y, 0))));
  return { records: [], name: space.name, facing: undefined, region: () => points };
}
