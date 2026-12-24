import * as THREE from 'three';

const WIDTH = 320;
const HEIGHT = 180;

function summarize(box) {
  const x = (box.minX + box.maxX + 1) / 2 / WIDTH;
  return { screen: x < 1 / 3 ? 'left third' : x > 2 / 3 ? 'right third' : 'centre',
    cropped: box.minX === 0 || box.maxX === WIDTH - 1 || box.minY === 0 || box.maxY === HEIGHT - 1,
    pixels: box.count };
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

export function inspectVisibility(renderer, scene, camera, partGroups, actorGroups) {
  const entries = [];
  const originalMaterials = [];
  const target = new THREE.WebGLRenderTarget(WIDTH, HEIGHT);
  const pixels = new Uint8Array(WIDTH * HEIGHT * 4);
  const background = scene.background;
  const previousTarget = renderer.getRenderTarget();
  const shadows = renderer.shadowMap.enabled;
  function assign(meshes, entry) {
    const value = entries.length + 1;
    const material = new THREE.MeshBasicMaterial({
      color: new THREE.Color().setRGB((value & 255) / 255, ((value >> 8) & 255) / 255, ((value >> 16) & 255) / 255),
      fog: false, toneMapped: false,
    });
    entries.push({ ...entry, material });
    for (const mesh of meshes) {
      originalMaterials.push([mesh, mesh.material]);
      mesh.material = material;
    }
  }
  try {
    for (const group of partGroups) {
      const meshes = [];
      group.traverse(mesh => { if (mesh.isMesh) meshes.push(mesh); });
      assign(meshes, { partId: group.name });
    }
    actorGroups.forEach((group, actorIndex) => {
      const bodyParts = new Map();
      group.traverse(mesh => {
        if (!mesh.isMesh) return;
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
    scene.background = background;
    renderer.shadowMap.enabled = shadows;
    renderer.setRenderTarget(previousTarget);
    target.dispose();
    for (const entry of entries) entry.material.dispose();
  }
  const bounds = new Map();
  const actorBounds = new Map();
  for (let y = 0; y < HEIGHT; y++) {
    for (let x = 0; x < WIDTH; x++) {
      const offset = (y * WIDTH + x) * 4;
      const value = pixels[offset] | pixels[offset + 1] << 8 | pixels[offset + 2] << 16;
      const entry = entries[value - 1];
      if (!entry) continue;
      addPixel(bounds, value - 1, x, y);
      if (entry.actorIndex !== undefined) addPixel(actorBounds, entry.actorIndex, x, y);
    }
  }
  return {
    objects: entries.flatMap((entry, index) => entry.partId && bounds.has(index) ? [{ id: entry.partId, ...summarize(bounds.get(index)) }] : []),
    actors: actorGroups.map((_, index) => ({
      visible: actorBounds.has(index),
      ...(actorBounds.has(index) ? summarize(actorBounds.get(index)) : {}),
      bodyParts: entries.flatMap((entry, entryIndex) => entry.actorIndex === index && bounds.has(entryIndex) ?
        [{ name: entry.bodyPart, ...summarize(bounds.get(entryIndex)) }] : []),
    })),
  };
}
