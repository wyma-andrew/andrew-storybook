import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';

const ROCK = /\b(?:rocks?|boulders?|crags?|outcrops?|cobbles?|pebbles?)\b|\bstones?$/i;
const WORKED_STONE = /\b(?:seat|bench|slab|steps?|stairs?|block|brick|base|plinth|pedestal|pillar|column|wall|table|altar|lamp|lantern|statue|stele|pot|jar|bowl|basin|cut|carved|hewn|dressed|paving|grinding|mill|foundation|boundary|grave|tomb)\b/i;
const ROOT = /\broots?\b/i;
const NOT_GROUND_ROOT = /\b(?:aerial|hanging|logs?|fallen|felled)\b/i;
const FURNISHED = ['seat', 'platform', 'door', 'wall', 'pillar'];

function seeded(text) {
  let state = [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

const smooth = t => t * t * (3 - 2 * t);

function interpolate(stops, t) {
  const next = Math.max(1, stops.findIndex(([at]) => at >= t));
  const [fromAt, from] = stops[next - 1], [toAt, to] = stops[next];
  return from + (to - from) * smooth(Math.min(1, Math.max(0, (t - fromAt) / (toAt - fromAt))));
}

function placed(part) {
  const radians = Math.PI / 180;
  const rotation = new THREE.Euler((part.pitchDeg ?? 0) * radians, part.yawDeg * radians, (part.rollDeg ?? 0) * radians, 'YXZ');
  const center = new THREE.Vector3(...part.position);
  const axis = new THREE.Vector3(0, 1, 0).applyEuler(rotation);
  const [width, height, depth] = part.dimensions;
  const half = axis.clone().multiplyScalar(height / 2);
  return { part, axis, radius: Math.min(width, depth) / 2, length: height, ends: [center.clone().sub(half), center.clone().add(half)] };
}

const isTreeStem = part => part?.kind === 'tree' && part.shape === 'cylinder' &&
  Math.max(part.dimensions[0], part.dimensions[2]) <= Math.min(part.dimensions[0], part.dimensions[2]) * 3;

/** Classifies by the recorded kind, shape, parent and orientation; names only separate cases those cannot. */
export function naturalRole(part, parts) {
  const parent = parts.find(item => item.id === part.parentId);
  if (part.shape === 'canopy-tree') return 'canopy-tree';
  if (part.kind === 'prop' && part.shape === 'box') {
    return ROCK.test(part.name) && !WORKED_STONE.test(part.name) && !FURNISHED.includes(parent?.kind) ? 'rock' : null;
  }
  if (part.shape !== 'cylinder') return null;
  const { axis, length, radius } = placed(part);
  const lying = Math.abs(axis.y) < 0.5 && length > radius * 4;
  if (lying && !NOT_GROUND_ROOT.test(part.name)) {
    if (['tree', 'prop'].includes(part.kind) && ROOT.test(part.name)) return 'root';
    if (isTreeStem(part) && isTreeStem(parent) && part.position[1] < parent.position[1] - parent.dimensions[1] * 0.3) return 'root';
  }
  if (!isTreeStem(part)) return null;
  if (!isTreeStem(parent)) return Math.abs(axis.y) > 0.85 ? 'trunk' : null;
  const bottom = part.position[1] - part.dimensions[1] / 2, parentBottom = parent.position[1] - parent.dimensions[1] / 2;
  if (Math.abs(axis.y) > 0.95 && part.dimensions[0] > parent.dimensions[0] && part.dimensions[1] < parent.dimensions[1] * 0.6 &&
    Math.abs(bottom - parentBottom) < 0.3) return 'flare';
  return 'limb';
}

const TRUNK = [[0, 1], [0.25, 0.94], [0.85, 0.82], [1, 0.4]];

function trunkGeometry([width, height, depth], random, radiusAt, fluting) {
  const phase = random() * Math.PI * 2, second = random() * Math.PI * 2;
  const geometry = new THREE.CylinderGeometry(1, 1, height, 18, 12);
  const vertices = geometry.attributes.position;
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index);
    if (Math.hypot(x, z) < 1e-6) continue;
    const t = Math.min(1, Math.max(0, y / height + 0.5)), angle = Math.atan2(z, x);
    const ridges = (Math.sin(angle * 3 + phase) * 0.6 + Math.sin(angle * 5 + second) * 0.4 - 1) / 2;
    const scale = radiusAt(t) * (1 + fluting * (1 - t * 0.6) * ridges);
    vertices.setXYZ(index, x * scale * width / 2, y, z * scale * depth / 2);
  }
  return geometry;
}

function sweep(points, radiusAt, segments = 18, sides = 9) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const { normals, binormals } = curve.computeFrenetFrames(segments);
  const positions = [], index = [];
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments, center = curve.getPointAt(t);
    const radius = ring === 0 || ring === segments ? 0 : radiusAt(t);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      const point = center.clone().addScaledVector(normals[ring], Math.cos(angle) * radius).addScaledVector(binormals[ring], Math.sin(angle) * radius);
      positions.push(point.x, point.y, point.z);
      if (ring === segments) continue;
      const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, curve };
}

function closestOnAxis({ ends: [from, to] }, point, limit = 1) {
  const line = to.clone().sub(from);
  const t = Math.min(limit, Math.max(0, point.clone().sub(from).dot(line) / line.lengthSq()));
  return from.clone().addScaledVector(line, t);
}

function limbGeometry(part, parts, random) {
  const limb = placed(part);
  const family = parts.filter(item => item !== part && ['trunk', 'limb'].includes(naturalRole(item, parts)) &&
    (item.id === part.parentId || item.parentId === part.parentId)).map(placed)
    .filter(item => item.radius > limb.radius || (item.radius === limb.radius && item.length > limb.length));
  let joint = null;
  for (const [index, end] of limb.ends.entries()) for (const stem of family) {
    const point = closestOnAxis(stem, end, stem.part.id === part.parentId ? 0.7 : 1);
    const gap = point.distanceTo(end);
    if (gap < stem.radius + limb.length * 0.4 && (!joint || gap < joint.gap)) joint = { index, point, gap, radius: stem.radius };
  }
  const [near, tip] = joint?.index === 1 ? [limb.ends[1], limb.ends[0]] : limb.ends;
  const start = joint?.point ?? near;
  const side = new THREE.Vector3().crossVectors(limb.axis, new THREE.Vector3(0.3, 0.2, 1)).normalize();
  const bow = (random() < 0.5 ? -1 : 1) * limb.radius * 0.45;
  const points = [start, near.clone().lerp(tip, 0.35).addScaledVector(side, bow), near.clone().lerp(tip, 0.7).addScaledVector(side, -bow * 0.6), tip];
  const collar = joint ? Math.max(1, Math.min(1.6, joint.radius * 0.65 / limb.radius)) : 1;
  const radii = [[0, collar], [0.3, 0.95], [1, 0.6]];
  return [sweep(points, t => limb.radius * interpolate(radii, t)).geometry];
}

function rootGeometry(part, parts, random) {
  const root = placed(part);
  const ground = root.ends.reduce((sum, end) => sum + end.y, 0) / 2 - root.radius;
  const stems = parts.filter(item => naturalRole(item, parts) === 'trunk').map(item => {
    const flare = parts.find(child => child.parentId === item.id && naturalRole(child, parts) === 'flare');
    const [width, height, depth] = (flare ?? item).dimensions;
    return { item, center: new THREE.Vector3(item.position[0], ground, item.position[2]), reach: Math.min(width, depth) / 2, rise: flare ? height * 0.45 : root.radius * 2 };
  });
  const level = point => point.clone().setY(ground);
  let trunk = null;
  for (const [index, end] of root.ends.entries()) for (const stem of stems) {
    const gap = level(end).distanceTo(stem.center) - stem.reach;
    if (stem.item.id !== part.parentId && gap > 0.75) continue;
    if (!trunk || gap < trunk.gap) trunk = { ...stem, index, gap };
  }
  const [near, tip] = (trunk?.index === 1 ? [root.ends[1], root.ends[0]] : root.ends).map(level);
  const along = tip.clone().sub(near), length = along.length();
  const side = new THREE.Vector3(-along.z, 0, along.x).normalize();
  const bend = (random() < 0.5 ? -1 : 1) * Math.min(length * 0.075, root.radius * 2);
  const at = (t, offset, lift) => near.clone().addScaledVector(along, t).addScaledVector(side, bend * offset).setY(ground + root.radius * lift);
  const buried = -1.1;
  const points = trunk
    ? [trunk.center.clone().lerp(near, Math.min(1, trunk.reach * 0.35 / Math.max(0.01, trunk.center.distanceTo(near)))).setY(ground + trunk.rise),
      at(0.22, 0.3, 0.7), at(0.45, 1, 0.45), at(0.72, -0.5, 0.15), at(1, 0.9, buried)]
    : [at(0, 0, buried), at(0.25, 0.9, 0.35), at(0.55, -0.6, 0.6), at(0.8, 0.3, 0.1), at(1, 1, buried)];
  const radii = trunk ? [[0, 1.6], [0.35, 1.05], [0.7, 0.75], [1, 0.25]] : [[0, 0.4], [0.35, 1], [1, 0.3]];
  const main = sweep(points, t => root.radius * interpolate(radii, t), 26);
  const geometries = [main.geometry];
  const forks = length > 1.5 ? 2 : length > 0.8 ? 1 : 0;
  for (let index = 0; index < forks; index++) {
    const t = 0.42 + index * 0.2 + random() * 0.06;
    const start = main.curve.getPointAt(t), radius = root.radius * interpolate(radii, t) * 0.7;
    const turn = (index % 2 ? -1 : 1) * Math.sign(bend) * (0.5 + random() * 0.25);
    const direction = main.curve.getTangentAt(t).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    const reach = length * (0.3 - index * 0.06);
    const middle = start.clone().addScaledVector(direction, reach * 0.5).addScaledVector(side, bend * 0.2).setY(ground + radius * 0.25);
    const end = start.clone().addScaledVector(direction, reach).setY(ground - radius);
    geometries.push(sweep([start, middle, end], u => radius * (1 - 0.7 * u), 12, 7).geometry);
  }
  return geometries;
}

function rockGeometry(part, random) {
  // A person may sit on the recorded top, so a sittable rock keeps a level one at the same height.
  const flatTop = part.usable === 'sit' || part.usable === 'stand';
  const points = [];
  const ring = (count, height, reach, jitter) => {
    const turn = random() * Math.PI * 2;
    for (let index = 0; index < count; index++) {
      const angle = turn + (index + (random() - 0.5) * 0.6) / count * Math.PI * 2;
      const x = Math.cos(angle), z = Math.sin(angle);
      const radius = (reach + (random() - 0.5) * jitter) / (Math.abs(x) ** 3 + Math.abs(z) ** 3) ** (1 / 3);
      points.push(new THREE.Vector3(x * radius, height(), z * radius));
    }
  };
  ring(8, () => -0.5, 0.86, 0.16);
  ring(8, () => (random() - 0.5) * 0.4, 0.96, 0.14);
  if (flatTop) ring(7, () => 0.5, 0.74, 0.16);
  else ring(6, () => 0.22 + random() * 0.28, 0.5, 0.4);
  const geometry = new ConvexGeometry(points);
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  geometry.scale(...['x', 'y', 'z'].map((key, index) => part.dimensions[index] / (max[key] - min[key])));
  geometry.computeVertexNormals();
  return geometry;
}

function canopyTrunkGeometry([width, height, depth], random) {
  const radius = Math.min(width, depth) * 0.12, trunkHeight = height * 0.55, bottom = -height / 2;
  const trunk = trunkGeometry([radius * 2, trunkHeight, radius * 2], random, t => interpolate([[0, 1], [0.18, 0.74], [1, 0.5]], t), 0.14);
  trunk.translate(0, bottom + trunkHeight / 2, 0);
  const geometries = [trunk], turn = random() * Math.PI * 2;
  for (let index = 0; index < 3; index++) {
    const angle = turn + index * Math.PI * 2 / 3 + (random() - 0.5) * 0.5, from = 0.3 + index * 0.03;
    const at = (reach, rise) => new THREE.Vector3(Math.cos(angle) * reach * width, bottom + rise * height, Math.sin(angle) * reach * depth);
    geometries.push(sweep([at(0, from), at(0.08, from + 0.07), at(0.24, 0.56)], t => radius * (0.52 - 0.27 * t), 10, 7).geometry);
  }
  return geometries;
}

/**
 * Display geometry in the part's local space, or null to keep the blocking primitive.
 * Planning keeps the primitives: see history/3d-continuity-poc.md, "Semantic geometry".
 */
export function naturalGeometry(part, parts) {
  const role = naturalRole(part, parts);
  if (!role) return null;
  const random = seeded(part.id);
  if (role === 'rock') return [rockGeometry(part, random)];
  if (role === 'canopy-tree') return canopyTrunkGeometry(part.dimensions, random);
  if (role === 'trunk') return [trunkGeometry(part.dimensions, random, t => interpolate(TRUNK, t), 0.12)];
  if (role === 'flare') {
    const trunk = parts.find(item => item.id === part.parentId);
    const top = Math.min(1, interpolate(TRUNK, part.dimensions[1] / trunk.dimensions[1]) * trunk.dimensions[0] / part.dimensions[0]);
    return [trunkGeometry(part.dimensions, random, t => top + (1 - top) * (1 - t) ** 1.5, 0.2)];
  }
  const geometries = role === 'root' ? rootGeometry(part, parts, random) : limbGeometry(part, parts, random);
  const radians = Math.PI / 180;
  const toLocal = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((part.pitchDeg ?? 0) * radians, part.yawDeg * radians, (part.rollDeg ?? 0) * radians, 'YXZ'))
    .setPosition(...part.position).invert();
  return geometries.map(geometry => geometry.applyMatrix4(toLocal));
}
