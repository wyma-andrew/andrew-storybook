import * as THREE from 'three';

// Forms are built standing on y = 0 with +X forward, or +Z forward when `side` is set, and then stretched to the recorded box.
export const at = (geometry, x, y, z) => geometry.translate(x, y, z);
export const block = (width, height, depth, x = 0, y = 0, z = 0) => at(new THREE.BoxGeometry(width, height, depth), x, y + height / 2, z);
export const ball = (width, height, depth, x = 0, y = 0, z = 0) => at(new THREE.SphereGeometry(0.5, 12, 8).scale(width, height, depth), x, y, z);
export const turned = (profile, x = 0, y = 0, z = 0, sides = 14) => at(new THREE.LatheGeometry(profile.map(point => new THREE.Vector2(...point)), sides), x, y, z);
export const sides = build => [-1, 1].flatMap(build);

export function rod(from, to, radius, end = radius) {
  const start = new THREE.Vector3(...from), run = new THREE.Vector3(...to).sub(start), length = run.length();
  return new THREE.CylinderGeometry(end, radius, length, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), run.divideScalar(length)))
    .translate(...start.add(new THREE.Vector3(...to)).multiplyScalar(0.5).toArray());
}

export function sheet(points, depth, z = -depth / 2) {
  return new THREE.ExtrudeGeometry(new THREE.Shape(points.map(point => new THREE.Vector2(...point))), { depth, bevelEnabled: false }).translate(0, 0, z);
}

export const FLAME = [[0, 0], [0.13, 0.1], [0.17, 0.25], [0.09, 0.5], [0, 0.75]];
export const ends = words => new RegExp(`\\b(?:${words})$`, 'i');
