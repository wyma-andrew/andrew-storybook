import { containsXZ, isLevelSeat, partTop } from './space.js';
import { crossLeggedContacts, localPoint, supportsCrossLegs } from './pose-contacts.js';
import { Vector3 } from 'three';
import { cameraLabel, visibleObject } from './visibility.js';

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
    if (observation.actors[index]) instructions.push(...actorContact(actor, supports, space.parts, visible, observation.actors[index], label));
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
