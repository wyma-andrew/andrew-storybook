import { containsXZ, isLevelSeat, onPlannedLevel, partTop, plannedLevels, STOREY, supportTop } from './space.js';
import { verticalSpan } from './validate.js';
import { CROSS_LEGGED, HOLDS, localPoint, normalizeHandheld, crossLeggedBody, crossLeggedContacts, restSize, supportsCrossLegs } from './pose-contacts.js';

export const POSES = ['stand', 'sit-seat', 'sit-floor', 'kneel', 'walk', 'lie', 'sit-cross-legged'];
const separation = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const sameStorey = (a, b) => Math.abs(a[1] - b[1]) < STOREY;
const forward = angle => [Math.sin(angle), Math.cos(angle)];

function facesOwnSurface(space, actor) {
  const part = actor.facing?.partId && space.parts.find(item => item.id === actor.facing.partId);
  return Boolean(part) && ['ground', 'platform'].includes(part.kind) && containsXZ(part, actor.position) &&
    !(actor.levels && part.position[1] - part.dimensions[1] / 2 >= actor.levels.high + STOREY);
}

function orientation(space, actor, actors) {
  const underfoot = facesOwnSurface(space, actor);
  const from = actor.travel?.from;
  if (from && (underfoot || !(actor.facing?.name || actor.facing?.partId)) && Math.hypot(actor.position[0] - from[0], actor.position[2] - from[1]) > 0.3) {
    return Math.atan2(actor.position[0] - from[0], actor.position[2] - from[1]);
  }
  const facing = underfoot ? null : actor.facing;
  const target = facing?.name ? actors.find(other => other.name === facing.name)?.position
    : facing?.partId ? space.parts.find(part => part.id === facing.partId)?.position : facing?.toward;
  const { plannedAt } = actor;
  // Staging may move a walker past what they head for. That must not turn them back.
  if (target && plannedAt && (target[0] - plannedAt[0]) * (target[0] - actor.position[0]) + (target[2] - plannedAt[2]) * (target[2] - actor.position[2]) < 0) {
    return Math.atan2(target[0] - plannedAt[0], target[2] - plannedAt[2]);
  }
  if (target && separation(target, actor.position) > 0.01) {
    return Math.atan2(target[0] - actor.position[0], target[2] - actor.position[2]);
  }
  if (Number.isFinite(facing?.yawDeg)) return facing.yawDeg * Math.PI / 180;
  const anchor = space.parts.find(part => part.id === actor.anchorId);
  return (anchor?.frontDeg ?? anchor?.yawDeg ?? 0) * Math.PI / 180;
}

export function seatOf(space, actor) {
  if (actor.pose !== 'sit-seat' && (actor.pose !== 'sit-cross-legged' || (actor.placement ?? 'on') !== 'on')) return null;
  const anchor = space.parts.find(part => part.id === actor.anchorId);
  return anchor && isLevelSeat(anchor) ? anchor : null;
}

function footprint(pose, position, angle) {
  if (pose === 'sit-cross-legged') return [position, ...crossLeggedContacts(position, angle)];
  const dimensions = pose === 'walk' || pose === 'kneel' || pose === 'sit-floor' ? [0.35, 0.55] : [0.25, 0.2];
  const offsets = pose === 'lie' ? [[0, 0], [-0.35, 0], [0.35, 0], [-0.35, 1.8], [0.35, 1.8]]
    : [[0, 0], ...[-1, 1].flatMap(x => [-1, 1].map(z => [x * dimensions[0], z * dimensions[1]]))];
  return offsets.map(([x, z]) =>
    [position[0] + x * Math.cos(angle) + z * Math.sin(angle), position[1], position[2] - x * Math.sin(angle) + z * Math.cos(angle)]);
}

const floorUnder = (space, actor, point) => supportTop(space, point, ['stand'], actor.levels?.high);

function groundContact(space, actor, position, angle) {
  const points = footprint(actor.pose, position, angle);
  const heights = points.map(point => floorUnder(space, actor, point));
  if (heights.some(height => !Number.isFinite(height)) || Math.max(...heights) - Math.min(...heights) > 0.12) return null;
  return Math.max(...heights);
}

const bodyHeight = pose => pose === 'lie' ? 0.45 : ['kneel', 'sit-floor', 'sit-cross-legged'].includes(pose) ? 1.45 : pose === 'sit-seat' ? 1 : 1.8;

function blocker(space, actor, position) {
  const top = position[1] + bodyHeight(actor.pose);
  return space.parts.find(part => (part.usable === 'blocked' || part.usable === 'sit') &&
    (!seatOf(space, actor) || (part.id !== actor.anchorId && part.parentId !== actor.anchorId)) &&
    containsXZ(part, position, -0.24) && part.position[1] - part.dimensions[1] / 2 < top - 0.05 && partTop(part) > position[1] + 0.05);
}

function inVegetation(space, actor, position) {
  return actor.pose !== 'walk' && space.parts.some(part => part.usable === 'passable' && part.id !== actor.anchorId &&
    ['stalk-cluster', 'mass'].includes(part.shape) && containsXZ(part, position, -0.35) &&
    part.position[1] - part.dimensions[1] / 2 < position[1] + 1 && partTop(part) > position[1] + 0.25);
}

const atBodyHeight = (part, floor) => part.position[1] - part.dimensions[1] / 2 < floor + 0.6 && partTop(part) > floor + 0.6;

/** The middle of the stretch where a straight line passes through the part's outline, or null. */
function crossedAt(part, from, to) {
  const angle = part.yawDeg * Math.PI / 180;
  const local = ([x, , z]) => [(x - part.position[0]) * Math.cos(angle) - (z - part.position[2]) * Math.sin(angle), (x - part.position[0]) * Math.sin(angle) + (z - part.position[2]) * Math.cos(angle)];
  const start = local(from), end = local(to);
  let enter = 0, leave = 1;
  for (const [axis, half] of [part.dimensions[0] / 2, part.dimensions[2] / 2].entries()) {
    const step = end[axis] - start[axis];
    if (Math.abs(step) < 1e-9) {
      if (Math.abs(start[axis]) > half) return null;
      continue;
    }
    const edges = [(-half - start[axis]) / step, (half - start[axis]) / step];
    enter = Math.max(enter, Math.min(...edges));
    leave = Math.min(leave, Math.max(...edges));
  }
  const share = (enter + leave) / 2;
  return enter < leave ? [from[0] + (to[0] - from[0]) * share, 0, from[2] + (to[2] - from[2]) * share] : null;
}

/**
 * Tells which floor positions lie on the same side of every wall, closed door and railing as `from`. A doorway
 * makes the door in it passable, but not a parapet or wall drawn across it. A spot inside a wall has no side, so
 * the side of `beside` counts there, unless that is part of a wall or doorway itself.
 */
function sameSide(space, from, beside = null) {
  const at = (kinds, floor) => space.parts.filter(part => kinds.includes(part.kind) && atBodyHeight(part, floor));
  const inside = point => at(['wall', 'railing'], from[1]).some(part => part.usable !== 'passable' && containsXZ(part, point));
  const sided = point => !space.parts.some(part => ['wall', 'railing', 'door', 'opening'].includes(part.kind) && containsXZ(part, point));
  const origin = beside && inside(from) && sided(beside) ? beside : from;
  const solid = part => part.usable !== 'passable' && !containsXZ(part, origin) && !(part.kind === 'door' && containsXZ(part, from));
  // A parapet on a raised floor stands above the body of someone on the ground outside, so both levels count.
  return position => ![from[1], position[1]].some(floor => at(['wall', 'railing', 'door'], floor).filter(solid).some(part => {
    const crossing = crossedAt(part, origin, position);
    return crossing && !(part.kind === 'door' && at(['opening'], floor).some(doorway => containsXZ(doorway, crossing)));
  }));
}

function validPosition(space, actor, point, actors, anchor, reachable = () => true) {
  if (anchor && (!containsXZ(anchor, point) || anchor.usable !== 'stand')) return null;
  const angle = orientation(space, { ...actor, position: point }, actors);
  const top = groundContact(space, actor, point, angle);
  if (top === null || !onPlannedLevel(actor.levels, top) || (anchor && Math.abs(top - partTop(anchor)) > 0.12)) return null;
  const position = [point[0], top, point[2]];
  if (blocker(space, actor, position) || actors.some(other => other !== actor && sameStorey(other.position, position) && separation(other.position, position) < 0.75)) return null;
  return reachable(position) ? position : null;
}

function nearbyPositions(origin, angle, radii) {
  return radii.flatMap(radius => [0, 20, -20, 40, -40, 65, -65, 90, -90, 135, -135, 180].map(offset => {
    const [x, z] = forward(angle + offset * Math.PI / 180);
    return [origin[0] + x * radius, 0, origin[2] + z * radius];
  }));
}

function nearestOnPart(part, point) {
  const angle = part.yawDeg * Math.PI / 180;
  const dx = point[0] - part.position[0], dz = point[2] - part.position[2];
  const clamp = (value, dimension) => Math.max(-Math.max(0, dimension / 2 - 0.55), Math.min(Math.max(0, dimension / 2 - 0.55), value));
  const x = clamp(dx * Math.cos(angle) - dz * Math.sin(angle), part.dimensions[0]);
  const z = clamp(dx * Math.sin(angle) + dz * Math.cos(angle), part.dimensions[2]);
  return [part.position[0] + x * Math.cos(angle) + z * Math.sin(angle), 0, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)];
}

function firstClear(space, actor, points, resolve, actors = []) {
  const positions = points.map(resolve).filter(Boolean);
  const reclines = actor.pose === 'lie' || actors.some(other => other !== actor && other.pose === 'lie');
  const roomy = !reclines ? positions : positions.filter(position => {
    const moved = { ...actor, position }, placed = actors.map(other => other === actor ? moved : other);
    moved.rotationY = orientation(space, moved, placed);
    return !lyingInto(space, moved).length && !placed.some(other => other !== moved && liesAcross(moved, other.pose === 'lie' ? { ...other, rotationY: orientation(space, other, placed) } : other));
  });
  return roomy.find(position => !inVegetation(space, actor, position)) ?? positions.find(position => !inVegetation(space, actor, position)) ?? positions[0];
}

/** Floor points no more than 7 cm apart under the whole body, so a thin post cannot fall between them. */
function bodyPoints(pose, position, angle) {
  if (pose === 'sit-cross-legged') return crossLeggedBody(position, angle);
  const [minX, maxX, minZ, maxZ] = pose === 'lie' ? [-0.35, 0.35, 0, 1.8] : pose === 'sit-seat' ? [-0.21, 0.21, -0.1, 0.14]
    : ['walk', 'kneel', 'sit-floor'].includes(pose) ? [-0.35, 0.35, -0.55, 0.55] : [-0.25, 0.25, -0.2, 0.2];
  const line = (min, max) => { const count = Math.ceil((max - min) / 0.07); return Array.from({ length: count + 1 }, (_, index) => min + index / count * (max - min)); };
  return line(minX, maxX).flatMap(x => line(minZ, maxZ).map(z => localPoint(position, angle, x, z)));
}

const edgeOfBody = (position, yaw, [x, , z]) => Math.abs((x - position[0]) * Math.cos(yaw) - (z - position[2]) * Math.sin(yaw)) > 0.25;

/** The solid parts a lying body goes into. Its position is at the feet, so the checks there do not see the rest of it. */
function lyingInto(space, { pose, position, rotationY }) {
  if (pose !== 'lie') return [];
  // The edges of the body are looser than its middle, so touching something is not going into it.
  const body = bodyPoints(pose, position, rotationY).filter(point => !edgeOfBody(position, rotationY, point));
  return space.parts.filter(part => ['blocked', 'sit'].includes(part.usable) && !part.pitchDeg && !part.rollDeg &&
    part.position[1] - part.dimensions[1] / 2 < position[1] + bodyHeight(pose) - 0.05 && partTop(part) > position[1] + 0.05 && body.some(point => containsXZ(part, point)));
}

/** Whether two bodies share the same space, when at least one of them lies down. */
function liesAcross(one, other) {
  if (one.pose !== 'lie' && other.pose !== 'lie' || Math.abs(one.position[1] - other.position[1]) >= bodyHeight('lie') || separation(one.position, other.position) > 3.8) return false;
  const inner = actor => bodyPoints(actor.pose, actor.position, actor.rotationY).filter(point => actor.pose !== 'lie' || !edgeOfBody(actor.position, actor.rotationY, point));
  const body = inner(other);
  return inner(one).some(a => body.some(b => separation(a, b) < 0.08));
}

export const isBroad = part => part.usable === 'stand' && ['ground', 'platform'].includes(part.kind) && Math.min(part.dimensions[0], part.dimensions[2]) >= 6;

function facingOnSeat(space, actor, actors, seat) {
  const angle = orientation(space, actor, actors);
  const front = seat.frontDeg * Math.PI / 180;
  return Number.isFinite(seat.frontDeg) && Math.cos(angle - front) < 0.7 ? front : angle;
}

/**
 * The clear spot on this surface nearest to the actor's position, with the pose and facing unchanged, or null.
 * Checks the whole body, not only its middle as `blocker` does. Equal distances resolve in a fixed order.
 */
function spotOnSurface(space, actor, actors, surface) {
  const reachable = sameSide(space, actor.position);
  const span = part => Math.hypot(part.dimensions[0], part.dimensions[2]) / 2;
  // The parts a body on this surface can meet. A lying body reaches 1.8 m.
  space = { ...space, parts: space.parts.filter(part => part.id === actor.facing?.partId || part.pitchDeg || part.rollDeg || separation(part.position, surface.position) <= span(part) + span(surface) + 2.5) };
  const top = partTop(surface), yaw = surface.yawDeg * Math.PI / 180;
  const [width, , depth] = surface.dimensions;
  const dx = actor.position[0] - surface.position[0], dz = actor.position[2] - surface.position[2];
  const from = [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];
  const offsets = (size, start, step) => Array.from({ length: Math.floor((size / 2 - start) / step) - Math.ceil((-size / 2 - start) / step) + 1 }, (_, index) => index + Math.ceil((-size / 2 - start) / step));
  const seated = seatOf(space, actor);
  // Legs hang over the front edge, so someone on a seat only slides along it.
  const slides = actor.pose !== 'sit-seat' ? () => true : width >= depth ? (_, z) => z === 0 : x => x === 0;
  const spots = step => offsets(width, from[0], step).flatMap(x => offsets(depth, from[1], step).filter(z => slides(x, z)).map(z => [x, z]))
    .sort((a, b) => a[0] ** 2 + a[1] ** 2 - b[0] ** 2 - b[1] ** 2 || a[0] - b[0] || a[1] - b[1]).map(([x, z]) => [x * step, z * step]);
  const tilted = part => part.pitchDeg || part.rollDeg;
  // A sloped roof reaches lower than its recorded height, so `hits` measures tilted parts at each point.
  const solids = space.parts.filter(part => part !== surface && part.usable !== 'passable' && (tilted(part) || partTop(part) > top + 0.02 && part.position[1] - part.dimensions[1] / 2 < top + bodyHeight(actor.pose)));
  const hits = (part, [x, y, z]) => {
    if (!tilted(part)) return containsXZ(part, [x, y, z]);
    const extent = verticalSpan(part, x, z);
    return Boolean(extent) && extent[0] < top + bodyHeight(actor.pose) && extent[1] > top + 0.02;
  };
  const resolve = ([x, z]) => {
    const point = localPoint(surface.position, yaw, from[0] + x, from[1] + z);
    point[1] = top;
    if (!containsXZ(surface, point) || blocker(space, actor, point) || !reachable(point)) return null;
    const moved = { ...actor, position: point };
    const placed = actors.map(other => other === actor ? moved : other);
    const position = !seated ? validPosition(space, actor, point, actors, surface)
      : !actors.some(other => other !== actor && sameStorey(other.position, point) && separation(other.position, point) < 0.75) ? point : null;
    if (!position) return null;
    const angle = seated ? facingOnSeat(space, moved, placed, seated) : orientation(space, moved, placed);
    const body = bodyPoints(actor.pose, position, angle);
    const supported = !seated ? footprint(actor.pose, position, angle).every(item => Math.abs(floorUnder(space, actor, item) - top) <= 0.02)
      : (actor.pose === 'sit-seat' ? body : crossLeggedContacts(position, angle)).every(item => containsXZ(surface, item));
    if (!supported || solids.some(part => body.some(item => hits(part, item)))) return null;
    const meets = other => other !== moved && Math.abs(other.position[1] - top) < 1.45 &&
      bodyPoints(other.pose, other.position, orientation(space, other, placed)).some(a => body.some(b => separation(a, b) < 0.08));
    return placed.some(meets) ? null : position;
  };
  // The finer pass runs only when nothing fits, so a gap a few centimetres wide is still found.
  for (const step of [0.05, 0.025]) {
    let planted = null;
    for (const spot of spots(Math.max(step, Math.max(width, depth) * step / 6))) {
      const position = resolve(spot);
      if (position && !inVegetation(space, actor, position)) return position;
      planted ??= position;
    }
    if (planted) return planted;
  }
  return null;
}

const OFFER_REACH = 1.45;

function stepWithinReach(space, actor, actors, warnings) {
  const partner = actor.held?.hold === 'offer' && actors.find(other => other !== actor && other.name === actor.facing?.name);
  if (!partner || (sameStorey(actor.position, partner.position) && separation(actor.position, partner.position) <= OFFER_REACH)) return false;
  const angle = Math.atan2(actor.position[0] - partner.position[0], actor.position[2] - partner.position[2]);
  const reachable = sameSide(space, partner.position);
  const position = seatOf(space, actor) ? null : firstClear(space, actor, nearbyPositions(partner.position, angle, [0.9, 1.05, 1.2, 1.35]),
    point => validPosition(space, { ...actor, levels: partner.levels }, point, actors.filter(other => other !== actor), null, reachable), actors);
  if (position) actor.position = position;
  warnings.push(actor.name + (position ? ': moved within reach to offer the prop.' : ': offered prop is out of reach.'));
  return Boolean(position);
}

// Metres from the landmark's edge. A body keeps its size, so these do not scale with the landmark or the location.
const LANDMARK_GAP = 0.8;
const NEARBY = [0.3, 0.6, 1];
const TRAVEL_NEARBY = [0.6, 1.2, 1.8, 2.4];
const landmarkReach = actor => LANDMARK_GAP + (actor.travel ? TRAVEL_NEARBY : NEARBY).at(-1) + 0.1;

/** Drawn on another storey than the plan means, whichever step put the character there. */
function levelProblem(space, actor) {
  const { levels } = actor;
  const passing = actor.travel && actor.pose === 'walk';
  const planned = levels && levels.planned !== null && !passing ? { low: levels.planned, high: levels.planned } : levels;
  if (onPlannedLevel(planned, actor.position[1])) return null;
  const anchor = space.parts.find(part => part.id === actor.anchorId);
  return actor.name + ': planned at ' + anchor.name + ', but the 3D blocking frame puts them on another level. Choose another anchor or placement.';
}

/** Why the staging does not show the planned placement, or null. */
function placementProblem(space, actor, planned) {
  const anchor = space.parts.find(part => part.id === actor.anchorId);
  if (!anchor) return planned ? actor.name + ': the planned location part does not exist. Choose an anchor.' : null;
  if (actor.unsupported) return actor.name + ': no clear supported position at ' + anchor.name + '. Choose another anchor or placement.';
  // Only a walk may end beside the step or doorway it passes.
  const passing = actor.travel && actor.pose === 'walk';
  const onSurface = actor.placement === 'on' && ['stand', 'sit'].includes(anchor.usable) && !isBroad(anchor) && !passing;
  return (onSurface ? containsXZ(anchor, actor.position) && Math.abs(actor.position[1] - partTop(anchor)) <= 0.12 : containsXZ(anchor, actor.position, -landmarkReach(actor))) ? levelProblem(space, actor)
    : actor.name + ': planned at ' + anchor.name + ', but the 3D blocking frame places them away from it. Choose another anchor or placement.';
}

function keepPosition(space, actor, actors, warnings) {
  const settled = actors.filter(other => other.kept || seatOf(space, other));
  const reachable = sameSide(space, actor.position);
  const [position, ...nearby] = [actor.position, ...nearbyPositions(actor.position, 0, [0.3, 0.6, 1])].map(point => validPosition(space, actor, point, settled, null, reachable));
  const resolved = position ?? nearby.find(Boolean);
  if (!position) warnings.push(actor.name + (resolved ? ': shifted slightly from the previous scene to fit this pose.' : ': previous position does not fit this pose; repositioned.'));
  return resolved;
}

/** Someone arriving or leaving belongs at the planned landmark, not beside the person they face. */
function stageTravel(space, actor, actors, anchor, partner, broadSurface) {
  const { from } = actor.travel;
  const onAnchor = actor.placement === 'on' && anchor.usable === 'stand';
  if (broadSurface) {
    if (!from || partner || actor.pose !== 'walk') return null;
    const start = [from[0], 0, from[1]];
    const others = actors.filter(other => other !== actor);
    const away = others.length ? Math.atan2(start[0] - others[0].position[0], start[2] - others[0].position[2]) : (anchor.frontDeg ?? anchor.yawDeg) * Math.PI / 180;
    return firstClear(space, actor, nearbyPositions(start, away, [3, 4.5, 6, 8]), point => validPosition(space, actor, point, actors, onAnchor ? anchor : null), actors);
  }
  if (validPosition(space, actor, actor.position, actors, onAnchor ? anchor : null)) return null;
  if (actor.pose === 'walk' && actor.facing?.partId) actor.plannedAt = actor.position;
  const same = onAnchor && spotOnSurface(space, actor, actors, anchor);
  if (same) return same;
  const origin = partner ? partner.position : from && [from[0], 0, from[1]];
  const outward = origin && separation(origin, actor.position) > 0.01 ? Math.atan2(actor.position[0] - origin[0], actor.position[2] - origin[2]) : (anchor.frontDeg ?? anchor.yawDeg) * Math.PI / 180;
  // The far side of the landmark first: outside a way in or out, seen from whoever is reached or left.
  const near = nearbyPositions(actor.position, outward, TRAVEL_NEARBY);
  const reachable = sameSide(space, actor.position, anchor.position);
  const beyond = point => (point[0] - actor.position[0]) * Math.sin(outward) + (point[2] - actor.position[2]) * Math.cos(outward) > 0.01;
  return firstClear(space, actor, [...near.filter(beyond), ...near.filter(point => !beyond(point))], point => validPosition(space, actor, point, actors, null, reachable), actors);
}

// Metres. Nearer than this, the middle of a surface already belongs to the scene.
const SCENE_REACH = 10;
// Metres to the others. Closer would read as an encounter, which the plan did not name.
const COMPANY = 2;
// Metres between people who are planned on one surface together, as `stageScene` sets them out.
const ABREAST = 0.8;

/** Whether one of two people covers the other when seen from `view`. */
function linedUp(view, one, other) {
  const [near, far] = separation(view, one) < separation(view, other) ? [one, other] : [other, one], reach = separation(view, far);
  return reach < 0.01 || Math.abs((far[0] - view[0]) * (near[2] - view[2]) - (far[2] - view[2]) * (near[0] - view[0])) / reach < 0.65;
}

/**
 * Starts whoever is planned `on` a broad surface near the scene. Such a surface names no spot, and its middle can lie
 * far from everyone, behind a wall. People who face each other there start together. Runs before the others are staged,
 * so that they already turn to the right place.
 */
function startNearScene(space, actors, staging) {
  const { position: view, target: look } = space.analysisCamera;
  const broad = actor => { const part = space.parts.find(item => item.id === actor.anchorId); return part && isBroad(part) ? part : null; };
  const faced = actor => actors.find(other => other !== actor && other.name === actor.facing?.name);
  const placed = actors.filter((actor, index) => actor.anchorId && (staging[index].kept || !broad(actor) || actor.placement !== 'on' && broad(actor).kind !== 'ground'));
  // A walk away from a known position starts there.
  const loose = actors.filter((actor, index) => broad(actor) && !staging[index].kept && actor.placement === 'on' && !(actor.travel?.from && actor.pose === 'walk' && !faced(actor)) &&
    !(placed.length ? placed.map(other => other.position) : [look]).some(point => separation(point, actor.position) <= SCENE_REACH));
  const groups = [];
  for (const actor of loose) {
    const own = groups.filter(group => group.some(other => faced(actor) === other || faced(other) === actor));
    for (const group of own) groups.splice(groups.indexOf(group), 1);
    groups.push([...own.flat(), actor]);
  }
  const sideOf = other => sameSide(space, other.position, space.parts.find(part => part.id === other.anchorId).position);
  const middle = [0, 1, 2].map(axis => placed.reduce((sum, other) => sum + other.position[axis], 0) / placed.length);
  const nearest = [...placed].sort((a, b) => separation(a.position, middle) - separation(b.position, middle));
  const roofs = space.parts.filter(part => ['roof', 'ceiling'].includes(part.kind));
  const walls = space.parts.filter(part => part.kind === 'wall');
  const inSight = point => !walls.some(wall => crossedAt(wall, view, point));
  const started = [];
  for (const group of groups) {
    // `stageOnGround` already brings one person to whoever they face.
    if (group.length === 1 && faced(group[0])) continue;
    const surface = broad(group[0]), floor = partTop(surface);
    const starts = placed.length ? [[middle, sideOf(nearest[0])], ...nearest.map(other => [other.position, sideOf(other)])]
      : [view, look].map(([x, , z]) => [look, sameSide(space, [x, floor, z])]);
    const heading = group.find(actor => actor.facing?.partId && !facesOwnSurface(space, actor));
    const goal = heading && space.parts.find(part => part.id === heading.facing.partId)?.position;
    // Side by side as the location image sees them, so nobody covers the other.
    const setOut = (point, reachable, gap, apart, open) => {
      const toward = Math.atan2(view[0] - point[0], view[2] - point[2]);
      const moved = actors.map(actor => group.includes(actor) ? { ...actor, position: localPoint([point[0], floor, point[2]], toward, (group.indexOf(actor) - (group.length - 1) / 2) * ABREAST, 0) } : actor);
      const members = group.map(actor => moved[actors.indexOf(actor)]);
      const spots = members.map(actor => placed.every(other => separation(other.position, actor.position) >= gap) && !(apart && [...placed, ...started].some(other => linedUp(view, other.position, actor.position))) ? validPosition(space, actor, actor.position, moved, broad(actor), reachable) : null);
      if (open && spots.some(spot => spot && roofs.some(roof => containsXZ(roof, spot)))) return null;
      return spots.every(Boolean) ? { spots, faults: (members.some((actor, index) => inVegetation(space, actor, spots[index])) ? 2 : 0) + (spots.every(inSight) ? 0 : 1) } : null;
    };
    // Planned on the ground, not in the building beside it: under a roof only when nothing else is near.
    const options = [[COMPANY, true, true], [0, false, true], [COMPANY, true, false], [0, false, false]].flatMap(([gap, apart, open]) => starts.map(([from, reachable]) => () => {
      // Whoever heads for something comes from the other side of the scene.
      const angle = goal ? Math.atan2(from[0] - goal[0], from[2] - goal[2]) : Math.atan2(view[0] - from[0], view[2] - from[2]);
      const found = [from, ...nearbyPositions(from, angle, [1.2, 2.4, 3.6, 5])].map(point => setOut(point, reachable, gap, apart, open)).filter(Boolean);
      return found.sort((a, b) => a.faults - b.faults)[0];
    }));
    for (const option of options) {
      const found = option();
      if (!found) continue;
      for (const [index, actor] of group.entries()) actor.position = found.spots[index];
      started.push(...group);
      break;
    }
  }
}

function stageOnGround(space, actor, actors, warnings) {
  const anchor = space.parts.find(part => part.id === actor.anchorId);
  const partner = actors.find(other => other.name === actor.facing?.name);
  const broadSurface = Boolean(anchor) && isBroad(anchor);
  const travelled = actor.travel && anchor && stageTravel(space, actor, actors, anchor, partner, broadSurface);
  if (travelled) return travelled;
  const reachable = sameSide(space, actor.position, broadSurface ? partner?.position : anchor?.position);
  // A broad surface names no exact spot, so whoever moves to the person they face belongs on that person's side.
  const besidePartner = broadSurface && partner ? sameSide(space, partner.position) : reachable;
  const requested = validPosition(space, actor, actor.position, actors, actor.placement === 'on' && anchor?.usable === 'stand' ? anchor : null);
  const needsInteraction = partner && broadSurface && separation(actor.position, partner.position) > 5;
  // Two actors authored around one small anchor are in contact range; keep that distance instead of the dialogue radii.
  const authored = partner && !broadSurface && anchor && actor.anchorId === partner.anchorId
    ? Math.max(0.8, separation(actor.position, partner.position)) : Infinity;
  const contactRadii = authored < 2.4 ? [authored, authored + 0.3, authored + 0.6].filter(radius => radius < 2.4) : [];
  if (requested && !needsInteraction) {
    if (!inVegetation(space, actor, requested)) return requested;
    const front = (anchor?.frontDeg ?? anchor?.yawDeg ?? 0) * Math.PI / 180;
    const points = contactRadii.length ? nearbyPositions(partner.position, front, contactRadii)
      : nearbyPositions(requested, front, [0.6, 1.2, 1.8, 2.4]);
    const support = actor.placement === 'on' && anchor?.usable === 'stand' ? anchor : null;
    const position = points.map(point => validPosition(space, actor, point, actors, support, reachable))
      .find(point => point && !inVegetation(space, actor, point));
    warnings.push(actor.name + (position ? ': moved clear of vegetation.' : ': stands in vegetation; no clear position nearby.'));
    return position ?? requested;
  }

  const searched = !requested && anchor?.usable === 'stand' && !broadSurface && actor.placement === 'on';
  if (searched) {
    const position = spotOnSurface(space, actor, actors, anchor);
    if (position) {
      warnings.push(actor.name + ': moved to the nearest clear spot on ' + anchor.name + '.');
      return position;
    }
  }

  // Facing turns the footprint, so a small obstacle can rule out the exact point. Stay at the landmark before looking elsewhere.
  if (!requested && anchor && !broadSurface && actor.placement !== 'on' && !contactRadii.length) {
    const outward = Math.atan2(actor.position[0] - anchor.position[0], actor.position[2] - anchor.position[2]);
    const position = firstClear(space, actor, nearbyPositions(actor.position, outward, NEARBY), point => validPosition(space, actor, point, actors, null, reachable), actors);
    if (position) {
      warnings.push(actor.name + ': shifted slightly to fit beside the landmark.');
      return position;
    }
  }

  if (partner && (broadSurface || !requested)) {
    const partnerAnchor = space.parts.find(part => part.id === partner.anchorId);
    const angle = (partnerAnchor?.frontDeg ?? partnerAnchor?.yawDeg ?? 0) * Math.PI / 180;
    const candidates = nearbyPositions(partner.position, angle, [...contactRadii, 2.4, 3, 3.6, 4.2]);
    const position = firstClear(space, actor, candidates, point => validPosition(space, actor, point, actors, broadSurface ? anchor : null, besidePartner), actors);
    if (position) {
      warnings.push(actor.name + ': adjusted to a supported interaction position.');
      return position;
    }
    if (broadSurface && anchor.kind === 'ground') {
      for (const point of candidates) {
        if (!containsXZ(anchor, point, 0.55)) continue;
        const position = validPosition(space, actor, point, actors, null, besidePartner);
        if (position && position[1] <= partner.position[1] && Math.abs(position[1] - partTop(anchor)) <= 1) {
          warnings.push(actor.name + ': adjusted to a nearby walkable surface above the selected ground.');
          return position;
        }
      }
    }
    for (const point of nearbyPositions(partner.position, angle, [4.8, 5.5])) {
      const position = validPosition(space, actor, point, actors, broadSurface ? anchor : null, besidePartner);
      if (position) {
        warnings.push(actor.name + ': adjusted to a supported interaction position.');
        return position;
      }
    }
  }
  if (requested) {
    if (needsInteraction) warnings.push(actor.name + ': interaction distance remains large; no suitable nearby surface.');
    return requested;
  }
  const surfaces = space.parts.filter(part => part.usable === 'stand' && !(searched && part === anchor));
  if (anchor?.usable === 'stand') surfaces.sort((a, b) => Number(b === anchor) - Number(a === anchor));
  else surfaces.sort((a, b) => separation(a.position, actor.position) - separation(b.position, actor.position));
  for (const surface of surfaces) {
    const point = nearestOnPart(surface, actor.position);
    const candidates = [point, ...nearbyPositions(point, 0, [0.6, 1.2, 2.4]), surface.position];
    const position = firstClear(space, actor, candidates, candidate => validPosition(space, actor, candidate, actors, surface, reachable), actors);
    if (position) {
      warnings.push(actor.name + ': moved onto a valid walking surface.');
      return position;
    }
  }
  warnings.push(actor.name + ': no supported collision-free position found; review staging.');
  actor.unsupported = true;
  return actor.position;
}

function seatContact(space, actor, warnings) {
  const [x, z] = forward(actor.rotationY);
  const footrest = space.parts.find(part => part.parentId === actor.anchorId && part.usable === 'stand' &&
    (part.position[0] - actor.position[0]) * x + (part.position[2] - actor.position[2]) * z > 0.2);
  const along = footrest ? (footrest.position[0] - actor.position[0]) * x + (footrest.position[2] - actor.position[2]) * z : 0.52;
  const floor = actor.levels?.high;
  const candidates = [along - 0.06, 0.46, 0.58, 0.7, 0.82];
  for (const distance of candidates) {
    if (distance < 0.34 || distance > 0.95) continue;
    const center = [actor.position[0] + x * (distance + 0.06), 0, actor.position[2] + z * (distance + 0.06)];
    const samples = [-0.11, 0.11].flatMap(side => [-0.1, 0.1].map(depth =>
      [center[0] + z * side + x * depth, 0, center[2] - x * side + z * depth]));
    const heights = samples.map(point => supportTop(space, point, ['stand'], floor));
    const top = Math.max(...heights);
    const drop = actor.position[1] - top + 0.01;
    if (heights.every(Number.isFinite) && top - Math.min(...heights) < 0.05 && drop >= 0.05 && drop <= 0.65) {
      actor.feetForward = distance;
      actor.feetDrop = drop;
      if (footrest && samples.every(point => containsXZ(footrest, point))) actor.footrestId = footrest.id;
      return;
    }
  }
  actor.feetForward = 0.46;
  actor.feetDrop = 0.45;
  warnings.push(actor.name + ': seated feet cannot reach a supported surface; review seat and foot placement.');
}

function crossLeggedSeat(space, actor, seat) {
  const base = (seat.frontDeg ?? seat.yawDeg) * Math.PI / 180;
  // Without a recorded front, every side of the slab is an equally valid front.
  const front = Number.isFinite(seat.frontDeg) ? base : base + Math.round((actor.rotationY - base) / (Math.PI / 2)) * Math.PI / 2;
  const turn = Math.atan2(Math.sin(actor.rotationY - front), Math.cos(actor.rotationY - front));
  const top = partTop(seat);
  const solids = space.parts.filter(part => part !== seat && part.usable !== 'passable' &&
    part.position[1] - part.dimensions[1] / 2 < top + 0.9 && partTop(part) > top + 0.02);
  for (const share of [1, 0.75, 0.5, 0.25, 0]) {
    const yaw = front + turn * share;
    const [x, z] = forward(yaw);
    for (const shift of [0, 0.08, -0.08, 0.16, -0.16]) {
      const along = shift - CROSS_LEGGED.centreZ;
      const position = [seat.position[0] + x * along, top, seat.position[2] + z * along];
      if (!supportsCrossLegs(seat, position, yaw)) continue;
      if (solids.some(part => crossLeggedBody(position, yaw).some(point => containsXZ(part, point)))) continue;
      return { position, rotationY: yaw, limited: share < 1 };
    }
  }
  return null;
}

function heldProp(item, pose, claimed, warnings) {
  const held = item.held;
  const handheld = normalizeHandheld(held);
  if (!held?.propId) return null;
  if (!handheld) warnings.push(item.name + (held.label ? ': prop has no handheld description; prop omitted.' : ': the planned prop is not a prop of this project; prop omitted.'));
  else if (pose === 'lie' && held.hold !== 'rest') warnings.push(item.name + ': cannot hold a prop while lying down; prop omitted.');
  else if (claimed.has(held.propId)) warnings.push(item.name + ': prop is already held by another actor; prop omitted.');
  else {
    claimed.add(held.propId);
    return { propId: held.propId, ...handheld, hold: HOLDS.includes(held.hold) ? held.hold : 'carry' };
  }
  return null;
}

const REST_SURFACES = ['ground', 'platform', 'seat'];
// The drawn edges of a surface are worn or rounded, so a prop keeps this far from them.
const REST_MARGIN = 0.08;

/** Points no more than 6 cm apart over the prop's base, so a post or root cannot fall between them. */
function restPoints(held, [x, z, yaw], margin = 0) {
  const [width, , depth] = restSize(held);
  const line = length => { const count = Math.ceil(length / 0.06); return Array.from({ length: count + 1 }, (_, index) => (index / count - 0.5) * length); };
  return line(depth + margin * 2).flatMap(along => line(width + margin * 2).map(across => localPoint([x, 0, z], yaw, across, along)));
}

/** The level surface under a prop at `[x, z, yaw]`, or null when it would tip, float or sit inside something. */
function restSupport(space, held, spot, level) {
  const [x, z] = spot;
  const [, height] = restSize(held);
  const points = restPoints(held, spot, REST_MARGIN);
  const top = supportTop(space, [x, 0, z], undefined, level);
  if (!Number.isFinite(top) || points.some(point => Math.abs(supportTop(space, point, undefined, level) - top) > 0.005)) return null;
  const support = space.parts.find(part => ['stand', 'sit'].includes(part.usable) && Math.abs(partTop(part) - top) < 0.001 && containsXZ(part, [x, 0, z]));
  if (!REST_SURFACES.includes(support.kind)) return null;
  const inside = part => {
    if (part.kind === 'opening' || (part.usable === 'passable' && !['stalk-cluster', 'mass'].includes(part.shape))) return false;
    // containsXZ reads a tilted part, such as a root lying down, as if it stood upright.
    const spans = part.pitchDeg || part.rollDeg ? points.flatMap(([px, , pz]) => { const span = verticalSpan(part, px, pz); return span ? [span] : []; })
      : points.some(point => containsXZ(part, point)) ? [[part.position[1] - part.dimensions[1] / 2, partTop(part)]] : [];
    return spans.some(([low, high]) => low < top + height && high > top + 0.005);
  };
  return space.parts.some(inside) ? null : { position: [x, top + height / 2, z], top, supportId: support.id };
}

function touchesBody(actor, held, spot) {
  const body = footprint(actor.pose, [0, 0, 0], 0);
  const [minX, maxX, minZ, maxZ] = [0, 2].flatMap(axis => [Math.min(...body.map(point => point[axis])), Math.max(...body.map(point => point[axis]))]);
  const reach = actor.pose === 'sit-seat' ? 0.75 : maxZ;
  return restPoints(held, spot).some(point => {
    const dx = point[0] - actor.position[0], dz = point[2] - actor.position[2];
    const localX = dx * Math.cos(actor.rotationY) - dz * Math.sin(actor.rotationY), localZ = dx * Math.sin(actor.rotationY) + dz * Math.cos(actor.rotationY);
    return localX >= minX && localX <= maxX && localZ >= minZ && localZ <= reach;
  });
}

function wallBetween(space, actor, [x, z]) {
  return space.parts.some(part => part.usable === 'blocked' && atBodyHeight(part, actor.position[1]) &&
    [0.2, 0.4, 0.6, 0.8, 1].some(share => containsXZ(part, [actor.position[0] + (x - actor.position[0]) * share, 0, actor.position[2] + (z - actor.position[2]) * share])));
}

const REST_ANGLES = [-90, 90, -65, 65, -135, 135, -40, 40, 0, 180];
const REST_RADII = [0.75, 0.95, 1.2];

/** Lays the prop down within arm's reach of its owner, or keeps the saved spot whatever the owner does. */
function restProp(space, actor, actors, saved, label) {
  const { held } = actor;
  const others = actors.filter(other => other !== actor && other.held?.position);
  const apart = ([x, z]) => others.every(other => Math.hypot(other.held.position[0] - x, other.held.position[2] - z) > (Math.max(...restSize(other.held)) + Math.max(...restSize(held))) / 2);
  // The height is saved only under another storey, where the spot alone does not tell which floor it is on.
  const storeyed = ([x, z, yaw], top) => supportTop(space, [x, 0, z]) - top >= STOREY ? [x, z, yaw, top] : [x, z, yaw];
  const lay = (spot, support) => Object.assign(held, { spot: storeyed(spot, support.top), rotationY: spot[2], position: support.position, supportId: support.supportId });
  if (saved) {
    const support = restSupport(space, held, saved, saved[3] ?? actor.position[1]);
    if (!support) return label + ': no level support is left where it was put down. Change the holding.';
    lay(saved, support);
    const body = actors.find(other => Math.abs(other.position[1] - support.top) < 1 && touchesBody(other, held, saved));
    return body ? label + ': ' + body.name + ' is placed on the spot where it was put down. Move the character or change the holding.' : null;
  }
  for (const radius of REST_RADII) for (const angle of REST_ANGLES) {
    const [x, z] = forward(actor.rotationY + angle * Math.PI / 180);
    const spot = [actor.position[0] + x * radius, actor.position[2] + z * radius, actor.rotationY];
    const support = restSupport(space, held, spot, actor.position[1]);
    if (!support || Math.abs(support.top - actor.position[1]) > 0.65 || !apart(spot) || wallBetween(space, actor, spot) || actors.some(other => touchesBody(other, held, spot))) continue;
    lay(spot, support);
    return null;
  }
  return label + ': no clear level surface near ' + actor.name + ' to put it down. Choose another anchor or placement, or change the holding.';
}

export function resolveStaging(space, staging) {
  const warnings = [];
  const claimed = new Set();
  const actors = staging.map(item => {
    let pose = item.pose;
    if (!POSES.includes(pose)) {
      warnings.push(item.name + ': pose "' + pose + '" not supported yet; using stand.');
      pose = 'stand';
    }
    const anchor = space.parts.find(part => part.id === item.anchor?.partId);
    if (item.anchor && !anchor) warnings.push(item.name + ': missing anchor; searching walking surfaces.');
    if (pose === 'sit-seat' && (!anchor || !isLevelSeat(anchor))) {
      warnings.push(item.name + ': sit-seat without a usable level seat; using sit-floor.');
      pose = 'sit-floor';
    }
    const position = anchor ? [...anchor.position] : [item.position?.[0] ?? 0, 0, item.position?.[1] ?? 0];
    if (pose !== 'sit-seat' && item.anchorOffset && anchor) {
      position[0] += item.anchorOffset[0];
      position[2] += item.anchorOffset[1];
    }
    const seat = seatOf(space, { pose, placement: item.placement, anchorId: anchor?.id });
    const levels = anchor ? plannedLevels(space, anchor, item.placement) : null;
    const top = seat ? partTop(seat) : floorUnder(space, { levels }, position);
    const held = heldProp(item, pose, claimed, warnings);
    position[1] = Number.isFinite(top) ? top : 0;
    return { name: item.name, color: item.color, pose, position, rotationY: 0, facing: item.facing, placement: item.placement, anchorId: anchor?.id ?? null, levels, ...(item.kept ? { kept: true } : {}), ...(item.travel ? { travel: item.travel } : {}), ...(held ? { held } : {}) };
  });
  const grounded = actors.filter(actor => !seatOf(space, actor));
  for (const actor of grounded.filter(item => item.kept)) {
    const position = keepPosition(space, actor, actors, warnings);
    if (position) actor.position = position;
    else delete actor.kept;
  }
  startNearScene(space, actors, staging);
  for (const actor of grounded) {
    if (!actor.kept) actor.position = stageOnGround(space, actor, actors, warnings);
  }
  for (const [index, actor] of actors.entries()) {
    const reached = stepWithinReach(space, actor, actors, warnings);
    const problem = seatOf(space, actor) ? null : reached ? levelProblem(space, actor) : placementProblem(space, actor, staging[index].anchor);
    delete actor.unsupported;
    if (problem) actor.unplaced = problem;
  }
  const shifted = [];
  for (const actor of actors) {
    actor.rotationY = orientation(space, actor, actors);
    if (facesOwnSurface(space, actor) && !actor.travel?.from) warnings.push(actor.name + ': faces the surface underfoot; using the anchor direction.');
    const seat = seatOf(space, actor);
    if (seat) {
      if (Number.isFinite(seat.frontDeg)) {
        const yaw = seat.frontDeg * Math.PI / 180;
        if (Math.cos(actor.rotationY - yaw) < 0.7) {
          actor.rotationY = yaw;
          warnings.push(actor.name + ': seat orientation limits the intended facing direction.');
        }
      }
      const crossed = actor.pose === 'sit-cross-legged' && crossLeggedSeat(space, actor, seat);
      const taken = position => blocker(space, actor, position) || actors.some(other => other !== actor && sameStorey(other.position, position) && separation(other.position, position) < 0.6);
      const spot = (actor.pose === 'sit-cross-legged' && !crossed) || taken(crossed ? crossed.position : actor.position) ? spotOnSurface(space, actor, actors, seat) : null;
      if (spot) {
        actor.position = spot;
        actor.rotationY = facingOnSeat(space, actor, actors, seat);
        shifted.push(actor);
        warnings.push(actor.name + ': moved to the nearest clear spot on ' + seat.name + '.');
        if (actor.pose === 'sit-seat') seatContact(space, actor, warnings);
      } else if (crossed) {
        actor.position = crossed.position;
        actor.rotationY = crossed.rotationY;
        if (crossed.limited) warnings.push(actor.name + ': turned to keep the folded legs on the seat.');
      } else {
        if (actor.pose === 'sit-cross-legged') {
          actor.pose = 'sit-seat';
          warnings.push(actor.name + ': seat cannot support folded legs; using sit-seat.');
        }
        if (seat.dimensions[0] < 0.34 || seat.dimensions[2] < 0.27) warnings.push(actor.name + ': seat is too small for full hip contact.');
        seatContact(space, actor, warnings);
      }
    } else {
      const top = groundContact(space, actor, actor.position, actor.rotationY);
      if (actor.pose === 'sit-cross-legged') {
        const heights = crossLeggedContacts(actor.position, actor.rotationY).map(point => floorUnder(space, actor, point));
        if (heights.some(height => Math.abs(height - actor.position[1]) > 0.02)) warnings.push(actor.name + ': folded legs are not fully supported by a level surface.');
      }
      if (top === null || Math.abs(actor.position[1] - top) > 0.05) warnings.push(actor.name + ': ground contact unresolved.');
    }
    const obstacle = blocker(space, actor, actor.position);
    if (obstacle) warnings.push(actor.name + ': intersects ' + obstacle.name + '.');
    const partner = actors.find(other => other.name === actor.facing?.name);
    if (partner && !actor.travel && !partner.travel && separation(actor.position, partner.position) > 6) warnings.push(actor.name + ': interaction distance exceeds 6 m.');
  }
  for (const actor of actors) {
    if (!seatOf(space, actor) && shifted.some(other => other.name === actor.facing?.name)) actor.rotationY = orientation(space, actor, actors);
  }
  for (const actor of actors) {
    for (const part of lyingInto(space, actor)) {
      const text = actor.name + ': intersects ' + part.name + '.';
      if (!warnings.includes(text)) warnings.push(text);
    }
  }
  for (const [index, actor] of actors.entries()) {
    for (const other of actors.slice(index + 1)) {
      if (sameStorey(actor.position, other.position) && separation(actor.position, other.position) < 0.6 || liesAcross(actor, other)) warnings.push(actor.name + ' and ' + other.name + ' overlap.');
    }
  }
  for (const saved of [true, false]) for (const [index, actor] of actors.entries()) {
    const { spot, label } = staging[index].held ?? {};
    if (actor.held?.hold !== 'rest' || Boolean(spot) !== saved) continue;
    const problem = restProp(space, actor, actors, spot, label ?? 'Resting prop');
    if (problem) actor.unplaced = [actor.unplaced, problem].filter(Boolean).join(' ');
  }
  for (const actor of actors) {
    delete actor.plannedAt;
    delete actor.levels;
    if (actor.held?.hold === 'rest' && !actor.held.position) delete actor.held;
  }
  return { actors, warnings };
}

const COLORS = [0xa63440, 0x3d6a9c, 0x867b36, 0x60826b, 0x845b92, 0xcb8a45];

const frontOf = part => (part?.frontDeg ?? part?.yawDeg ?? 0) * Math.PI / 180;

/**
 * Metres from the middle of a part, in one direction, to the point that is `gap` from its outline. The front may
 * face any way across the part, so its width and depth say nothing by themselves about the edge on that side.
 */
function edgeDistance(part, angle, gap) {
  if (!part) return gap;
  const turn = angle - part.yawDeg * Math.PI / 180, [width, , depth] = part.dimensions;
  const [x, z] = [Math.sin(turn), Math.cos(turn)].map(value => Math.abs(value) < 1e-9 ? 0 : Math.abs(value));
  const round = part.shape === 'cylinder' ? Math.min(width, depth) / 2 : 0;
  const halfX = width / 2 - round, halfZ = depth / 2 - round, reach = gap + round;
  const acrossX = x ? (halfX + reach) / x : Infinity, acrossZ = z ? (halfZ + reach) / z : Infinity;
  if (acrossX * z <= halfZ) return acrossX;
  if (acrossZ * x <= halfX) return acrossZ;
  const along = halfX * x + halfZ * z;
  return along + Math.sqrt(Math.max(0, along ** 2 - halfX ** 2 - halfZ ** 2 + reach ** 2));
}

/** The placement that describes a position: `on` the part, or the side of it where the position lies. */
export function placementAt(part, position) {
  if (containsXZ(part, position)) return 'on';
  const angle = frontOf(part);
  const dx = position[0] - part.position[0], dz = position[2] - part.position[2];
  const x = dx * Math.cos(angle) - dz * Math.sin(angle), z = dx * Math.sin(angle) + dz * Math.cos(angle);
  if (Math.abs(x) - edgeDistance(part, angle + Math.PI / 2, 0) > Math.abs(z) - edgeDistance(part, angle, 0)) return x < 0 ? 'left' : 'right';
  return z < 0 ? 'behind' : 'in-front';
}

/** Whether someone standing here is where the plan puts them, near enough to be the same place. */
export function fitsPlacement(space, { partId, placement: planned, pose }, position) {
  const part = space.parts.find(item => item.id === partId);
  const placement = seatOf(space, { pose, placement: planned, anchorId: partId }) ? 'on' : planned;
  if (!part || !containsXZ(part, position, -landmarkReach({})) || !onPlannedLevel(plannedLevels(space, part, placement), position[1])) return false;
  if (placement === 'on') return containsXZ(part, position) && (isBroad(part) || Math.abs(position[1] - partTop(part)) <= 0.12);
  const front = frontOf(part), side = { left: -Math.PI / 2, right: Math.PI / 2, behind: Math.PI }[placement] ?? 0;
  const [x, z] = forward(front + side);
  return (position[0] - part.position[0]) * x + (position[2] - part.position[2]) * z >= edgeDistance(part, front + side, 0) - 0.05;
}

/** @param {import('./model').PropAsset[]} props */
export function stageScene(space, scene, characters, props = []) {
  const assigned = scene.actors.map((actor, index) => {
    const character = characters.find((item) => item.id === actor.characterId);
    const part = space.parts.find((item) => item.id === actor.partId);
    const facingName = characters.find((item) => item.id === actor.facingId)?.name;
    const angle = frontOf(part);
    const offset = actor.placement === "on" ? [0, 0] :
      actor.placement === "left" ? [-edgeDistance(part, angle + Math.PI / 2, LANDMARK_GAP), 0] :
      actor.placement === "right" ? [edgeDistance(part, angle + Math.PI / 2, LANDMARK_GAP), 0] :
      [0, edgeDistance(part, angle, LANDMARK_GAP) * (actor.placement === "behind" ? -1 : 1)];
    if (part?.usable === "stand" && actor.placement === "on") {
      const sameAnchor = scene.actors.filter(other => other.partId === actor.partId && other.placement === "on");
      offset[0] += (sameAnchor.indexOf(actor) - (sameAnchor.length - 1) / 2) * 0.8;
    }
    const anchorOffset = actor.mark && part ? [actor.mark[0] - part.position[0], actor.mark[1] - part.position[2]] : [offset[0] * Math.cos(angle) + offset[1] * Math.sin(angle), -offset[0] * Math.sin(angle) + offset[1] * Math.cos(angle)];
    return { name: character?.name ?? actor.characterId, color: COLORS[index % COLORS.length], pose: actor.pose, placement: actor.placement, kept: Boolean(actor.mark && part), travel: actor.travel,
      anchor: { partId: actor.partId }, anchorOffset, position: [index * 0.8, 0], facing: facingName ? { name: facingName } : { partId: actor.facingId }, ...(actor.held ? { held: { ...props.find(prop => prop.id === actor.held.propId)?.handheld, ...actor.held, label: props.find(prop => prop.id === actor.held.propId)?.name } } : {}) };
  });
  const staging = resolveStaging(space, assigned);
  for (const [index, { facingId }] of scene.actors.entries()) {
    if (facingId && !space.parts.some(part => part.id === facingId) && !scene.actors.some(actor => actor.characterId === facingId)) staging.warnings.push(assigned[index].name + ': the planned facing target is not in this scene, so another direction is used.');
  }
  return staging;
}
