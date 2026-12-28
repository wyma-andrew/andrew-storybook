import * as THREE from 'three';
import { buildActor, buildPart, actorBounds, projectBounds, disposeGeometry } from './geometry.js';
import { between, crowding, drawnScenery, meshesOf, seenPixels, underground } from './camera-search.js';
import { buildDisplayPart } from './display-part.js';
import { headSeen, HEIGHT, visibleObject, WIDTH } from './visibility.js';

const ASPECT = 16 / 9;
const turns = (...offsets) => offsets.map(offset => ({ offset }));
/** Camera sides a plan may prefer, nearest first. The compiler still computes the position, framing and field of view. */
export const VIEWS = {
  left: turns(-30, -45, -60, -75, -90),
  right: turns(30, 45, 60, 75, 90),
  opposite: turns(180, 165, -165, 150, -150, 120, -120),
  high: [0.9, 1.8, 2.6].flatMap(height => [0, 30, -30].map(offset => ({ offset, height }))),
  low: [-0.4, -0.8].flatMap(height => [0, 30, -30].map(offset => ({ offset, height }))),
  close: [0.7, 0.5].flatMap(distance => [0, 30, -30].map(offset => ({ offset, distance }))),
};
const SEARCH_LIMIT = 60;
const STRUCTURE = ['ground', 'platform', 'stairs', 'corridor', 'wall', 'roof', 'ceiling', 'beam', 'opening'];
const RAD = Math.PI / 180;
const vector = xyz => new THREE.Vector3(...xyz);
const centerOf = points => new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function cameraFor(position, target, fov) {
  const camera = new THREE.PerspectiveCamera(fov, ASPECT, 0.05, 200);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

function locationLimits(space) {
  if (space.setting !== 'interior') return null;
  const floor = space.parts.filter(part => part.kind === 'ground');
  const parts = floor.length ? floor : space.parts.filter(part => part.usable === 'stand');
  if (!parts.length) return null;
  const bounds = new THREE.Box3();
  for (const part of parts) {
    const [width, , depth] = part.dimensions;
    const angle = part.yawDeg * RAD;
    for (const x of [-width / 2, width / 2]) {
      for (const z of [-depth / 2, depth / 2]) {
        bounds.expandByPoint(vector([part.position[0] + x * Math.cos(angle) + z * Math.sin(angle),
          part.position[1] + part.dimensions[1] / 2, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)]));
      }
    }
  }
  bounds.min.addScalar(0.18);
  bounds.max.x -= 0.18;
  bounds.max.z -= 0.18;
  bounds.max.y += Math.max(0.5, space.bounds[1] - 0.18);
  return bounds;
}

function restrict(position, limits) {
  return limits ? new THREE.Vector3(
    clamp(position.x, limits.min.x, limits.max.x),
    clamp(position.y, limits.min.y, limits.max.y),
    clamp(position.z, limits.min.z, limits.max.z),
  ) : position;
}

function direction(yaw, pitch) {
  return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}

function fittedDistance(points, target, direction, fov, fill) {
  const vertical = Math.tan(fov * RAD / 2), horizontal = vertical * ASPECT;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right).normalize();
  return Math.max(0.35, ...points.map(point => {
    const delta = point.clone().sub(target);
    return delta.dot(direction) + Math.max(Math.abs(delta.dot(right)) / (horizontal * fill), Math.abs(delta.dot(up)) / (vertical * fill));
  }));
}

function fitFov(position, target, points, fill) {
  const camera = cameraFor(position, target, 90);
  const extent = Math.max(...points.map(point => {
    const local = camera.worldToLocal(point.clone());
    if (local.z >= -0.05) return Infinity;
    return Math.max(Math.abs(local.y), Math.abs(local.x) / ASPECT) / (-local.z * fill);
  }));
  return clamp(2 * Math.atan(extent) / RAD, 12, 85);
}

function dialogueAxis(actors, focus, shoulder) {
  const pair = actors.filter(actor => actor === focus || actor === shoulder);
  if (pair.length !== 2 || !(pair[0].facing?.name === pair[1].name || pair[1].facing?.name === pair[0].name)) return null;
  const axis = vector(pair[1].position).sub(vector(pair[0].position)).setY(0);
  if (axis.lengthSq() < 0.01) return null;
  return { center: vector(pair[0].position).lerp(vector(pair[1].position), 0.5), normal: new THREE.Vector3(axis.z, 0, -axis.x).normalize() };
}

function preferredYaw(space, focus, axis, type) {
  const reference = vector(space.analysisCamera.position).sub(vector(space.analysisCamera.target));
  const referenceYaw = Math.atan2(reference.x, reference.z);
  if (type === 'wide' && !axis) return referenceYaw;
  const facing = direction(focus.rotationY, 0);
  const variation = (type === 'wide' ? 65 : type === 'medium' ? 25 : 35) * RAD;
  const left = direction(focus.rotationY - variation, 0);
  const right = direction(focus.rotationY + variation, 0);
  if (axis) {
    const side = left.dot(axis.normal) >= right.dot(axis.normal) ? left : right;
    return Math.atan2(side.x, side.z);
  }
  return Math.atan2(facing.x, facing.z) + (type === 'medium' ? -30 : 25) * RAD;
}

function viewObstruction(position, points, obstacles) {
  const ray = new THREE.Raycaster();
  return points.some(point => {
    const delta = point.clone().sub(position);
    const distance = delta.length();
    if (distance < 0.07) return true;
    ray.set(position, delta.normalize());
    ray.near = 0.025;
    ray.far = distance - 0.03;
    return ray.intersectObjects(obstacles, true).length > 0;
  });
}

function bodySamples(root) {
  const samples = { body: [], hands: [], held: [] };
  root.traverse(mesh => {
    if (mesh.name === 'held') samples.held.push(...mesh.userData.samples.map(point => mesh.localToWorld(vector(point))));
    if (!['torso', 'hips', 'arms', 'hands'].includes(mesh.name)) return;
    const point = mesh.getWorldPosition(new THREE.Vector3());
    samples.body.push(point);
    if (mesh.name === 'hands') samples.hands.push(point);
  });
  return samples;
}

// Overlap by other actors is ordinary staging, so only scenery counts here.
function bodyWarnings({ actor, samples, root }, camera, obstacles, records) {
  const hidden = points => {
    const framed = points.filter(point => projectBounds([point], camera).inside);
    return framed.length ? framed.filter(point => viewObstruction(camera.position, [point], obstacles)).length / framed.length : 0;
  };
  const warnings = [];
  if (hidden(samples.body) > 1 / 3) warnings.push(actor.name + ': body obstructed.');
  if (hidden(samples.hands) === 1) warnings.push(actor.name + ': hands obstructed.');
  const framedHeld = samples.held.filter(point => projectBounds([point], camera).inside);
  if (framedHeld.length) {
    const bodies = [...root.children.filter(mesh => mesh.name !== 'held'), ...records.filter(record => record.root !== root).map(record => record.root)];
    if (framedHeld.every(point => viewObstruction(camera.position, [point], [...obstacles, ...bodies]))) warnings.push(actor.name + (actor.held.hold === 'rest' ? ': resting prop obstructed.' : ': held prop obstructed.'));
  }
  return warnings;
}

const hiddenWarning = name => name + ': required in this shot but not visible. Change the camera.';

function fullyHidden({ bounds, samples, root }, { position, target, fov }, obstacles, records) {
  const camera = cameraFor(position, target, fov);
  const blockers = [...obstacles, ...records.filter(record => record.root !== root).map(record => record.root)];
  return ![bounds.center, ...samples.body].some(point => projectBounds([point], camera).inside && !viewObstruction(position, [point], blockers));
}

// Views beyond the usual angles, nearest to the preferred one first.
function rescueViews(type) {
  const combine = (views, key, values) => views.flatMap(view => values.map(value => ({ ...view, [key]: value })));
  const turns = count => Array.from({ length: count }, (_, index) => (index % 2 ? 1 : -1) * Math.ceil(index / 2) * 15);
  const shoulder = type === 'over-shoulder';
  let views = combine([{}], 'offset', turns(shoulder ? 5 : 24));
  views = combine(views, 'height', shoulder ? [0, 0.3, -0.3, 0.6, -0.6] : [0, 0.4, -0.4, 0.9, -0.8, 1.8]);
  if (shoulder) views = combine(combine(combine(views, 'back', [1, 2, 3]), 'side', [1, 1.5]), 'mirror', [false, true]);
  else views = combine(views, 'distance', [1, 0.7]);
  const change = ({ offset, height = 0, distance = 1, back = 1, side = 1, mirror }) =>
    Math.abs(offset) / 90 + Math.abs(height) / 2 + (1 - distance) + (back - 1) / 2 + (side - 1) / 2 + (mirror ? 1 : 0);
  return views.map(view => ({ ...view, change: change(view) })).sort((a, b) => a.change - b.change);
}

// Shares of the frame. Measured on saved plans, an ordinary foreground head stays under 0.12.
const PERSON_MIN = 0.1;
const FOREGROUND_HEAD_MAX = 0.15;
const isHead = mesh => mesh.name === 'head' || mesh.name === 'nose';
const isHeld = mesh => mesh.name === 'held';

function pixelsOf(record, test, camera, obstacles, records) {
  const own = meshesOf(record.root, test);
  const rest = meshesOf(record.root, mesh => !test(mesh));
  return seenPixels(own, [...rest, ...obstacles, ...records.filter(item => item !== record).map(item => item.root)], camera);
}

/** Whether a frame shows everyone the shot requires at a readable size, with their head and every required prop. */
function showsRequired(camera, required, props, obstacles, records) {
  return required.every(record => projectBounds(record.bounds.body, camera).height >= PERSON_MIN) &&
    props.every(record => visibleObject(pixelsOf(record, isHeld, camera, obstacles, records))) &&
    required.every(record => headSeen(pixelsOf(record, isHead, camera, obstacles, records)));
}

/** Views from near each person, so people who stand far apart share a frame as foreground and background. Best first. */
function anchoredViews(records, points, props, limits, from) {
  const near = records.map(record => centerOf(record.bounds.body));
  const wanted = Math.atan2(from.position.x - from.target.x, from.position.z - from.target.z);
  const views = [];
  const middle = near.reduce((sum, center) => sum.add(center), new THREE.Vector3()).divideScalar(near.length);
  for (const [index, anchor] of [...near, middle].entries()) {
    const ground = records[index]?.actor.position[1] ?? Math.min(...records.map(record => record.actor.position[1]));
    for (const distance of [2.5, 3, 3.5, 4.2, 5, 7, 10, 14]) for (let turn = 0; turn < 360; turn += 10) for (const height of [0.9, 1.6, 2.2, 3]) {
      const position = new THREE.Vector3(anchor.x + Math.sin(turn * RAD) * distance, ground + height, anchor.z + Math.cos(turn * RAD) * distance);
      if (limits && !limits.containsPoint(position)) continue;
      const aim = near.reduce((sum, center) => sum.add(center.clone().sub(position).normalize()), new THREE.Vector3());
      if (aim.length() < 0.5) continue;
      const target = position.clone().addScaledVector(aim.normalize(), Math.max(...near.map(center => center.distanceTo(position))));
      const fov = Math.max(18, fitFov(position, target, points, 0.86));
      if (fov > 65) continue;
      const camera = cameraFor(position, target, fov);
      const heights = records.map(record => projectBounds(record.bounds.body, camera).height);
      if (Math.min(...heights) < PERSON_MIN * 1.2 || Math.max(...heights) > 0.85) continue;
      const prop = Math.min(0.1, ...props.map(record => projectBounds(record.bounds.held, camera).height));
      // Under four rows of the 180-row check a prop cannot reach ten pixels.
      if (prop < 4 / HEIGHT) continue;
      const yaw = Math.atan2(position.x - target.x, position.z - target.z);
      const turned = Math.abs(Math.atan2(Math.sin(yaw - wanted), Math.cos(yaw - wanted)));
      views.push({ position, target, fov, clamped: false,
        rank: heights.reduce((sum, value) => sum + Math.min(0.4, value), 0) / heights.length + Math.min(...heights) + prop * 3 - turned * 0.15 });
    }
  }
  return views.sort((a, b) => b.rank - a.rank);
}

/** A few rays that rule out most views before the full checks. */
function blocked({ position }, records, props, obstacles) {
  return records.some(record => viewObstruction(position, [centerOf(record.bounds.head), record.bounds.center], obstacles)) ||
    props.some(record => viewObstruction(position, [centerOf(record.bounds.held)], [...obstacles, ...meshesOf(record.root, mesh => !isHeld(mesh))]));
}

/** The share of the frame covered by something right in front of the camera. */
function covered(camera, reach, obstacles) {
  const ray = new THREE.Raycaster();
  let hits = 0;
  for (let x = 0; x < 12; x++) for (let y = 0; y < 7; y++) {
    ray.setFromCamera(new THREE.Vector2((x + 0.5) / 6 - 1, (y + 0.5) / 3.5 - 1), camera);
    ray.far = reach;
    if (ray.intersectObjects(obstacles, true).length) hits++;
  }
  return hits / 84;
}

const LOOMING_MAX = 0.12;
const looming = (candidate, records, loose) => covered(cameraFor(candidate.position, candidate.target, candidate.fov),
  Math.min(...records.map(record => record.bounds.center.distanceTo(candidate.position))) * 0.5, loose);

function heldPoints(points) {
  const box = new THREE.Box3().setFromPoints(points);
  const size = box.getSize(new THREE.Vector3());
  // A tiny prop still needs the hand around it to read as held.
  box.expandByScalar(Math.max(0, (0.3 - Math.max(size.x, size.y, size.z)) / 2));
  return [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, y, z))));
}

function heldObstructed({ bounds, root }, position, obstacles, records) {
  const center = centerOf(bounds.held);
  const points = [center, ...bounds.held.map(point => point.clone().lerp(center, 0.5))];
  const bodies = [...root.children.filter(mesh => mesh.name !== 'held'), ...records.filter(record => record.root !== root).map(record => record.root)];
  return points.filter(point => viewObstruction(position, [point], [...obstacles, ...bodies])).length > points.length / 2;
}

function cameraInside(position, obstacles) {
  return obstacles.some(group => {
    let collision = false;
    group.traverse(mesh => {
      if (!mesh.isMesh || mesh.isInstancedMesh || collision) return;
      mesh.geometry.computeBoundingBox();
      const local = mesh.worldToLocal(position.clone());
      if (!mesh.geometry.boundingBox.containsPoint(local)) return;
      if (mesh.geometry.type === 'BoxGeometry') collision = true;
      else if (mesh.geometry.type === 'SphereGeometry') collision = local.length() < mesh.geometry.parameters.radius;
      else if (mesh.geometry.type === 'CylinderGeometry') {
        const { radiusTop, radiusBottom, height } = mesh.geometry.parameters;
        const radius = THREE.MathUtils.lerp(radiusBottom, radiusTop, local.y / height + 0.5);
        collision = Math.hypot(local.x, local.z) < radius;
      }
    });
    return collision;
  });
}

function candidateFor(points, target, yaw, shot, fill, limits, shoulderBounds, shoulder, focusBounds, axis, { back = 1, side: spread = 1, mirror = false } = {}) {
  const explicitFov = shot.fov > 0;
  const defaultFov = shot.type === 'wide' ? 42 : shot.type === 'close-up' ? 30 : 36;
  let fov = explicitFov ? clamp(shot.fov, 1, 100) : defaultFov;
  let position;
  if (shot.type === 'over-shoulder' && shoulder && shoulderBounds) {
    const origin = vector(shoulder.position);
    const away = origin.clone().sub(focusBounds.center).setY(0).normalize();
    const side = new THREE.Vector3(away.z, 0, -away.x);
    if (axis && side.dot(axis.normal) < 0) side.negate();
    if (mirror) side.negate();
    side.multiplyScalar(0.78 * spread);
    const offset = away.multiplyScalar(1.05 * back).add(side);
    if (!shot.yaw) offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    position = origin.add(offset);
    position.y = shoulderBounds.center.y + 0.08;
    if (shot.yaw) position.sub(target).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw).add(target);
  } else {
    const heading = direction(yaw, shot.type === 'wide' ? 8 * RAD : 3 * RAD);
    position = target.clone().addScaledVector(heading, fittedDistance(points, target, heading, fov, fill));
  }
  if (shot.distance !== 1) {
    position.x = target.x + (position.x - target.x) * shot.distance;
    position.z = target.z + (position.z - target.z) * shot.distance;
  }
  position.y += shot.height;
  const restricted = restrict(position, limits);
  const clamped = restricted.distanceToSquared(position) > 0.0001;
  position = restricted;
  if (shot.type === 'over-shoulder' && shoulderBounds) {
    const towardFocus = target.clone().sub(position);
    const towardShoulder = shoulderBounds.center.clone().sub(position);
    const distance = towardFocus.length();
    target.copy(position).add(towardFocus.normalize().lerp(towardShoulder.normalize(), 0.21).normalize().multiplyScalar(distance));
    if (!explicitFov && shot.distance === 1) fov = Math.max(fitFov(position, target, points, fill), fitFov(position, target, [shoulderBounds.center], 0.98));
  } else if (!explicitFov && clamped && shot.distance === 1) {
    fov = fitFov(position, target, points, fill);
  }
  return { position, target, fov, clamped };
}

const cropOf = ({ bounds }, type) => type === 'close-up' ? bounds.close : bounds.medium;

function assess(candidate, expected, points, fill, obstacles, records, shoulderBounds, axis, automaticAngle, type, insert = null, extra = []) {
  const { position, target, fov } = candidate;
  const camera = cameraFor(position, target, fov);
  const region = projectBounds(points, camera);
  const heads = expected.map(({ actor, bounds }) => {
    const otherActors = records.filter(record => record.actor !== actor).map(record => record.root);
    const head = new THREE.Box3().setFromPoints(bounds.head);
    const upper = bounds.center.clone().setY(head.max.y - 0.025);
    const obstructed = viewObstruction(position, [bounds.center, upper], [...obstacles, ...otherActors]);
    return { actor, bounds: projectBounds(bounds.head, camera), obstructed };
  });
  const warnings = [];
  if (!region.inside) warnings.push('Expected shot region is cropped.');
  const extent = insert ? Math.max(region.height, (region.bounds.max.x - region.bounds.min.x) / 2) : region.height;
  if (insert && heldObstructed(insert, position, obstacles, records)) warnings.push(insert.actor.name + (insert.actor.held.hold === 'rest' ? ': resting prop obstructed.' : ': held prop obstructed.'));
  // People side by side fill the width, so each of them is measured instead of the region.
  const small = extra.length ? expected.some(record => projectBounds(cropOf(record, type), camera).height < 0.26) : extent < (shoulderBounds ? 0.26 : fill * 0.68);
  if (small) warnings.push('Expected subject is too small for this shot size.');
  if (region.height > 0.96) warnings.push('Expected subject is too large for this shot size.');
  for (const head of heads) {
    if (!head.bounds.inside || head.bounds.bounds.max.y > 0.96) warnings.push(head.actor.name + ': head cropped or insufficient headroom.');
    if (head.obstructed) warnings.push(head.actor.name + ': head obstructed.');
    if (type === 'wide') {
      const actor = records.find(record => record.actor === head.actor);
      if (projectBounds(actor.bounds.body, camera).height < 0.14) warnings.push(head.actor.name + ': subject is very small in the wide shot.');
      const others = records.filter(record => record !== actor).map(record => record.root);
      const hidden = actor.samples.body.filter(point => viewObstruction(position, [point], others)).length;
      if (hidden > actor.samples.body.length / 3) warnings.push(head.actor.name + ': hidden behind another character.');
    }
    if (automaticAngle && (type === 'medium' || type === 'close-up') && !extra.some(record => record.actor === head.actor)) {
      const toCamera = position.clone().sub(vector(head.actor.position)).setY(0).normalize();
      if (toCamera.dot(direction(head.actor.rotationY, 0)) < 0.25) warnings.push(head.actor.name + ': face is turned away from the camera.');
    }
  }
  for (const record of expected) warnings.push(...bodyWarnings(record, camera, obstacles, records));
  if (cameraInside(position, [...obstacles, ...records.map(record => record.root)])) warnings.push('Camera intersects scene geometry.');
  if (axis && position.clone().sub(axis.center).dot(axis.normal) < -0.01) warnings.push('Camera crosses the dialogue axis.');
  if (shoulderBounds) {
    if (!projectBounds(shoulderBounds.medium, camera).visible) warnings.push('Over-shoulder foreground character is outside the frame.');
    if (viewObstruction(position, [shoulderBounds.center], obstacles)) warnings.push('Over-shoulder foreground character is obstructed.');
  }
  return { warnings, regionHeight: region.height, heads: heads.map(head => ({
    name: head.actor.name, visible: head.bounds.inside, headroom: (1 - head.bounds.bounds.max.y) / 2, obstructed: head.obstructed,
  })) };
}

// How much of a subject may be hidden, and of its surroundings covered, before other cameras are compared.
const HIDDEN_CLEAR = 0.12;
const CROWDED_CLEAR = 0.2;
// A move has to gain more than the usual preferences are worth, so ordinary frames keep their camera.
const WORTH_MOVING = 3;

/** How well a camera shows what the shot is about. Each target has its meshes, what hides them besides scenery, and the points it is framed by. */
function clarity(candidate, targets, scenery) {
  const camera = cameraFor(candidate.position, candidate.target, candidate.fov);
  const seen = targets.map(target => {
    const front = between(scenery, target.points, candidate.position);
    const { pixels, open } = seenPixels(target.meshes, [...front, ...target.others], camera);
    return { ...target, hidden: open ? 1 - pixels / open : 1, crowded: crowding(target.points, camera, front) };
  });
  const hidden = Math.max(...seen.map(item => item.hidden)), crowded = Math.max(...seen.map(item => item.crowded));
  return { seen, hidden, crowded, clear: hidden <= HIDDEN_CLEAR && crowded <= CROWDED_CLEAR };
}

const bodyObstructed = text => text.endsWith(': body obstructed.');
/** Being mostly hidden costs more than being small, turned away and across the axis together. */
const viewCost = (candidate, { hidden, crowded }) => candidate.warnings.filter(text => !bodyObstructed(text)).length * 10 + candidate.fit + hidden * 45 + crowded * 20;

/** The best of the candidates, or the current one when none is clearly better. Stops at a clear one without other faults. */
function clearest(best, candidates, targets, scenery, allowed = () => true) {
  let current = { candidate: best, view: clarity(best, targets, scenery) };
  if (current.view.clear) return current;
  const rated = item => ({ ...item, cost: viewCost(item.candidate, item.view) + (item.candidate.change ?? 0) });
  current = rated(current);
  let winner = current;
  for (const candidate of candidates) {
    // Nothing the measurement finds can make up for more faults than this.
    if (viewCost(candidate, { hidden: 0, crowded: 0 }) + candidate.change >= Math.min(winner.cost, current.cost - WORTH_MOVING)) continue;
    const item = rated({ candidate, view: clarity(candidate, targets, scenery) });
    if (item.cost < winner.cost && item.cost < current.cost - WORTH_MOVING && allowed(candidate)) winner = item;
  }
  return winner;
}

/** The notes of a frame, with the measured body instead of a few points on it. */
function clarityNotes(warnings, { seen }) {
  return [...warnings.filter(text => !seen.some(item => text === item.fault)), ...seen.flatMap(({ name, fault, hidden, crowded }) => [
    ...(hidden > 1 / 3 ? [fault] : []),
    ...(hidden > 0.5 ? [name + ': mostly hidden by the scenery, and no clearer camera was found.'] : []),
    ...(hidden <= 0.5 && crowded > 0.5 ? [name + ': scenery in front of them fills much of the frame, and no clearer camera was found.'] : []),
  ])];
}

function compileObjectCamera(space, part, settings, manual) {
  const root = buildPart(part);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  disposeGeometry(root);
  const points = [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, y, z))));
  const target = box.getCenter(new THREE.Vector3());
  const fill = settings.type === 'close-up' ? 0.82 : 0.6;
  // The reference camera's side is the side the location was modelled from.
  const reference = vector(space.analysisCamera.position).sub(target);
  const baseAngle = Math.atan2(reference.x, reference.z);
  const offsets = settings.yaw ? [settings.yaw] : [0, 15, -15, 30, -30, 45, -45, 60, -60];
  const obstacles = space.parts.filter(item => item.kind !== 'opening').map(item => {
    const group = buildPart(item);
    group.updateMatrixWorld(true);
    return group;
  });
  const own = new Set([part.id, ...space.parts.filter(item => item.parentId === part.id).map(item => item.id)]);
  const others = obstacles.filter(group => !own.has(group.name));
  const limits = locationLimits(space);
  const visiblePoints = [0.25, 0.5, 0.75].map(share => target.clone().setY(box.min.y + (box.max.y - box.min.y) * share));
  const scored = offset => {
    const candidate = candidateFor(points, target.clone(), baseAngle + offset * RAD, settings, fill, limits);
    const result = assess(candidate, [], points, fill, obstacles, [], null, null, false, settings.type);
    if (viewObstruction(candidate.position, visiblePoints, others)) result.warnings.push(part.name + ': view obstructed.');
    const change = Math.abs(offset) / 90;
    return { ...candidate, ...result, change, fit: 0, score: result.warnings.length * 10 + change };
  };
  let best;
  try {
    for (const offset of offsets) {
      const candidate = scored(offset);
      if (!best || candidate.score < best.score) best = candidate;
      if (!candidate.warnings.length) break;
    }
    if (settings.cameraRules >= 3 && !manual) {
      const scenery = drawnScenery(space.parts), front = scenery.filter(group => !own.has(group.name));
      const targets = [{ name: part.name, fault: part.name + ': view obstructed.', meshes: scenery.filter(group => own.has(group.name)).flatMap(group => meshesOf(group, () => true)), others: [], points }];
      const { candidate, view } = clearest(best, offsets.map(scored), targets, front);
      best = { ...candidate, warnings: clarityNotes(candidate.warnings, view) };
    }
  } finally {
    for (const group of obstacles) disposeGeometry(group);
  }
  return { position: best.position.toArray(), target: best.target.toArray(), fov: best.fov, warnings: best.warnings, required: [], hidden: [], subjects: [], heldRequired: [],
    framing: { regionHeight: best.regionHeight, heads: best.heads } };
}

/** @param {object[]} [named] The actors the plan says must be seen. Without it the shot's structure decides. */
export function compileCamera(space, actors, focus, shoulder, shot, named = undefined) {
  const settings = { ...shot, yaw: shot.yaw ?? 0, height: shot.height ?? 0, distance: shot.distance ?? 1, fov: shot.fov ?? 0 };
  if (!focus) {
    const object = settings.type !== 'wide' && space.parts.find(part => part.id === shot.focusId && !['ground', 'platform', 'opening'].includes(part.kind));
    if (object) return compileObjectCamera(space, object, settings, settings.yaw !== 0 || settings.height !== 0 || settings.distance !== 1 || settings.fov !== 0 || Boolean(VIEWS[shot.view]));
    const target = vector(space.analysisCamera.target);
    const position = vector(space.analysisCamera.position).sub(target)
      .applyAxisAngle(new THREE.Vector3(0, 1, 0), settings.yaw * RAD);
    position.x *= settings.distance;
    position.z *= settings.distance;
    position.y += settings.height;
    return { position: position.add(target).toArray(), target: target.toArray(), fov: settings.fov || space.analysisCamera.fov, warnings: [], required: [], hidden: [], subjects: [], heldRequired: [], framing: undefined };
  }
  const records = actors.map(actor => {
    const root = buildActor(actor);
    const bounds = actorBounds(root);
    return { actor, bounds, root, samples: bodySamples(root) };
  });
  const focal = records.find(record => record.actor === focus);
  const foreground = records.find(record => record.actor === shoulder && shoulder !== focus);
  const type = settings.type === 'over-shoulder' && !foreground ? 'medium' : settings.type;
  settings.type = type;
  const heldFocus = Boolean(focal.actor.held) && focal.actor.held.propId === shot.focusId;
  const insert = heldFocus && type === 'close-up' ? focal : null;
  const everyone = named ? records.filter(record => named.includes(record.actor)) : records;
  const main = insert ? [] : [focal];
  const structure = type === 'over-shoulder' ? [focal, foreground] : main;
  // People the plan needs beyond the ones this kind of shot is built around.
  const extra = type === 'wide' || !named ? [] : everyone.filter(record => !structure.includes(record));
  const expected = type === 'wide' ? everyone : [...main, ...extra];
  const explicitAngle = settings.yaw !== 0;
  const manualCamera = explicitAngle || settings.height !== 0 || settings.distance !== 1 || settings.fov !== 0;
  // A prop put down must not move a camera the user set, unless the shot is about that prop.
  const restCounts = !manualCamera || heldFocus;
  const core = type === 'wide' ? (everyone.length ? everyone : records).flatMap(record => [...record.bounds.body, ...(restCounts && record.actor.held?.hold === 'rest' ? record.bounds.held : [])])
    : insert ? heldPoints(focal.bounds.held) : type === 'close-up' ? focal.bounds.close
    : heldFocus ? [...focal.bounds.medium, ...focal.bounds.held] : focal.bounds.medium;
  const points = extra.length ? [...core, ...extra.flatMap(record => cropOf(record, type))] : core;
  const landmark = type === 'wide' && space.parts.find(part => part.id === shot.focusId);
  if (landmark) points.push(vector(landmark.position));
  const fill = type === 'wide' ? 0.65 : insert ? (focal.actor.held.size > 0.7 ? 0.8 : 0.5) : type === 'close-up' ? 0.82 : 0.78;
  const axis = dialogueAxis(actors, focus, shoulder);
  const angle = type === 'over-shoulder' ? 0 : preferredYaw(space, focus, axis, type);
  const limits = locationLimits(space);
  const target = centerOf(points);
  const baseAngle = explicitAngle && type !== 'over-shoulder'
    ? Math.atan2(space.analysisCamera.position[0] - space.analysisCamera.target[0], space.analysisCamera.position[2] - space.analysisCamera.target[2]) : angle;
  const offsets = explicitAngle ? [settings.yaw] : [0, 15, -15, 30, -30, 45, -45, 60, -60, 75, -75, 90, -90];
  const obstacles = space.parts.filter(part => part.kind !== 'opening').map(part => {
    const root = buildPart(part);
    root.updateMatrixWorld(true);
    return root;
  });
  // The plan may leave out the person it frames. An over-shoulder shot without its foreground is another shot.
  const needed = record => !named || everyone.includes(record);
  const required = type === 'wide' ? everyone : [...structure, ...extra].filter(record => needed(record) || type === 'over-shoulder' && record === foreground);
  const subjects = expected.filter(needed);
  const drawn = [];
  // The plain shapes are coarser than what the frame shows: a crown reaches the ground. Judge by the drawn ones.
  const draw = () => {
    if (drawn.length) return;
    if (shot.cameraRules >= 3) return void drawn.push(...drawnScenery(space.parts));
    for (const part of space.parts) if (part.kind !== 'opening') {
      const root = buildDisplayPart(part, space.parts);
      root.updateMatrixWorld(true);
      drawn.push(root);
    }
  };
  if (extra.length) draw();
  const seenThrough = extra.length ? drawn : obstacles;
  const hiddenIn = (view, scenery = seenThrough) => required.filter(record => fullyHidden(record, view, scenery, records));
  // Over the shoulder the foreground person is meant to be in the way, so only scenery counts there.
  const targets = () => {
    const held = mesh => mesh.name === 'held';
    const prop = { name: focal.actor.name + ' · held prop', fault: focal.actor.name + (focal.actor.held?.hold === 'rest' ? ': resting prop obstructed.' : ': held prop obstructed.'),
      meshes: meshesOf(focal.root, held), others: [...meshesOf(focal.root, mesh => !held(mesh)), ...records.filter(record => record !== focal).map(record => record.root)], points: insert ? core : focal.bounds.held };
    const watched = insert ? [] : type === 'wide' || required.length ? required : [focal];
    return [...(heldFocus ? [prop] : []), ...watched.map(record => ({ name: record.actor.name, fault: record.actor.name + ': body obstructed.', meshes: meshesOf(record.root, mesh => !held(mesh)), others: [],
      points: type === 'wide' ? record.bounds.body : type === 'over-shoulder' ? record.bounds.head : cropOf(record, type) }))];
  };
  let best, hidden, shown;
  try {
    const view = option => {
      const { offset, height = 0, distance = 1 } = option;
      const yaw = baseAngle + offset * RAD;
      const framing = height || distance !== 1 ? { ...settings, height, distance } : settings;
      const candidate = candidateFor(points, target.clone(), yaw, framing, fill, limits, foreground?.bounds, shoulder, focal.bounds, axis, option);
      if (!insert && !extra.length && type !== 'wide' && type !== 'over-shoulder' && settings.yaw === 0) {
        const heading = candidate.position.clone().sub(candidate.target).normalize();
        const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), heading).normalize();
        const screenSide = Math.sign(direction(focus.rotationY, 0).dot(right));
        const amount = candidate.position.distanceTo(candidate.target) * Math.tan(candidate.fov * RAD / 2) * ASPECT * 0.22;
        candidate.target.addScaledVector(right, (screenSide || 1) * amount * 0.75);
        if (candidate.clamped) {
          if (!settings.fov && settings.distance === 1) candidate.fov = fitFov(candidate.position, candidate.target, points, fill);
        }
      }
      if (framing !== settings && !settings.fov && type !== 'over-shoulder') candidate.fov = fitFov(candidate.position, candidate.target, points, fill);
      return candidate;
    };
    const score = (candidate, scenery = seenThrough) => {
      const result = assess(candidate, expected, points, fill, scenery, records, type === 'over-shoulder' ? foreground?.bounds : null, axis, !explicitAngle, type, insert, extra);
      const faults = result.warnings.filter(text => restCounts || !text.endsWith('resting prop obstructed.')).length;
      const fit = Math.abs(result.regionHeight - fill);
      return { ...candidate, ...result, faults, fit, score: faults * 10 + fit };
    };
    for (const option of (!manualCamera && VIEWS[shot.view]) || turns(...offsets)) {
      const candidate = score(view(option));
      if (!best || candidate.score < best.score) best = candidate;
      if (candidate.faults === 0) break;
    }
    hidden = hiddenIn(best);
    const searches = shot.cameraRules >= 2 && !VIEWS[shot.view] && !manualCamera;
    const inside = candidate => cameraInside(candidate.position, [...obstacles, ...records.map(record => record.root)]);
    const unclear = candidate => extra.length > 0 && (inside(candidate) || !showsRequired(cameraFor(candidate.position, candidate.target, candidate.fov), subjects, heldFocus ? [focal] : [], drawn, records));
    if ((hidden.length || searches && unclear(best)) && !manualCamera) {
      let clear, checked = 0;
      for (const option of rescueViews(type)) {
        const candidate = view(option);
        if (hiddenIn(candidate).length || inside(candidate)) continue;
        if (extra.length && ++checked > SEARCH_LIMIT) break;
        if (unclear(candidate)) continue;
        const scored = score(candidate);
        // Seeing the character matters more here than keeping the preferred side of the axis.
        scored.score += option.change + 5 * scored.warnings.filter(text => text.includes('obstructed')).length;
        if (!clear || scored.score < clear.score) clear = scored;
        if (!scored.warnings.length) break;
      }
      if (clear) [best, hidden] = [clear, []];
    }
    const compared = shot.cameraRules >= 3 && searches ? targets() : [];
    const looseIn = scenery => scenery.filter(root => !space.parts.some(part => part.id === root.name && STRUCTURE.includes(part.kind)));
    const allowed = candidate => !hiddenIn(candidate).length && !unclear(candidate);
    if (compared.length) {
      const scenery = drawnScenery(space.parts), loose = looseIn(scenery), near = required.length ? required : [focal];
      // A move must not put something new right in front of the camera.
      const most = Math.max(LOOMING_MAX, looming(best, near, loose));
      // Farther around the shoulder the shot would no longer be over the shoulder.
      const turned = offsets.filter(offset => type !== 'over-shoulder' || Math.abs(offset) <= 30);
      const options = turned.map(offset => ({ ...score(view({ offset })), change: Math.abs(offset) / 45 }));
      shown = clearest(best, options, compared, scenery, candidate => looming(candidate, near, loose) <= most && allowed(candidate));
      if (shown.candidate !== best) [best, hidden] = [shown.candidate, []];
    }
    const buried = () => Boolean(shown) && shown.view.hidden > 1 / 3;
    if (type === 'wide' && searches && everyone.length) {
      draw();
      const props = records.filter(record => record.bounds.held && record.actor.held && (everyone.includes(record) || heldFocus && record === focal));
      if (hidden.length || buried() || !showsRequired(cameraFor(best.position, best.target, best.fov), everyone, props, drawn, records)) {
        const grounds = drawn.filter(root => space.parts.some(part => part.id === root.name && part.kind === 'ground'));
        const loose = looseIn(drawn);
        let clear, checked = 0;
        for (const candidate of anchoredViews(everyone, [...points, ...props.flatMap(record => record.bounds.held)], props, limits, best)) {
          if (blocked(candidate, everyone, props, drawn)) continue;
          if (++checked > SEARCH_LIMIT) break;
          const camera = cameraFor(candidate.position, candidate.target, candidate.fov);
          if (inside(candidate) || underground(candidate.position, grounds)) continue;
          if (looming(candidate, everyone, loose) > LOOMING_MAX) continue;
          if (!showsRequired(camera, everyone, props, drawn, records)) continue;
          const scored = score(candidate, drawn);
          if (scored.warnings.some(text => /obstructed|hidden behind|cropped|intersects/.test(text)) || hiddenIn(candidate, drawn).length) continue;
          const crosses = scored.warnings.some(text => text.includes('dialogue axis'));
          if (compared.length) {
            const seen = clarity(scored, compared, drawnScenery(space.parts)), cost = viewCost(scored, seen);
            if (!clear || cost < clear.cost - WORTH_MOVING) clear = { ...scored, seen, cost };
            if (seen.clear && !crosses) break;
            continue;
          }
          if (!clear || !crosses) clear = scored;
          if (!crosses) break;
        }
        if (clear) [best, hidden] = [clear, []];
        if (clear && shown) shown = { candidate: clear, view: clear.seen };
      }
    }
    if (type === 'over-shoulder' && searches) {
      const headShare = view => pixelsOf(foreground, isHead, cameraFor(view.position, view.target, view.fov), obstacles, records).pixels / (WIDTH * HEIGHT);
      let share = headShare(best);
      for (const option of share > FOREGROUND_HEAD_MAX ? [1, 2, 3].flatMap(side => [1.5, 2, 3, 4].map(back => ({ offset: 0, back, side }))) : []) {
        const candidate = score(view(option));
        const next = headShare(candidate);
        if (candidate.faults > best.faults || hiddenIn(candidate).length || next >= share) continue;
        if (shown) {
          const seen = clarity(candidate, compared, drawnScenery(space.parts));
          if (seen.hidden > Math.max(HIDDEN_CLEAR, shown.view.hidden)) continue;
          shown = { candidate, view: seen };
        }
        [best, hidden, share] = [candidate, [], next];
        if (share <= FOREGROUND_HEAD_MAX) break;
      }
    }
  } finally {
    for (const root of shot.cameraRules >= 3 ? obstacles : [...obstacles, ...drawn]) disposeGeometry(root);
    for (const record of records) disposeGeometry(record.root);
  }
  const warnings = [...hidden.map(record => hiddenWarning(record.actor.name)), ...(shown ? clarityNotes(best.warnings, shown.view) : best.warnings)];
  const frame = cameraFor(best.position, best.target, best.fov);
  for (const { actor, bounds } of type === 'close-up' ? [] : records) {
    if (actor.held?.hold === 'rest' && !projectBounds(bounds.held, frame).visible) warnings.push(actor.name + ': resting prop is outside this frame.');
  }
  if (best.clamped) warnings.unshift('Camera adjusted to the actual location bounds; framing revalidated.');
  if (shot.type === 'over-shoulder' && type !== shot.type) warnings.push('Over-shoulder shot requires a second character; using medium framing.');
  return { position: best.position.toArray(), target: best.target.toArray(), fov: best.fov, warnings,
    required: required.map(record => records.indexOf(record)), hidden: hidden.map(record => records.indexOf(record)),
    subjects: subjects.map(record => records.indexOf(record)),
    heldRequired: actors.flatMap(({ held }, index) => held && (held.propId === shot.focusId || type === 'wide' && everyone.includes(records[index]) && (held.hold !== 'rest' || restCounts)) ? [index] : []),
    framing: { regionHeight: best.regionHeight, heads: best.heads } };
}
