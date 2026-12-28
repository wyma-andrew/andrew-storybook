import * as THREE from 'three';
import { between, crowding, seenPixels } from './camera-search.js';

export const ASPECT = 16 / 9;
export const RAD = Math.PI / 180;
export const vector = xyz => new THREE.Vector3(...xyz);
export const centerOf = points => new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3());
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function cameraFor(position, target, fov) {
  const camera = new THREE.PerspectiveCamera(fov, ASPECT, 0.05, 200);
  camera.position.copy(position);
  camera.lookAt(target);
  camera.updateMatrixWorld();
  return camera;
}

export function restrict(position, limits) {
  return limits ? new THREE.Vector3(
    clamp(position.x, limits.min.x, limits.max.x),
    clamp(position.y, limits.min.y, limits.max.y),
    clamp(position.z, limits.min.z, limits.max.z),
  ) : position;
}

export function direction(yaw, pitch) {
  return new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
}

export function fittedDistance(points, target, direction, fov, fill) {
  const vertical = Math.tan(fov * RAD / 2), horizontal = vertical * ASPECT;
  const right = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), direction).normalize();
  const up = new THREE.Vector3().crossVectors(direction, right).normalize();
  return Math.max(0.35, ...points.map(point => {
    const delta = point.clone().sub(target);
    return delta.dot(direction) + Math.max(Math.abs(delta.dot(right)) / (horizontal * fill), Math.abs(delta.dot(up)) / (vertical * fill));
  }));
}

export function fitFov(position, target, points, fill) {
  const camera = cameraFor(position, target, 90);
  const extent = Math.max(...points.map(point => {
    const local = camera.worldToLocal(point.clone());
    if (local.z >= -0.05) return Infinity;
    return Math.max(Math.abs(local.y), Math.abs(local.x) / ASPECT) / (-local.z * fill);
  }));
  return clamp(2 * Math.atan(extent) / RAD, 12, 85);
}

/** The share of the frame covered by something right in front of the camera. */
export function covered(camera, reach, obstacles) {
  const ray = new THREE.Raycaster();
  let hits = 0;
  for (let x = 0; x < 12; x++) for (let y = 0; y < 7; y++) {
    ray.setFromCamera(new THREE.Vector2((x + 0.5) / 6 - 1, (y + 0.5) / 3.5 - 1), camera);
    ray.far = reach;
    if (ray.intersectObjects(obstacles, true).length) hits++;
  }
  return hits / 84;
}

export function heldPoints(points, least = 0.3) {
  const box = new THREE.Box3().setFromPoints(points);
  const size = box.getSize(new THREE.Vector3());
  // A tiny prop still needs the hand around it to read as held.
  box.expandByScalar(Math.max(0, (least - Math.max(size.x, size.y, size.z)) / 2));
  return [box.min.x, box.max.x].flatMap(x => [box.min.y, box.max.y].flatMap(y => [box.min.z, box.max.z].map(z => new THREE.Vector3(x, y, z))));
}

export function cameraInside(position, obstacles) {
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

// How much of a subject may be hidden, and of its surroundings covered, before other cameras are compared.
export const HIDDEN_CLEAR = 0.12;
export const CROWDED_CLEAR = 0.2;
/** How well a camera shows what the shot is about. Each target has its meshes, what hides them besides scenery, and the points it is framed by. */
export function clarity(candidate, targets, scenery) {
  const camera = cameraFor(candidate.position, candidate.target, candidate.fov);
  const seen = targets.map(target => {
    const front = between(scenery, target.points, candidate.position);
    const { pixels, open } = seenPixels(target.meshes, [...front, ...target.others], camera);
    return { ...target, hidden: open ? 1 - pixels / open : 1, crowded: crowding(target.points, camera, front) };
  });
  const hidden = Math.max(...seen.map(item => item.hidden)), crowded = Math.max(...seen.map(item => item.crowded));
  return { seen, hidden, crowded, clear: hidden <= HIDDEN_CLEAR && crowded <= CROWDED_CLEAR };
}

/** The notes of a frame, with the measured body instead of a few points on it. */
export function clarityNotes(warnings, { seen }) {
  return [...warnings.filter(text => !seen.some(item => text === item.fault)), ...seen.flatMap(({ name, fault, hidden, crowded }) => [
    ...(hidden > 1 / 3 ? [fault] : []),
    ...(hidden > 0.5 ? [name + ': mostly hidden by the scenery, and no clearer camera was found.'] : []),
    ...(hidden <= 0.5 && crowded > 0.5 ? [name + ': scenery in front of them fills much of the frame, and no clearer camera was found.'] : []),
  ])];
}

export function viewObstruction(position, points, obstacles) {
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

export const isHead = mesh => mesh.name === 'head' || mesh.name === 'nose';
export const isHeld = mesh => mesh.name === 'held';
