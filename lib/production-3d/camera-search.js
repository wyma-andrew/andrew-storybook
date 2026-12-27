import * as THREE from 'three';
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
