import { containsXZ, isLevelSeat, partTop } from './space.js';
import { crossLeggedContacts, localPoint, supportsCrossLegs } from './pose-contacts.js';
import { Vector3 } from 'three';
import { cameraLabel, visibleObject } from './visibility.js';
import { nounPhrase } from './part-names.js';

const CONTACT = 0.035;
const isLevelBox = part => part.shape === 'box' && !part.guessed && !part.pitchDeg && !part.rollDeg;
const isFloor = part => isLevelBox(part) && part.usable === 'stand' && ['ground', 'platform'].includes(part.kind);
const isStair = part => /\b(stairs?|stairways?|staircases?|steps?)\b/i.test(`${part.id} ${part.name}`);
const base = part => part.position[1] - part.dimensions[1] / 2;
const near = (a, b) => Math.abs(a - b) <= CONTACT;

function footprint(part) {
  const [w, , d] = part.dimensions;
  const yaw = part.yawDeg * Math.PI / 180;
  return [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]]
    .map(([x, z]) => localPoint(part.position, yaw, x, z));
}

function atContact(surfaces, points, y, exclude, exposed = false) {
  const candidates = surfaces.filter(part => part !== exclude && near(partTop(part), y) &&
    points.every(point => containsXZ(part, point)));
  if (candidates.length !== 1) return null;
  if (exposed && surfaces.some(part => part !== exclude && base(part) <= y + CONTACT && partTop(part) > y + CONTACT &&
    points.some(point => containsXZ(part, point)))) return null;
  return candidates[0];
}

function edgeContact(a, b) {
  const first = footprint(a);
  const second = footprint(b);
  for (const [index, start] of first.entries()) {
    const end = first[(index + 1) % 4];
    const dx = end[0] - start[0], dz = end[2] - start[2];
    const length = Math.hypot(dx, dz);
    const along = point => ((point[0] - start[0]) * dx + (point[2] - start[2]) * dz) / length;
    const signedDistance = point => ((point[0] - start[0]) * dz - (point[2] - start[2]) * dx) / length;
    if (signedDistance(a.position) * signedDistance(b.position) >= 0) continue;
    for (const [i, other] of second.entries()) {
      const next = second[(i + 1) % 4];
      if (Math.abs(signedDistance(other)) > CONTACT || Math.abs(signedDistance(next)) > CONTACT) continue;
      const [lo, hi] = [along(other), along(next)].sort((x, y) => x - y);
      if (Math.min(length, hi) - Math.max(0, lo) >= 0.15) {
        return new Vector3((start[0] + end[0]) / 2 - a.position[0], 0, (start[2] + end[2]) / 2 - a.position[2]);
      }
    }
  }
  return null;
}

function ascentDirection(stair, edge, camera) {
  if (!camera) return '';
  const centre = new Vector3(...stair.position);
  centre.y = partTop(stair);
  const start = centre.clone().sub(edge).applyMatrix4(camera.matrixWorldInverse);
  const end = centre.add(edge).applyMatrix4(camera.matrixWorldInverse);
  if (start.z >= -camera.near || end.z >= -camera.near) return '';
  const forward = end.z - start.z;
  const horizontal = end.applyMatrix4(camera.projectionMatrix).x - start.applyMatrix4(camera.projectionMatrix).x;
  const side = Math.abs(horizontal) > 0.04 ? (horizontal > 0 ? 'screen-right' : 'screen-left') : '';
  const depth = Math.abs(forward) > edge.length() * 0.7 ? (forward > 0 ? 'the foreground' : 'the background') : '';
  const words = [side, depth].filter(Boolean).join(' and ');
  return words ? ` toward ${words}` : '';
}

function alongBoundary(part, surface) {
  const [w, , d] = surface.dimensions;
  const yaw = surface.yawDeg * Math.PI / 180;
  const corners = footprint(part).map(point => {
    const dx = point[0] - surface.position[0], dz = point[2] - surface.position[2];
    return [dx * Math.cos(yaw) - dz * Math.sin(yaw), dx * Math.sin(yaw) + dz * Math.cos(yaw)];
  });
  return [w, d].some((width, axis) => {
    const values = corners.map(point => point[axis]);
    const otherAxis = corners.map(point => point[1 - axis]);
    return Math.min(...values) >= -width / 2 - CONTACT && Math.max(...values) <= width / 2 + CONTACT &&
      Math.min(width / 2 - Math.max(...values), Math.min(...values) + width / 2) <= 0.12 &&
      Math.max(...otherAxis) - Math.min(...otherAxis) >= 2 * (Math.max(...values) - Math.min(...values));
  });
}

function visibleBody(actor, names) {
  return actor.inFrame && actor.bodyParts.some(part => names.includes(part.name) && part.pixels >= 3);
}

function actorContact(actor, surfaces, parts, visible, observation, label) {
  if (!visibleBody(observation, ['legs', 'hips', 'feet'])) return [];
  const { position, rotationY, pose, name } = actor;
  if (pose === 'sit-seat') {
    const seat = parts.find(part => part.id === actor.anchorId && isLevelSeat(part) && isLevelBox(part));
    const relationships = [];
    const hipPoints = [-0.17, 0.17].flatMap(x => [-0.135, 0.135].map(z => localPoint(position, rotationY, x, z)));
    if (seat && visible.has(seat.id) && near(partTop(seat), position[1]) && hipPoints.every(point => containsXZ(seat, point))) {
      relationships.push(`${name} sits on ${label(seat)}.`);
    }
    if (visibleBody(observation, ['feet']) && Number.isFinite(actor.feetForward) && Number.isFinite(actor.feetDrop)) {
      const points = [-0.185, 0.185].flatMap(x => [actor.feetForward - 0.06, actor.feetForward + 0.18].map(z => localPoint(position, rotationY, x, z)));
      const support = atContact(surfaces, points, position[1] + 0.01 - actor.feetDrop, undefined, true);
      if (support && visible.has(support.id)) relationships.push(`${name}'s feet rest on ${label(support)}.`);
    }
    return relationships;
  }
  if (pose === 'sit-cross-legged') {
    const seat = parts.find(part => part.id === actor.anchorId && isLevelSeat(part) && near(partTop(part), position[1]) && supportsCrossLegs(part, position, rotationY));
    const support = seat ?? atContact(surfaces, crossLeggedContacts(position, rotationY), position[1], undefined, true);
    return support && !support.guessed && visible.has(support.id) ? [`${name} sits cross-legged on ${label(support)}. The pelvis and both folded legs rest on its top surface; no leg hangs over an edge.`] : [];
  }
  if (!['stand', 'walk', 'kneel', 'sit-floor'].includes(pose)) return [];
  const [w, d] = ['walk', 'kneel', 'sit-floor'].includes(pose) ? [0.35, 0.55] : [0.25, 0.2];
  const points = [-w, w].flatMap(x => [-d, d].map(z => localPoint(position, rotationY, x, z)));
  const support = atContact(surfaces, points, position[1], undefined, true);
  const verb = { stand: 'stands', walk: 'walks', kneel: 'kneels', 'sit-floor': 'sits' }[pose];
  return support && visible.has(support.id) ? [`${name} ${verb} on ${label(support)}.`] : [];
}

const LANDMARK_KINDS = ['tree', 'pillar', 'wall', 'prop', 'seat', 'door', 'railing'];
const SOFT_SHAPES = ['mass', 'stalk-cluster', 'canopy-tree'];
// Metres from the body's centre to a surface. The planned landmark may be a step away; anything else, its own connected parts included, must be close enough to touch.
const NEAR_PLANNED = 1.5;
const NEAR_OTHER = 0.6;
const POSTURE = { stand: 'stands', walk: 'walks', kneel: 'kneels', lie: 'lies', 'sit-seat': 'sits', 'sit-floor': 'sits', 'sit-cross-legged': 'sits' };

function nearestPoint(part, [x, y, z]) {
  const [w, , d] = part.dimensions;
  const yaw = part.yawDeg * Math.PI / 180;
  const dx = x - part.position[0], dz = z - part.position[2];
  let lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  if (part.shape === 'cylinder' && Math.max(w, d) <= Math.min(w, d) * 3) {
    const scale = Math.max(1, Math.hypot(lx / (w / 2), lz / (d / 2)));
    [lx, lz] = [lx / scale, lz / scale];
  } else {
    lx = Math.max(-w / 2, Math.min(w / 2, lx));
    lz = Math.max(-d / 2, Math.min(d / 2, lz));
  }
  return localPoint([part.position[0], y, part.position[2]], yaw, lx, lz);
}

/** Where the actor is around a landmark, as the shot camera sees it. */
function cameraSide(from, to, camera) {
  if (!camera) return '';
  const offset = new Vector3(to[0] - from[0], 0, to[2] - from[2]);
  if (offset.length() < 0.05) return '';
  offset.normalize();
  const right = offset.dot(new Vector3().setFromMatrixColumn(camera.matrixWorld, 0));
  const back = new Vector3().setFromMatrixColumn(camera.matrixWorld, 2).setY(0);
  const toward = back.length() > 0.05 ? offset.dot(back.normalize()) : 0;
  const words = [Math.abs(right) > 0.4 && `to its ${right > 0 ? 'screen-right' : 'screen-left'}`,
    Math.abs(toward) > 0.4 && (toward > 0 ? 'on the side nearer the camera' : 'on the side away from the camera')].filter(Boolean);
  return words.length ? `, ${words.join(' and ')}` : '';
}

/** The one landmark beside an actor, with the visible parts of the same object next to them. */
function actorSurroundings(actor, parts, visible, observation, camera, label) {
  if (!visibleBody(observation, ['torso', 'hips', 'legs', 'feet'])) return [];
  const [, y] = actor.position;
  const rootOf = part => {
    const seen = new Set();
    for (let parent = part; parent && !seen.has(parent.id); parent = parts.find(item => item.id === parent.parentId && LANDMARK_KINDS.includes(item.kind))) {
      seen.add(parent.id);
      part = parent;
    }
    return part;
  };
  const close = parts.flatMap(part => {
    if (!visible.has(part.id) || !LANDMARK_KINDS.includes(part.kind) || SOFT_SHAPES.includes(part.shape) || part.guessed || part.pitchDeg || part.rollDeg) return [];
    if (base(part) > y + 0.9 || partTop(part) < y + 0.05) return [];
    const point = nearestPoint(part, actor.position);
    const distance = Math.hypot(point[0] - actor.position[0], point[2] - actor.position[2]);
    return distance <= (part.id === actor.anchorId ? NEAR_PLANNED : NEAR_OTHER) ? [{ part, point, distance, root: rootOf(part) }] : [];
  }).sort((a, b) => a.distance - b.distance);
  const anchor = parts.find(part => part.id === actor.anchorId);
  const planned = anchor && LANDMARK_KINDS.includes(anchor.kind) ? rootOf(anchor) : null;
  // Someone on a seat already has a support relationship with it.
  if (planned && containsXZ(anchor, actor.position) && near(partTop(anchor), y)) return [];
  const root = close.find(item => item.root === planned)?.root ?? (actor.pose === 'walk' ? undefined : close[0]?.root);
  if (!root) return [];
  const group = close.filter(item => item.root === root);
  const main = group.find(item => item.part === root) ?? group[0];
  const from = main.distance < 0.05 ? main.part.position : main.point;
  const facing = Number.isFinite(main.part.frontDeg) && ['seat', 'door'].includes(main.part.kind) ? main.part.frontDeg * Math.PI / 180 : null;
  const [dx, dz] = [actor.position[0] - main.part.position[0], actor.position[2] - main.part.position[2]];
  const ahead = facing === null ? 0 : (dx * Math.sin(facing) + dz * Math.cos(facing)) / (Math.hypot(dx, dz) || 1);
  const relation = ahead > 0.7 ? 'in front of' : ahead < -0.7 ? 'behind' : 'beside';
  const short = part => cameraLabel(nounPhrase(part.name));
  const regionOf = part => visible.get(part.id).region ?? visible.get(part.id).screen;
  const connected = new Map();
  for (const { part } of group) {
    if (part === main.part) continue;
    const name = short(part);
    connected.set(name, new Set([...(connected.get(name) ?? []), regionOf(part)]));
  }
  const names = [...connected].slice(0, 2).map(([name, regions]) => `${name} (${[...regions].join('; ')})`);
  return [`${actor.name} ${POSTURE[actor.pose] ?? 'is'} ${relation} ${main.part === root ? label(root) : `${short(main.part)} (${regionOf(main.part)})`}${cameraSide(from, actor.position, camera)}.${names.length
    ? ` Visible ${names.join(' and ')} ${names.length > 1 ? 'are' : 'is'} next to ${actor.name} and part of the same object. Keep the object in one connected piece.` : ''}`];
}

export function spatialRelationships(space, actors, observation, camera) {
  const visible = new Map(observation.objects.filter(visibleObject).map(object => [object.id, object]));
  const label = part => {
    const object = visible.get(part.id);
    return `${cameraLabel(part.name)} (${object.region ?? object.screen})`;
  };
  const visibleParts = space.parts.filter(part => visible.has(part.id));
  const floors = space.parts.filter(isFloor);
  const supports = space.parts.filter(part => isLevelBox(part) && part.usable === 'stand');
  const instructions = [];

  for (const upper of visibleParts.filter(part => isFloor(part) && !isStair(part))) {
    const lower = atContact(floors, footprint(upper), base(upper), upper);
    if (lower && visible.has(lower.id) && !isStair(lower) && partTop(upper) - partTop(lower) > CONTACT) {
      const rise = (partTop(upper) - partTop(lower)).toFixed(2);
      instructions.push(`${label(upper)} is ${rise} m above ${label(lower)}.`);
    }
  }
  for (const stair of visibleParts.filter(part => isFloor(part) && isStair(part))) {
    const lower = atContact(floors, footprint(stair), base(stair), stair);
    if (!lower || !visible.has(lower.id)) continue;
    const candidates = floors.filter(part => part !== stair && part !== lower && !isStair(part) &&
      partTop(part) > partTop(stair) + CONTACT && base(part) <= partTop(stair) + CONTACT &&
      partTop(part) - partTop(stair) <= stair.dimensions[1] + CONTACT);
    const connections = candidates.map(part => ({ part, edge: edgeContact(stair, part) })).filter(item => item.edge);
    if (connections.length === 1 && visible.has(connections[0].part.id)) {
      const { part, edge } = connections[0];
      const direction = ascentDirection(stair, edge, camera);
      const rise = (partTop(stair) - partTop(lower)).toFixed(2);
      instructions.push(`Ascend${direction} from ${label(lower)} via ${label(stair)} at ${rise} m above that floor to ${label(part)}.`);
    }
  }

  actors.forEach((actor, index) => {
    if (!observation.actors[index]) return;
    instructions.push(...actorContact(actor, supports, space.parts, visible, observation.actors[index], label),
      ...actorSurroundings(actor, space.parts, visible, observation.actors[index], camera, label));
  });

  const supportedObjects = new Map();
  for (const part of visibleParts) {
    if (part.guessed || part.pitchDeg || part.rollDeg || !['box', 'cylinder', 'balustrade'].includes(part.shape)) continue;
    const boundary = part.kind === 'railing' || part.kind === 'wall';
    const object = ['seat', 'prop', 'pillar'].includes(part.kind);
    if (!boundary && !object) continue;
    const surface = atContact(floors, [...footprint(part), part.position], base(part), part, true);
    if (!surface || !visible.has(surface.id)) continue;
    if (boundary && alongBoundary(part, surface)) {
      instructions.push(`${label(part)} follows the edge of ${label(surface)}.`);
    } else if (object) {
      const names = supportedObjects.get(surface) ?? [];
      names.push(label(part));
      supportedObjects.set(surface, names);
    }
  }
  for (const [surface, names] of supportedObjects) {
    instructions.push(`${names.join(', ')} ${names.length === 1 ? 'rests' : 'rest'} on ${label(surface)}.`);
  }
  return instructions;
}

export function visibleSurfaces(space, observation) {
  const descriptions = [];
  for (const object of observation.objects.filter(visibleObject)) {
    const part = space.parts.find(item => item.id === object.id);
    if (!part || !isFloor(part) || !object.faces) continue;
    const { top, side, bottom } = object.faces;
    const faces = [top && 'top', side && 'vertical face', bottom && 'underside'].filter(Boolean);
    if (faces.length) descriptions.push(`${cameraLabel(part.name)} (${object.region ?? object.screen}): ${faces.join(' and ')}${faces.length === 1 ? ' only' : ''}.`);
  }
  return descriptions;
}
