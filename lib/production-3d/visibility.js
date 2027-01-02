import * as THREE from 'three';
import { projectBounds } from './geometry.js';

export const WIDTH = 320;
export const HEIGHT = 180;

// The ID buffer is fixed at 320 × 180. Ignore isolated fragments consistently across all Flow inputs.
export const visibleObject = object => object.pixels >= (object.cropped ? 20 : 10);

export const headSeen = head => Boolean(head) && head.pixels >= 3;

const FACING_CAMERA = Math.cos(15 * Math.PI / 180);

/** @param {number} facingDot @param {{ pixels: number } | undefined} head @param {string} [side] */
export function actorView(facingDot, head, side = 'one side') {
  if (!headSeen(head)) return 'head out of view';
  if (facingDot > FACING_CAMERA) return 'facing the camera';
  if (facingDot > 0.5) return `three-quarter view turned toward ${side}`;
  if (facingDot < -0.45) return 'back to the camera';
  return `${facingDot < -0.1 ? 'rear three-quarter view turned toward' : 'in profile facing'} ${side}`;
}

/**
 * Where someone who faces another character looks, or null when their own face is not visible.
 * @param {{ facingDot: number, side: string, head?: { pixels: number }, target: { name: string, inFrame: boolean, head?: { pixels: number }, toward?: string } }} input
 */
export function actorGaze({ facingDot, side, head, target }) {
  if (!headSeen(head) || facingDot < -0.1) return null;
  const lens = facingDot > 0.5 ? ', not into the lens' : '';
  if (target.inFrame) return `looking at ${target.name}${headSeen(target.head) ? '' : ', whose face is out of view'}${target.toward ? `, toward ${target.toward}` : ''}${lens}`;
  return facingDot > FACING_CAMERA ? 'looking just past the camera, not into the lens' : `looking out of frame toward ${side}${lens}`;
}

/**
 * How the camera is held. `horizon` counts from the top edge of the frame in frame heights.
 * @param {{ position: number[], target: number[], fov: number }} camera @param {{ name: string, y: number, distance: number }[]} heads
 */
export function lensView({ position, target, fov }, heads) {
  const pitch = Math.atan2(position[1] - target[1], Math.hypot(position[0] - target[0], position[2] - target[2]));
  const near = heads.reduce((best, head) => !best || head.distance < best.distance ? head : best, null);
  return {
    down: Math.round(pitch * 180 / Math.PI),
    horizon: Math.abs(pitch) > 1.4 ? null : 0.5 - Math.tan(pitch) / Math.tan(fov * Math.PI / 360) / 2,
    ...(near ? { beside: { name: near.name, above: position[1] - near.y } } : {}),
  };
}

export function cameraLabel(name) {
  return name.replace(/\b(?:left|right|front|rear|back)(?=[\s_-]+\S)|[\s_-]+(?:left|right)\b(?=\s*$)/gi, '')
    .replace(/^[\s_-]+|[\s_-]+$/g, '').replace(/\s+/g, ' ') || 'object';
}

function summarize(box) {
  const x = (box.minX + box.maxX + 1) / 2 / WIDTH;
  // WebGL readback starts at the bottom row.
  const edges = [box.minX === 0 && 'left', box.maxX === WIDTH - 1 && 'right',
    box.maxY === HEIGHT - 1 && 'top', box.minY === 0 && 'bottom'].filter(Boolean);
  const screen = x < 1 / 3 ? 'left third' : x > 2 / 3 ? 'right third' : 'centre';
  let region = x < 1 / 3 ? 'screen-left' : x > 2 / 3 ? 'screen-right' : 'centre';
  if (box.maxX - box.minX > WIDTH / 3) {
    const left = box.minX < WIDTH / 3;
    const right = box.maxX >= 2 * WIDTH / 3;
    if (left && right) region = 'across the frame';
    else if (left) region = 'screen-left to centre';
    else if (right) region = 'centre to screen-right';
  }
  return { screen, region, edges, cropped: edges.length > 0, pixels: box.count, height: (box.maxY - box.minY + 1) / HEIGHT };
}

function partialExtent(group, box, camera) {
  const points = [];
  group.traverse(mesh => {
    if (!mesh.isMesh || mesh.isInstancedMesh) return;
    const vertices = mesh.geometry.attributes.position;
    for (let i = 0; i < vertices.count; i++) {
      points.push(new THREE.Vector3().fromBufferAttribute(vertices, i).applyMatrix4(mesh.matrixWorld));
    }
  });
  const { bounds, visible } = projectBounds(points, camera);
  if (!visible) return false;
  const width = (Math.min(1, bounds.max.x) - Math.max(-1, bounds.min.x)) * WIDTH / 2;
  const height = (Math.min(1, bounds.max.y) - Math.max(-1, bounds.min.y)) * HEIGHT / 2;
  // Compare only the in-frame projection, with a two-pixel allowance for raster rounding.
  return box.maxX - box.minX + 3 < width * 0.8 || box.maxY - box.minY + 3 < height * 0.8;
}

export function placement(object) {
  const region = object.region ?? object.screen;
  const crop = object.edges?.length ? `, cut by the ${object.edges.join(' and ')} edge` : object.cropped ? ', cropped as shown' : '';
  return `${region}${crop}${object.partial ? ', preserve only the visible portion' : ''}`;
}

function addPixel(bounds, id, x, y) {
  const box = bounds.get(id) ?? { minX: x, maxX: x, minY: y, maxY: y, count: 0 };
  box.minX = Math.min(box.minX, x);
  box.maxX = Math.max(box.maxX, x);
  box.minY = Math.min(box.minY, y);
  box.maxY = Math.max(box.maxY, y);
  box.count++;
  bounds.set(id, box);
}

const disposeAll = materials => { for (const material of materials) material.dispose(); };

/** `release` gets the temporary materials. Keeping them until the next check saves compiling their shader again. */
export function inspectVisibility(renderer, scene, camera, partGroups, actorGroups, parts, release = disposeAll) {
  const entries = [];
  const originalMaterials = [];
  const eyes = [];
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT);
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  const background = scene.background;
  const previousTarget = renderer.getRenderTarget();
  const shadows = renderer.shadowMap.enabled;
  function idMaterial(entry) {
    const value = entries.length + 1;
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB((value & 255) / 255, ((value >> 8) & 255) / 255, ((value >> 16) & 255) / 255),
      fog: false, toneMapped: false,
    });
    entries.push({ ...entry, material });
    return material;
  }
  function assign(meshes, entry) {
    const material = idMaterial(entry);
    for (const mesh of meshes) {
      originalMaterials.push([mesh, mesh.material]);
      const kind = parts.get(entry.partId)?.kind;
      if ((kind === 'platform' || kind === 'ground') && mesh.geometry.groups.length === 6) {
        // The groups of a box are +X, -X, +Y, -Y, +Z, -Z. Keep the top and sides in the same depth pass.
        const top = idMaterial({ ...entry, face: 'top' });
        const bottom = idMaterial({ ...entry, face: 'bottom' });
        mesh.material = [material, material, top, bottom, material, material];
      } else mesh.material = material;
    }
  }
  try {
    for (const group of partGroups) {
      const meshes = [];
      group.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
      const wood = meshes.filter(mesh => mesh.userData.wood);
      assign(meshes.filter(mesh => !mesh.userData.wood), { partId: group.name });
      if (wood.length) assign(wood, { partId: group.name, wood: true });
    }
    actorGroups.forEach((group, actorIndex) => {
      const bodyParts = new Map();
      group.traverse(mesh => {
        if (!mesh.isMesh) return;
        // Marks on the head, which is counted without them.
        if (mesh.name === 'eyes') {
          mesh.visible = false;
          eyes.push(mesh);
          return;
        }
        if (mesh.name === 'held') {
          assign([mesh], { holderIndex: actorIndex });
          return;
        }
        const name = mesh.name === 'nose' ? 'head' : mesh.name || 'body';
        if (!bodyParts.has(name)) bodyParts.set(name, []);
        bodyParts.get(name).push(mesh);
      });
      for (const [bodyPart, meshes] of bodyParts) assign(meshes, { actorIndex, bodyPart });
    });
    scene.background = new THREE.Color(0);
    renderer.shadowMap.enabled = false;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    renderer.readRenderTargetPixels(target, 0, 0, WIDTH, HEIGHT, pixels);
  } finally {
    originalMaterials.forEach(([mesh, material]) => { mesh.material = material; });
    for (const eye of eyes) eye.visible = true;
    scene.background = background;
    renderer.shadowMap.enabled = shadows;
    renderer.setRenderTarget(previousTarget);
    target.dispose();
    release(entries.map(entry => entry.material));
  }
  const bounds = new Map();
  const surfaces = new Map();
  const woods = new Map();
  const actorBounds = new Map();
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const offset = (y * WIDTH + x) * 4;
      const value = pixels[offset] | pixels[offset + 1] << 8 | pixels[offset + 2] << 16;
      const entry = entries[value - 1];
      if (!entry) continue;
      if (entry.partId) {
        addPixel(bounds, entry.partId, x, y);
        const faces = surfaces.get(entry.partId) ?? { top: 0, side: 0, bottom: 0 };
        faces[entry.face ?? 'side']++;
        if (entry.wood) woods.set(entry.partId, (woods.get(entry.partId) ?? 0) + 1);
        surfaces.set(entry.partId, faces);
      } else addPixel(bounds, value - 1, x, y);
      if (entry.actorIndex !== undefined) addPixel(actorBounds, entry.actorIndex, x, y);
    }
  }
  return {
    entryAt: (x, y) => {
      const offset = (y * WIDTH + x) * 4;
      return entries[(pixels[offset] | pixels[offset + 1] << 8 | pixels[offset + 2] << 16) - 1];
    },
    objects: partGroups.flatMap(group => {
      const box = bounds.get(group.name);
      if (!box) return [];
      const part = parts.get(group.name);
      const object = summarize(box);
      const partial = ['prop', 'seat'].includes(part.kind) && visibleObject(object) && partialExtent(group, box, camera);
      return [{ id: group.name, ...object, partial, faces: surfaces.get(group.name), ...(woods.has(group.name) ? { wood: woods.get(group.name) } : {}) }];
    }),
    held: entries.flatMap((entry, entryIndex) => entry.holderIndex !== undefined && bounds.has(entryIndex) ?
      [{ holderIndex: entry.holderIndex, ...summarize(bounds.get(entryIndex)) }] : []),
    actors: actorGroups.map((_, index) => {
      const body = actorBounds.has(index) ? summarize(actorBounds.get(index)) : null;
      return {
        visible: Boolean(body) && visibleObject(body),
        ...body,
        bodyParts: entries.flatMap((entry, entryIndex) => entry.actorIndex === index && bounds.has(entryIndex) ?
          [{ name: entry.bodyPart, ...summarize(bounds.get(entryIndex)) }] : []),
      };
    }),
  };
}
