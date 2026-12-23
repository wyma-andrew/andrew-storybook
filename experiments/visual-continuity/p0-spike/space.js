// P0 throwaway spike: compile a generic analysis into Space3D v2 with a simple fallback base.
export const PART_KINDS = ['ground', 'wall', 'pillar', 'platform', 'seat', 'door', 'tree', 'prop'];
const SHAPES = ['box', 'cylinder', 'arch', 'stalk-cluster', 'canopy-tree', 'mass'];
const USES = ['stand', 'sit', 'blocked', 'passable'];
const DEFAULT_USE = { ground: 'stand', platform: 'stand', seat: 'sit', door: 'passable', wall: 'blocked', pillar: 'blocked', tree: 'blocked', prop: 'blocked' };

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const vec = (value) => Array.isArray(value) && value.length === 3 && value.every(finite);
const rgb = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? Number.parseInt(value.slice(1), 16) : fallback;

export function compileSpace(raw, id, name) {
  const warnings = [];
  const bounds = vec(raw?.bounds) && raw.bounds.every((value) => value > 0.5) ? raw.bounds : [12, 5, 12];
  const seen = new Set();
  const parts = [];
  for (const part of Array.isArray(raw?.parts) ? raw.parts : []) {
    const valid = part && PART_KINDS.includes(part.kind) && vec(part.position) && vec(part.dimensions) &&
      part.dimensions.every((value) => value > 0.01) && finite(part.yawDeg);
    if (!valid) { warnings.push(`Skipped invalid part ${part?.id ?? '?'}`); continue; }
    let partId = String(part.id || part.kind).toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40) || part.kind;
    while (seen.has(partId)) partId += '-x';
    seen.add(partId);
    const visibility = ['visible', 'partial', 'guessed'].includes(part.visibility) ? part.visibility : part.guessed === true ? 'guessed' : 'visible';
    parts.push({ id: partId, kind: part.kind, shape: SHAPES.includes(part.shape) ? part.shape : 'box', parentId: typeof part.parentId === 'string' ? part.parentId : null,
      name: String(part.name || part.kind).slice(0, 80), position: part.position, yawDeg: part.yawDeg, frontDeg: finite(part.frontDeg) ? part.frontDeg : null,
      dimensions: part.dimensions, color: rgb(part.color, 0x9a8f80), usable: USES.includes(part.usable) ? part.usable : DEFAULT_USE[part.kind],
      materialIndex: Number.isInteger(part.materialIndex) ? part.materialIndex : null, visibility, guessed: visibility === 'guessed', note: String(part.note ?? '') });
  }
  const groundColor = rgb(raw?.groundColor, 0x9c8f78);
  if (!parts.some((part) => part.kind === 'ground')) {
    parts.unshift({ id: 'ground', kind: 'ground', shape: 'box', parentId: null, name: 'Ground (base)', position: [0, -0.05, 0], yawDeg: 0, frontDeg: null, dimensions: [bounds[0], 0.1, bounds[2]], color: groundColor, usable: 'stand', materialIndex: null, visibility: 'guessed', guessed: true, note: 'Fallback base' });
    warnings.push('No ground found; added a guessed ground slab.');
  }
  if (raw?.setting === 'interior' && !parts.some((part) => part.kind === 'wall')) {
    const [w, h, d] = bounds;
    parts.push({ id: 'wall-back', kind: 'wall', shape: 'box', parentId: null, name: 'Back wall (base)', position: [0, h / 2, -d / 2], yawDeg: 0, frontDeg: 0, dimensions: [w, h, 0.2], color: 0xb9a68a, usable: 'blocked', materialIndex: null, visibility: 'guessed', guessed: true, note: 'Fallback base' });
    warnings.push('Interior without walls; added a guessed back wall.');
  }
  const light = raw?.lighting ?? {};
  const lighting = {
    keyPosition: vec(light.keyPosition) ? light.keyPosition : [-6, 9, 6], keyTarget: vec(light.keyTarget) ? light.keyTarget : [0, 0, 0],
    keyColor: rgb(light.keyColor, 0xfff0d8), keyIntensity: finite(light.keyIntensity) ? Math.min(5, Math.max(0, light.keyIntensity)) : 2.2,
    ambientSkyColor: rgb(light.ambientSkyColor, 0xe8ecf2), ambientGroundColor: rgb(light.ambientGroundColor, 0x7a6a55),
    ambientIntensity: finite(light.ambientIntensity) ? Math.min(5, Math.max(0, light.ambientIntensity)) : 1.2,
  };
  const camera = raw?.camera && vec(raw.camera.position) && vec(raw.camera.target) && finite(raw.camera.fov)
    ? raw.camera : { position: [0, 1.6, bounds[2] / 2 - 0.5], target: [0, 1.2, 0], fov: 50 };
  return { version: 2, id, name, setting: raw?.setting === 'interior' ? 'interior' : 'exterior', bounds, groundColor, parts, lighting, analysisCamera: camera,
    surfaceMaterials: raw?.surfaceMaterials ?? [], appearanceSummary: raw?.appearanceSummary ?? '', assumptions: raw?.assumptions ?? [],
    unsupportedDetails: raw?.unsupportedDetails ?? [], warnings };
}

export function partTop(part) {
  return part.position[1] + part.dimensions[1] / 2;
}

export function containsXZ(part, [x, , z], margin = 0) {
  const yaw = -part.yawDeg * Math.PI / 180;
  const dx = x - part.position[0], dz = z - part.position[2];
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return Math.abs(lx) <= part.dimensions[0] / 2 - margin && Math.abs(lz) <= part.dimensions[2] / 2 - margin;
}

export function supportTop(space, point, uses = ['stand', 'sit']) {
  return space.parts.filter((part) => uses.includes(part.usable) && containsXZ(part, point))
    .reduce((top, part) => Math.max(top, partTop(part)), -Infinity);
}
