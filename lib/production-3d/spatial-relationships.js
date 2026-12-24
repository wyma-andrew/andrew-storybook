import { containsXZ, partTop } from './space.js';

const CONTACT = 0.035;
const isLevelBox = part => part.shape === 'box' && !part.pitchDeg && !part.rollDeg;
const isFloor = part => isLevelBox(part) && part.usable === 'stand' && ['ground', 'platform'].includes(part.kind);
const isStair = part => /\b(stairs?|stairways?|staircases?|steps?)\b/i.test(`${part.id} ${part.name}`);
const base = part => part.position[1] - part.dimensions[1] / 2;
const near = (a, b) => Math.abs(a - b) <= CONTACT;

function localPoint(position, yaw, x, z) {
  return [position[0] + x * Math.cos(yaw) + z * Math.sin(yaw), position[1],
    position[2] - x * Math.sin(yaw) + z * Math.cos(yaw)];
}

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
  return first.some((start, index) => {
    const end = first[(index + 1) % 4];
    const dx = end[0] - start[0], dz = end[2] - start[2];
    const length = Math.hypot(dx, dz);
    const along = point => ((point[0] - start[0]) * dx + (point[2] - start[2]) * dz) / length;
    const signedDistance = point => ((point[0] - start[0]) * dz - (point[2] - start[2]) * dx) / length;
    if (signedDistance(a.position) * signedDistance(b.position) >= 0) return false;
    return second.some((other, i) => {
      const next = second[(i + 1) % 4];
      if (Math.abs(signedDistance(other)) > CONTACT || Math.abs(signedDistance(next)) > CONTACT) return false;
      const [lo, hi] = [along(other), along(next)].sort((x, y) => x - y);
      return Math.min(length, hi) - Math.max(0, lo) >= 0.15;
    });
  });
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

function actorContact(actor, surfaces, parts, visible, observation) {
  if (!visibleBody(observation, ['legs', 'hips', 'feet'])) return [];
  const { position, rotationY, pose, name } = actor;
  if (pose === 'sit-seat') {
    const seat = parts.find(part => part.id === actor.anchorId && part.kind === 'seat' && part.usable === 'sit' && isLevelBox(part));
    const relationships = [];
    const hipPoints = [-0.17, 0.17].flatMap(x => [-0.135, 0.135].map(z => localPoint(position, rotationY, x, z)));
    if (seat && visible.has(seat.id) && near(partTop(seat), position[1]) && hipPoints.every(point => containsXZ(seat, point))) {
      relationships.push(`${name} sits on ${seat.name}.`);
    }
    if (visibleBody(observation, ['feet']) && Number.isFinite(actor.feetForward) && Number.isFinite(actor.feetDrop)) {
      const points = [-0.185, 0.185].flatMap(x => [actor.feetForward - 0.06, actor.feetForward + 0.18].map(z => localPoint(position, rotationY, x, z)));
      const support = atContact(surfaces, points, position[1] + 0.01 - actor.feetDrop, undefined, true);
      if (support && visible.has(support.id)) relationships.push(`${name}'s feet rest on ${support.name}.`);
    }
    return relationships;
  }
  if (!['stand', 'walk', 'kneel', 'sit-floor'].includes(pose)) return [];
  const [w, d] = ['walk', 'kneel', 'sit-floor'].includes(pose) ? [0.35, 0.55] : [0.25, 0.2];
  const points = [-w, w].flatMap(x => [-d, d].map(z => localPoint(position, rotationY, x, z)));
  const support = atContact(surfaces, points, position[1], undefined, true);
  const verb = { stand: 'stands', walk: 'walks', kneel: 'kneels', 'sit-floor': 'sits' }[pose];
  return support && visible.has(support.id) ? [`${name} ${verb} on ${support.name}.`] : [];
}

export function spatialRelationships(space, actors, observation) {
  const visible = new Set(observation.objects.filter(object => object.pixels >= 3).map(object => object.id));
  const visibleParts = space.parts.filter(part => visible.has(part.id));
  const floors = space.parts.filter(isFloor);
  const supports = space.parts.filter(part => isLevelBox(part) && part.usable === 'stand');
  const instructions = [];

  for (const upper of visibleParts.filter(part => isFloor(part) && !isStair(part))) {
    const lower = atContact(floors, footprint(upper), base(upper), upper);
    if (lower && visible.has(lower.id) && !isStair(lower) && partTop(upper) - partTop(lower) > CONTACT) {
      instructions.push(`${upper.name} is raised above ${lower.name}; preserve the distinct levels.`);
    }
  }
  for (const stair of visibleParts.filter(part => isFloor(part) && isStair(part))) {
    const lower = atContact(floors, footprint(stair), base(stair), stair);
    if (!lower || !visible.has(lower.id)) continue;
    const upper = floors.filter(part => part !== stair && part !== lower && !isStair(part) &&
      partTop(part) > partTop(stair) + CONTACT && base(part) <= partTop(stair) + CONTACT &&
      partTop(part) - partTop(stair) <= stair.dimensions[1] + CONTACT && edgeContact(stair, part));
    if (upper.length === 1 && visible.has(upper[0].id)) {
      instructions.push(`${stair.name} provide the connection from ${lower.name} to ${upper[0].name}, keeping the intervening step level.`);
    }
  }

  actors.forEach((actor, index) => {
    if (observation.actors[index]) instructions.push(...actorContact(actor, supports, space.parts, visible, observation.actors[index]));
  });

  const supportedObjects = new Map();
  for (const part of visibleParts) {
    if (part.pitchDeg || part.rollDeg || !['box', 'cylinder', 'balustrade'].includes(part.shape)) continue;
    const boundary = part.kind === 'railing' || part.kind === 'wall';
    const object = ['seat', 'prop', 'pillar'].includes(part.kind) && !part.parentId;
    if (!boundary && !object) continue;
    const surface = atContact(floors, [...footprint(part), part.position], base(part), part, true);
    if (!surface || !visible.has(surface.id)) continue;
    if (boundary && alongBoundary(part, surface)) {
      instructions.push(`${part.name} follows the edge of ${surface.name}.`);
    } else if (object) {
      const names = supportedObjects.get(surface) ?? [];
      names.push(part.name);
      supportedObjects.set(surface, names);
    }
  }
  for (const [surface, names] of supportedObjects) {
    instructions.push(`${names.join(', ')} ${names.length === 1 ? 'rests' : 'rest'} on ${surface.name}.`);
  }
  return instructions;
}
