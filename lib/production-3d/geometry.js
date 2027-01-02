import * as THREE from 'three';
import { CROSS_LEGGED, HELD_SHAPES, heldLayout } from './pose-contacts.js';

const material = (color) => new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });

function add(parent, geometry, surface, position) {
  const mesh = new THREE.Mesh(geometry, surface);
  mesh.position.set(...position);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

function seeded(text) {
  let state = [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

function stalkClump(group, part) {
  const [w, h, d] = part.dimensions;
  const random = seeded(part.id);
  const stalk = material(0xa3ad62);
  const leaves = new THREE.MeshStandardMaterial({ color: 0xa9c65e, roughness: 1, flatShading: true, transparent: true, opacity: 0.85 });
  const count = Math.min(46, Math.max(14, Math.round(w * d * 2.2)));
  for (let index = 0; index < count; index++) {
    const angle = random() * Math.PI * 2, radius = Math.sqrt(random()) * 0.32;
    const base = new THREE.Vector3(Math.cos(angle) * radius * w, -h / 2, Math.sin(angle) * radius * d);
    const height = h * (0.72 + random() * 0.28);
    const lean = new THREE.Vector3(base.x, 0, base.z).normalize().multiplyScalar(height * (0.06 + random() * 0.12));
    const top = base.clone().add(new THREE.Vector3(lean.x, height, lean.z));
    const thickness = 0.035 + random() * 0.025;
    const cane = new THREE.Mesh(new THREE.CylinderGeometry(thickness * 0.7, thickness, height, 6), stalk);
    cane.position.copy(base.clone().lerp(top, 0.5));
    cane.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(base).normalize());
    cane.castShadow = true;
    group.add(cane);
    for (let tuft = 0; tuft < 2; tuft++) {
      const spray = add(group, new THREE.SphereGeometry(0.5, 7, 5), leaves, base.clone().lerp(top, 0.84 + tuft * 0.12).add(new THREE.Vector3((random() - 0.5) * 0.6, 0, (random() - 0.5) * 0.6)).toArray());
      spray.scale.set(0.9 + random() * 0.8, 0.35 + random() * 0.3, 0.9 + random() * 0.8);
    }
  }
}

function balustrade(group, [w, h, d], surface) {
  const alongX = w >= d, length = Math.max(w, d), thickness = Math.min(w, d);
  const size = (long, high, deep) => alongX ? [long, high, deep] : [deep, high, long];
  const cap = h * 0.16, plinth = h * 0.14, shaft = h - cap - plinth;
  add(group, new THREE.BoxGeometry(...size(length, cap, thickness)), surface, [0, h / 2 - cap / 2, 0]);
  add(group, new THREE.BoxGeometry(...size(length, plinth, thickness)), surface, [0, -h / 2 + plinth / 2, 0]);
  const y = (plinth - cap) / 2;
  const instances = (geometry, offsets) => {
    const mesh = new THREE.InstancedMesh(geometry, surface, offsets.length);
    offsets.forEach((offset, index) => mesh.setMatrixAt(index, new THREE.Matrix4().makeTranslation(...(alongX ? [offset, y, 0] : [0, y, offset]))));
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  };
  const bays = Math.max(1, Math.round(length / (h * 2.6)));
  const inner = length - thickness;
  instances(new THREE.BoxGeometry(...size(thickness, shaft, thickness)), Array.from({ length: bays + 1 }, (_, index) => -inner / 2 + index * inner / bays));
  const perBay = Math.max(1, Math.min(8, Math.round(inner / bays / (h * 0.36)) - 1));
  instances(new THREE.CylinderGeometry(thickness * 0.24, thickness * 0.34, shaft, 6), Array.from({ length: bays * perBay }, (_, index) =>
    -inner / 2 + (Math.floor(index / perBay) + (index % perBay + 1) / (perBay + 1)) * inner / bays));
}

function gable(group, [w, h, d], profile, surface) {
  const outline = new THREE.Shape([new THREE.Vector2(-w / 2, -h / 2), new THREE.Vector2(w / 2, -h / 2),
    ...profile.map((value, index) => new THREE.Vector2((index / (profile.length - 1) - 0.5) * w, (value - 0.5) * h)).reverse()]);
  add(group, new THREE.ExtrudeGeometry(outline, { depth: d, bevelEnabled: false }), surface, [0, 0, -d / 2]);
}

export function buildPart(part) {
  const group = new THREE.Group();
  group.name = part.id;
  group.position.set(...part.position);
  const radians = Math.PI / 180;
  group.rotation.set((part.pitchDeg ?? 0) * radians, part.yawDeg * radians, (part.rollDeg ?? 0) * radians, "YXZ");
  const [w, h, d] = part.dimensions;
  const surface = material(part.kind === 'door' ? 0x2a2420 : part.color);
  if (part.shape === 'stalk-cluster') {
    stalkClump(group, part);
  } else if (part.shape === 'balustrade') {
    balustrade(group, part.dimensions, surface);
  } else if (part.shape === 'gable') {
    gable(group, part.dimensions, part.profile, surface);
  } else if (part.shape === 'mass') {
    add(group, new THREE.SphereGeometry(0.5, 14, 8), surface, [0, -h / 2, 0]).scale.set(w, h * 2, d);
  } else if (part.shape === 'canopy-tree') {
    const trunkHeight = h * 0.55;
    add(group, new THREE.CylinderGeometry(Math.min(w, d) * 0.08, Math.min(w, d) * 0.12, trunkHeight, 8), material(0x6b5a3a), [0, -h / 2 + trunkHeight / 2, 0]);
    add(group, new THREE.SphereGeometry(0.5, 12, 8), surface, [0, h / 2 - h * 0.3, 0]).scale.set(w, h * 0.6, d);
  } else if (part.shape === 'cylinder') {
    const long = Math.max(w, d), short = Math.min(w, d);
    const count = long > short * 3 ? Math.min(32, Math.max(2, Math.round(long / 1.8) + 1)) : 1;
    for (let index = 0; index < count; index++) {
      const offset = count === 1 ? 0 : -long / 2 + short / 2 + index * (long - short) / (count - 1);
      add(group, new THREE.CylinderGeometry(short / 2, short / 2, h, 10), surface, w >= d ? [offset, 0, 0] : [0, 0, offset]);
    }
  } else if (part.shape === 'arch') {
    const side = w * 0.2, lintel = h * 0.25;
    add(group, new THREE.BoxGeometry(side, h, d), surface, [-w / 2 + side / 2, 0, 0]);
    add(group, new THREE.BoxGeometry(side, h, d), surface, [w / 2 - side / 2, 0, 0]);
    add(group, new THREE.BoxGeometry(w, lintel, d), surface, [0, h / 2 - lintel / 2, 0]);
  } else {
    add(group, new THREE.BoxGeometry(w, h, d), surface, [0, 0, 0]);
  }
  return group;
}

const VESSEL = [[0, -0.13], [0.07, -0.13], [0.115, -0.09], [0.14, -0.02], [0.125, 0.05], [0.07, 0.09], [0.058, 0.105], [0.085, 0.13], [0.06, 0.128], [0, 0.1]];

function heldGeometry({ shape, size }) {
  const [width, height, depth] = HELD_SHAPES[shape].proportions.map(value => value * size);
  if (shape === 'vessel') return new THREE.LatheGeometry(VESSEL.map(([x, y]) => new THREE.Vector2(x * size / 0.28, y * size / 0.28)), 16);
  if (shape === 'rod') return new THREE.CylinderGeometry(width / 2, width / 2, height, 8);
  if (shape === 'small') return new THREE.SphereGeometry(size / 2, 10, 7);
  return new THREE.BoxGeometry(width, height, depth);
}

/** A one-sided patch on the smooth form of the head, near enough to its middle that it cannot be seen from behind. */
function eyeGeometry(side) {
  const geometry = new THREE.CircleGeometry(0.016, 16).scale(1, 1.4, 1).translate(side * 0.026, 0.056, 0);
  const points = geometry.attributes.position;
  for (let index = 0; index < points.count; index++) {
    points.setZ(index, 0.115 * Math.sqrt(1 - (points.getX(index) / (0.115 * 0.86)) ** 2 - (points.getY(index) / (0.115 * 1.25)) ** 2));
  }
  geometry.computeVertexNormals();
  return geometry;
}

export function buildActor(actor) {
  const root = new THREE.Group();
  root.name = actor.name;
  root.userData.person = actor.name;
  root.position.set(...actor.position);
  root.rotation.y = actor.rotationY;
  const cloth = material(actor.color);
  const skin = material(0xc39a75);
  const joint = (a, b, radius, surface, name) => {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const direction = end.clone().sub(start);
    const segment = add(root, new THREE.CapsuleGeometry(radius, Math.max(0.01, direction.length() - 2 * radius), 4, 8), surface, start.clone().lerp(end, 0.5).toArray());
    segment.name = name;
    segment.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
  };
  const pose = actor.pose;
  const hip = { walk: 0.9, lie: 0.9, stand: 0.9, 'sit-seat': 0.08, 'sit-floor': 0.12, 'sit-cross-legged': 0.08, kneel: 0.55 }[pose] ?? 0.9;
  const crossed = pose === 'sit-cross-legged';
  const resting = actor.held?.hold === 'rest';
  const layout = actor.held && !resting ? heldLayout(actor.held, pose, hip) : null;
  add(root, new THREE.BoxGeometry(0.34, 0.16, 0.27), cloth, [0, hip, 0]).name = "hips";
  add(root, new THREE.CylinderGeometry(0.21, 0.16, 0.45, 8), cloth, [0, hip + 0.29, 0]).name = "torso";
  add(root, new THREE.CylinderGeometry(0.075, 0.08, 0.12, 8), skin, [0, hip + 0.56, 0]).name = "neck";
  const head = add(root, new THREE.SphereGeometry(0.115, 12, 8), skin, [0, hip + 0.73, 0]);
  head.name = "head";
  head.scale.set(0.86, 1.25, 1);
  add(root, new THREE.SphereGeometry(0.035, 8, 6), skin, [0, hip + 0.73, 0.115]).name = "nose";
  const dark = material(0x15110e);
  for (const side of [-1, 1]) {
    const eye = add(root, eyeGeometry(side), dark, head.position.toArray());
    eye.name = "eyes";
    eye.castShadow = false;
  }
  for (const side of [-1, 1]) {
    const x = side * 0.11;
    const legs = {
      stand: [[x, 0.47, 0], [x, 0.06, 0]],
      walk: [[x, 0.47, side * 0.2], [x, 0.06, side * 0.4]],
      'sit-seat': [[x, 0.08, Math.min(0.46, (actor.feetForward ?? 0.46) - 0.04)], [x, 0.06 - (actor.feetDrop ?? 0.45), actor.feetForward ?? 0.46]],
      kneel: [[x, 0.06, 0.05], [x, 0.06, -0.42]],
      'sit-floor': [[side * 0.4, 0.12, 0.22], [-side * 0.12, 0.07, 0.32]],
    }[pose] ?? [[x, 0.47, 0], [x, 0.06, 0]];
    if (crossed) {
      const leg = CROSS_LEGGED.legs.find(item => item.side === side);
      joint(leg.hip, leg.knee, 0.085, cloth, "legs");
      joint(leg.knee, leg.ankle, 0.065, cloth, "legs");
      add(root, new THREE.BoxGeometry(0.24, 0.10, 0.15), skin, leg.foot).name = "feet";
    } else {
      joint([x, hip, 0], legs[0], 0.085, cloth, "legs");
      joint(legs[0], legs[1], 0.065, cloth, "legs");
      add(root, new THREE.BoxGeometry(0.15, 0.10, 0.24), skin, [legs[1][0], legs[1][1], legs[1][2] + (pose === 'kneel' ? -0.06 : 0.06)]).name = "feet";
    }
    const shoulder = [side * 0.22, hip + 0.46, 0];
    const lap = pose === 'sit-floor' || pose === 'sit-seat';
    const arm = layout?.arms[side];
    const kneelHand = layout ? [side * 0.24, hip - 0.03, 0.04] : [side * 0.06, hip + 0.35, 0.28];
    const elbow = arm ? arm.elbow : crossed ? [side * 0.27, hip + 0.21, 0.05] : [side * 0.27, hip + 0.22, lap ? 0.08 : pose === 'kneel' ? 0.12 : 0];
    const hand = arm ? arm.hand : crossed ? [side * 0.045, hip + 0.23, 0.2] : lap ? [side * 0.08, hip + 0.1, 0.24] : pose === 'kneel' ? kneelHand : [side * 0.24, hip - 0.03, 0.04];
    joint(shoulder, elbow, 0.055, skin, "arms");
    joint(elbow, hand, 0.047, skin, "arms");
    add(root, new THREE.SphereGeometry(0.055, 8, 6), skin, hand).name = "hands";
  }
  const addHeld = position => {
    const held = add(root, heldGeometry(actor.held), material(new THREE.Color(actor.held.color)), position);
    held.material.side = THREE.DoubleSide;
    held.name = 'held';
    const ends = actor.held.shape === 'rod' ? [-0.4, 0.4] : [0];
    held.userData = { propId: actor.held.propId, size: actor.held.size, resting, samples: ends.map(end => [0, end * actor.held.size, 0]) };
    return held;
  };
  if (layout) {
    const held = addHeld(layout.prop);
    if (layout.horizontal) held.rotation.z = Math.PI / 2;
  }
  if (pose === 'lie') {
    const body = new THREE.Group();
    body.add(...root.children.slice());
    body.rotation.x = Math.PI / 2;
    body.position.y = 0.28;
    root.add(body);
  }
  if (resting) {
    root.updateMatrixWorld(true);
    const held = addHeld(root.worldToLocal(new THREE.Vector3(...actor.held.position)).toArray());
    held.rotation.set(actor.held.shape === 'rod' ? Math.PI / 2 : 0, actor.held.rotationY - actor.rotationY, 0, 'YXZ');
  }
  return root;
}

export function disposeGeometry(root) {
  const materials = new Set();
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.geometry.dispose();
    materials.add(object.material);
  });
  for (const surface of materials) surface.dispose();
}

function corners(box) {
  return [box.min.x, box.max.x].flatMap(x =>
    [box.min.y, box.max.y].flatMap(y =>
      [box.min.z, box.max.z].map(z => new THREE.Vector3(x, y, z))));
}

function meshPoints(mesh, upperHalf = false) {
  mesh.geometry.computeBoundingBox();
  const box = mesh.geometry.boundingBox.clone();
  if (upperHalf) box.min.y = (box.min.y + box.max.y) / 2;
  return corners(box).map(point => point.applyMatrix4(mesh.matrixWorld));
}

export function actorBounds(root) {
  root.updateMatrixWorld(true);
  const body = [], head = [], medium = [], close = [], held = [];
  root.traverse((mesh) => {
    if (!mesh.isMesh || mesh.name === 'eyes') return;
    const points = meshPoints(mesh);
    if (mesh.userData.resting) {
      held.push(...points);
      return;
    }
    body.push(...points);
    if (mesh.name === 'head' || mesh.name === 'nose') head.push(...points);
    if (['head', 'nose', 'torso', 'hips'].includes(mesh.name) || (mesh.name === 'held' && mesh.userData.size <= 0.7)) medium.push(...points);
    if (mesh.name === 'held') held.push(...points);
    if (mesh.name === 'torso') close.push(...meshPoints(mesh, true));
  });
  close.push(...head);
  return { body, head, medium, close, held, center: new THREE.Box3().setFromPoints(head).getCenter(new THREE.Vector3()) };
}

export function projectBounds(points, camera) {
  const projected = points.filter(point => camera.worldToLocal(point.clone()).z <= -camera.near)
    .map(point => point.clone().project(camera));
  const bounds = new THREE.Box3().setFromPoints(projected);
  if (!projected.length) return { bounds, visible: false, inside: false, height: 0 };
  const visible = bounds.min.z < 1 && bounds.max.z > -1 &&
    bounds.min.x < 1 && bounds.max.x > -1 && bounds.min.y < 1 && bounds.max.y > -1;
  const inside = projected.length === points.length && bounds.min.z >= -1 && bounds.max.z <= 1 &&
    bounds.min.x >= -1 && bounds.max.x <= 1 && bounds.min.y >= -1 && bounds.max.y <= 1;
  return { bounds, visible, inside, height: (bounds.max.y - bounds.min.y) / 2 };
}
