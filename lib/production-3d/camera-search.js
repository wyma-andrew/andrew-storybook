import { quickenRays } from './quick-rays.js';
import * as THREE from 'three';
import { buildDisplayPart } from './display-part.js';
import { HEIGHT, WIDTH } from './visibility.js';

/**
 * The pixels of some meshes in the frame, as the ID pass of the renderer counts them.
 * `open` counts them as if nothing stood in front.
 */
export function seenPixels(meshes, blockers, camera) {
  const min = new THREE.Vector2(Infinity, Infinity), max = new THREE.Vector2(-Infinity, -Infinity);
  const point = new THREE.Vector3();
  let behind = false;
  for (const mesh of meshes) {
    const vertices = mesh.geometry.attributes.position;
    for (let index = 0; index < vertices.count; index++) {
      point.fromBufferAttribute(vertices, index).applyMatrix4(mesh.matrixWorld).applyMatrix4(camera.matrixWorldInverse);
      if (point.z > -camera.near) { behind = true; continue; }
      point.applyMatrix4(camera.projectionMatrix);
      min.min(point);
      max.max(point);
    }
  }
  if (behind) { min.set(-1, -1); max.set(1, 1); }
  const column = value => (value + 1) / 2 * WIDTH, row = value => (value + 1) / 2 * HEIGHT;
  const [left, right] = [Math.max(0, Math.floor(column(min.x))), Math.min(WIDTH - 1, Math.floor(column(max.x)))];
  const [bottom, top] = [Math.max(0, Math.floor(row(min.y))), Math.min(HEIGHT - 1, Math.floor(row(max.y)))];
  if (!(left <= right && bottom <= top)) return { pixels: 0, open: 0, cropped: false };
  // A large object needs no exact count.
  const step = Math.max(1, Math.floor(Math.sqrt((right - left + 1) * (top - bottom + 1) / 400)));
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let pixels = 0, open = 0, cropped = false;
  for (let y = bottom; y <= top; y += step) for (let x = left; x <= right; x += step) {
    ray.setFromCamera(ndc.set((x + 0.5) / WIDTH * 2 - 1, (y + 0.5) / HEIGHT * 2 - 1), camera);
    ray.near = camera.near;
    ray.far = camera.far;
    const own = ray.intersectObjects(meshes, false)[0];
    if (!own) continue;
    open += step * step;
    ray.far = own.distance - 1e-4;
    if (ray.intersectObjects(blockers, true).length) continue;
    pixels += step * step;
    if (x < step || y < step || x >= WIDTH - step || y >= HEIGHT - step) cropped = true;
  }
  return { pixels, open, cropped };
}

export const meshesOf = (root, test) => {
  const found = [];
  root.traverse(mesh => { if (mesh.isMesh && test(mesh)) found.push(mesh); });
  return found;
};

/** Under the ground a frame can still show people, because the ground is drawn from above only. */
export function underground(position, grounds) {
  return new THREE.Raycaster(position, new THREE.Vector3(0, 1, 0)).intersectObjects(grounds, true).length > 0;
}

// Room around the subject that something in front should leave free.
const MARGIN = 1.25;

let place = { key: '', scenery: [] };

/** The parts of a place as the frame draws them. The last place is kept, because its shots are resolved one after another. */
export function drawnScenery(parts) {
  const key = JSON.stringify(parts);
  if (place.key !== key) place = { key, scenery: parts.filter(part => part.kind !== 'opening').map(part => {
    const root = quickenRays(buildDisplayPart(part, parts));
    root.updateMatrixWorld(true);
    return root;
  }) };
  return place.scenery;
}

/** The meshes that can lie between a camera and some points, so rays need not test the rest of the place. */
export function between(roots, points, position) {
  const center = new THREE.Box3().setFromPoints(points).getCenter(new THREE.Vector3()), axis = center.sub(position).normalize();
  const reach = Math.max(...points.map(point => point.distanceTo(position)));
  // Wide enough for the corners of the margin that `crowding` looks at.
  const cone = Math.max(...points.map(point => point.clone().sub(position).angleTo(axis))) * MARGIN * 1.5;
  const sphere = new THREE.Sphere();
  return roots.flatMap(root => meshesOf(root, mesh => {
    if (mesh.isInstancedMesh || cone > 1.2) return true;
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    sphere.copy(mesh.geometry.boundingSphere).applyMatrix4(mesh.matrixWorld);
    const toward = sphere.center.sub(position), distance = toward.length();
    if (distance <= sphere.radius) return true;
    return distance - sphere.radius < reach && toward.angleTo(axis) <= cone + Math.asin(sphere.radius / distance);
  }));
}

const COLUMNS = 14, ROWS = 10;

/** The share of the picture around some points that is covered by things in front of them. */
export function crowding(points, camera, blockers) {
  const box = new THREE.Box2(), point = new THREE.Vector3();
  let distance = 0;
  for (const item of points) {
    point.copy(item).applyMatrix4(camera.matrixWorldInverse);
    if (point.z > -camera.near) return 0;
    distance += item.distanceTo(camera.position) / points.length;
    point.applyMatrix4(camera.projectionMatrix);
    box.expandByPoint(new THREE.Vector2(point.x, point.y));
  }
  const center = box.getCenter(new THREE.Vector2()), half = box.getSize(new THREE.Vector2()).multiplyScalar(MARGIN / 2);
  const min = center.clone().sub(half).clampScalar(-1, 1), max = center.clone().add(half).clampScalar(-1, 1);
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let covered = 0;
  for (let x = 0; x < COLUMNS; x++) for (let y = 0; y < ROWS; y++) {
    ndc.set(min.x + (max.x - min.x) * (x + 0.5) / COLUMNS, min.y + (max.y - min.y) * (y + 0.5) / ROWS);
    ray.setFromCamera(ndc, camera);
    ray.near = camera.near;
    // What the subject stands on or leans against is not in front of it.
    ray.far = distance * 0.85;
    if (ray.intersectObjects(blockers, true).length) covered++;
  }
  return covered / (COLUMNS * ROWS);
}
