import { completeGround } from "./ground.js";
import { anchorWarnings, gableInfill, wallRoofGaps } from "./validate.js";

export const PART_KINDS = ['ground', 'wall', 'pillar', 'platform', 'seat', 'door', 'tree', 'prop', 'roof', 'ceiling', 'beam', 'railing', 'opening'];
export const PART_SHAPES = ['box', 'cylinder', 'arch', 'stalk-cluster', 'canopy-tree', 'mass'];
export const PART_USES = ['stand', 'sit', 'blocked', 'passable'];
export const STRUCTURAL_KINDS = ['roof', 'ceiling', 'beam', 'opening', 'wall', 'pillar', 'railing', 'platform', 'seat'];
const DEFAULT_USE = { ground: 'stand', platform: 'stand', seat: 'sit', door: 'passable', wall: 'blocked', pillar: 'blocked', tree: 'blocked', prop: 'blocked', roof: 'blocked', ceiling: 'blocked', beam: 'blocked', railing: 'blocked', opening: 'passable' };
const OVERHEAD = ['roof', 'ceiling', 'beam', 'railing'];
const FALLBACK_NOTE = 'Fallback base';
const REVIEW_STATUS = ['represented', 'partial', 'omitted', 'not-visible'];

const finite = (value) => typeof value === 'number' && Number.isFinite(value);
const vec = (value) => Array.isArray(value) && value.length === 3 && value.every(finite);
const rgb = (value, fallback) => typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value) ? Number.parseInt(value.slice(1), 16) : fallback;
const bounded = (value, min, max, fallback) => finite(value) ? Math.min(max, Math.max(min, value)) : fallback;

/** The largest place the compiler takes, in metres. */
const MAX_EXTENT = 1000;
const validCamera = (camera) => Boolean(camera) && vec(camera.position) && vec(camera.target) && finite(camera.fov) && camera.fov >= 10 && camera.fov <= 100;
const slug = (value) => String(value ?? '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').slice(0, 40);
const isBalustrade = ({ kind, shape, dimensions: [w, h, d] }) => kind === 'railing' && shape === 'box' && h >= 0.3 && h <= 1.6 && Math.max(w, d) > 2 * Math.min(w, d);

function reviewArchitecture(raw, parts, warnings, flag) {
  if (!Array.isArray(raw.architectureReview)) {
    flag("Architectural review missing; compare the structure against the master image.");
    return [];
  }
  const review = [];
  for (const kind of STRUCTURAL_KINDS) {
    const entry = raw.architectureReview.find((item) => item?.kind === kind && REVIEW_STATUS.includes(item.status));
    const represented = parts.some((part) => part.kind === kind);
    if (!entry) {
      warnings.push(`Architectural review missing: ${kind}.`);
      continue;
    }
    const note = typeof entry.note === 'string' ? entry.note.trim() : '';
    review.push({ kind, status: entry.status, note });
    const finding = `Architecture — ${kind} ${entry.status}: ${note || 'review against master image'}.`;
    if (entry.status === 'omitted') flag(finding);
    if (entry.status === 'partial') warnings.push(finding);
    if (entry.status === 'represented' && !represented) flag(`Architecture — ${kind} reported represented but no valid part was compiled.`);
  }
  for (const opening of parts.filter((part) => part.kind === 'opening')) {
    const wall = parts.find((part) => {
      if (part.kind !== 'wall' || part.shape !== 'box') return false;
      const yaw = part.yawDeg * Math.PI / 180;
      const [dx, dy, dz] = opening.position.map((value, index) => value - part.position[index]);
      const x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
      const z = dx * Math.sin(yaw) + dz * Math.cos(yaw);
      const angle = (opening.yawDeg - part.yawDeg) * Math.PI / 180;
      const extentX = (Math.abs(Math.cos(angle)) * opening.dimensions[0] + Math.abs(Math.sin(angle)) * opening.dimensions[2]) / 2;
      const extentZ = (Math.abs(Math.sin(angle)) * opening.dimensions[0] + Math.abs(Math.cos(angle)) * opening.dimensions[2]) / 2;
      const share = (offset, solid, extent) => Math.max(0, Math.min(1, (Math.min(offset + extent, solid) - Math.max(offset - extent, -solid)) / (2 * extent)));
      return share(x, part.dimensions[0] / 2, extentX) * share(dy, part.dimensions[1] / 2, opening.dimensions[1] / 2) *
        share(z, part.dimensions[2] / 2, extentZ) > 0.25;
    });
    if (wall) warnings.push(`Opening "${opening.name}" intersects solid wall "${wall.name}"; use wall segments around the gap.`);
  }
  return review;
}

export function locationWarnings(space) {
  const warnings = [...(space.warnings ?? [])];
  for (const detail of space.unsupportedDetails ?? []) {
    if (/roof|ceiling|rafter|clerestory|structural beam|daylight opening|side corridor|staircase|major wall|open sides/i.test(detail) && !/carving|ornament|fringe|pattern/i.test(detail)) {
      warnings.push(`Architecture — omitted: ${detail}.`);
    }
  }
  return [...new Set(warnings)];
}

/** True when the analysis gave no valid part, so everything here is a compiler fallback. */
export const isEmptySpace = (space) => space.parts.every((part) => part.note === FALLBACK_NOTE);

export function compileSpace(raw, id, name) {
  const warnings = [];
  const incomplete = [];
  const flag = (warning) => { warnings.push(warning); incomplete.push(warning); };
  const bounds = vec(raw?.bounds) && raw.bounds.every((value) => value > 0.5) ? raw.bounds.map((value) => Math.min(value, MAX_EXTENT)) : [12, 5, 12];
  const seen = new Set();
  let parts = [];
  if (Array.isArray(raw?.parts) && raw.parts.length > 120) flag('Part limit exceeded; additional parts were omitted.');
  for (const recorded of Array.isArray(raw?.parts) ? raw.parts.slice(0, 120) : []) {
    // A ground slab reaches past everything else, so a shorter one still holds the place.
    const part = recorded?.kind === 'ground' && vec(recorded.dimensions) ? { ...recorded, dimensions: recorded.dimensions.map((value) => Math.min(value, MAX_EXTENT)) } : recorded;
    const valid = part && PART_KINDS.includes(part.kind) && vec(part.position) && vec(part.dimensions) &&
      part.dimensions.every((value) => value > 0.01 && value <= MAX_EXTENT) && part.position.every((value) => Math.abs(value) <= MAX_EXTENT) && finite(part.yawDeg);
    if (!valid) { flag(`Skipped invalid part ${part?.id ?? '?'}`); continue; }
    let partId = slug(part.id || part.kind) || part.kind;
    while (seen.has(partId)) partId += '-x';
    seen.add(partId);
    const visibility = ['visible', 'partial', 'guessed'].includes(part.visibility) ? part.visibility : part.guessed === true ? 'guessed' : 'visible';
    if (!PART_SHAPES.includes(part.shape)) warnings.push(`Unsupported shape for ${part.name ?? partId}; using a box.`);
    parts.push({ id: partId, kind: part.kind, shape: isBalustrade(part) ? 'balustrade' : PART_SHAPES.includes(part.shape) ? part.shape : 'box', parentId: typeof part.parentId === 'string' ? part.parentId : null,
      name: String(part.name || part.kind).slice(0, 80), position: [...part.position], yawDeg: part.yawDeg, pitchDeg: bounded(part.pitchDeg, -180, 180, 0), rollDeg: bounded(part.rollDeg, -180, 180, 0), frontDeg: finite(part.frontDeg) ? part.frontDeg : null,
      dimensions: [...part.dimensions], color: rgb(part.color, 0x9a8f80), usable: part.kind === 'opening' ? 'passable' : OVERHEAD.includes(part.kind) ? 'blocked' : PART_USES.includes(part.usable) ? part.usable : DEFAULT_USE[part.kind],
      materialIndex: Number.isInteger(part.materialIndex) ? part.materialIndex : null, visibility, guessed: visibility === 'guessed', note: String(part.note ?? '') });
  }
  const groundColor = rgb(raw?.groundColor, 0x9c8f78);
  if (!parts.some((part) => part.kind === 'ground')) {
    parts.unshift({ id: 'ground', kind: 'ground', shape: 'box', parentId: null, name: 'Ground (base)', position: [0, -0.05, 0], yawDeg: 0, frontDeg: null, dimensions: [bounds[0], 0.1, bounds[2]], color: groundColor, usable: 'stand', materialIndex: null, visibility: 'guessed', guessed: true, note: FALLBACK_NOTE });
    flag('No ground found; added a guessed ground slab.');
  }
  parts = completeGround(parts, { interior: raw?.setting === 'interior', bounds, color: groundColor, limit: MAX_EXTENT });
  if (raw?.setting === 'interior' && !parts.some((part) => part.kind === 'wall') && !(Array.isArray(raw.architectureReview) && raw.architectureReview.some((entry) => entry?.kind === 'wall' && entry.status === 'not-visible'))) {
    const [w, h, d] = bounds;
    parts.push({ id: 'wall-back', kind: 'wall', shape: 'box', parentId: null, name: 'Back wall (base)', position: [0, h / 2, -d / 2], yawDeg: 0, frontDeg: 0, dimensions: [w, h, 0.2], color: 0xb9a68a, usable: 'blocked', materialIndex: null, visibility: 'guessed', guessed: true, note: FALLBACK_NOTE });
    flag('Interior without walls; added a guessed back wall.');
  }
  for (const gap of wallRoofGaps(parts)) {
    if (raw?.setting === 'interior' && gap.closable) {
      parts.push(gableInfill(gap));
      warnings.push(`Architecture — "${gap.wall.name}" stopped up to ${gap.max.toFixed(1)} m below the pitched roof; closed with an inferred gable. Mark an opening there if it is really open.`);
    } else warnings.push(`Architecture — gap of up to ${gap.max.toFixed(1)} m between "${gap.wall.name}" and the roof; extend the wall or mark an opening.`);
  }
  const architectureReview = reviewArchitecture(raw ?? {}, parts, warnings, flag);
  const light = raw?.lighting ?? {};
  const lighting = {
    keyPosition: vec(light.keyPosition) ? light.keyPosition : [-6, 9, 6], keyTarget: vec(light.keyTarget) ? light.keyTarget : [0, 0, 0],
    keyColor: rgb(light.keyColor, 0xfff0d8), keyIntensity: finite(light.keyIntensity) ? Math.min(5, Math.max(0, light.keyIntensity)) : 2.2,
    ambientSkyColor: rgb(light.ambientSkyColor, 0xe8ecf2), ambientGroundColor: rgb(light.ambientGroundColor, 0x7a6a55),
    ambientIntensity: bounded(light.ambientIntensity, 0, 5, 1.2),
    exposure: bounded(light.exposure, 0.35, 3, 1),
    softness: bounded(light.softness, 0, 1, 0),
    shadowStrength: bounded(light.shadowStrength, 0, 1, 1),
    bounceRatio: raw?.setting === 'interior' ? 1 + bounded(light.softness, 0, 1, 0) : 0,
  };
  const camera = validCamera(raw?.camera) ? raw.camera : { position: [0, 1.6, bounds[2] / 2 - 0.5], target: [0, 1.2, 0], fov: 50 };
  if (Array.isArray(raw?.referenceAnchors)) {
    const anchors = raw.referenceAnchors.map((anchor) => ({ ...anchor, partId: slug(anchor?.partId) }));
    warnings.push(...anchorWarnings(parts, camera, anchors, bounded(raw.referenceAspect, 0.3, 4, 16 / 9)));
  }
  return { version: 2, id, name, setting: raw?.setting === 'interior' ? 'interior' : 'exterior', bounds, groundColor, background: rgb(raw?.backgroundColor, raw?.setting === 'interior' ? 0x3b342c : 0xc8d6e0), parts, lighting, architectureReview, analysisCamera: camera, ...(validCamera(raw?.reverseCamera) ? { reverseCamera: raw.reverseCamera } : {}),
    surfaceMaterials: Array.isArray(raw?.surfaceMaterials) ? raw.surfaceMaterials.filter((item) => typeof item === "string").slice(0, 6) : [], appearanceSummary: typeof raw?.appearanceSummary === 'string' ? raw.appearanceSummary : '', assumptions: raw?.assumptions ?? [],
    unsupportedDetails: raw?.unsupportedDetails ?? [], warnings, ...(incomplete.length ? { incomplete } : {}) };
}

/** The light described when this location was analyzed. */
export function locationLighting(space) {
  return (space.appearanceSummary ?? '').split(/(?<=[.;])\s+/).filter(clause => /\b(?:\w*light\w*|sun|sunny|lit|shadows?)\b/i.test(clause))
    .map(clause => clause.replace(/[.;]\s*$/, '')).join('; ');
}

export function partTop(part) {
  return part.position[1] + part.dimensions[1] / 2;
}

export function isLevelSeat(part) {
  return part.usable === 'sit' && !part.pitchDeg && !part.rollDeg && (part.kind === 'seat' || ['box', 'cylinder'].includes(part.shape));
}

export function containsXZ(part, [x, , z], margin = 0) {
  const yaw = part.yawDeg * Math.PI / 180;
  const dx = x - part.position[0], dz = z - part.position[2];
  const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  if (part.shape === 'cylinder') {
    const [width, , depth] = part.dimensions;
    const long = Math.max(width, depth), short = Math.min(width, depth);
    const count = long > short * 3 ? Math.min(32, Math.max(2, Math.round(long / 1.8) + 1)) : 1;
    const along = width >= depth ? lx : lz, across = width >= depth ? lz : lx;
    const radius = short / 2 - margin;
    if (radius < 0) return false;
    return Array.from({ length: count }, (_, index) => count === 1 ? 0 : -long / 2 + short / 2 + index * (long - short) / (count - 1))
      .some(offset => Math.hypot(along - offset, across) <= radius);
  }
  return Math.abs(lx) <= part.dimensions[0] / 2 - margin && Math.abs(lz) <= part.dimensions[2] / 2 - margin;
}

const isLevelSurface = (part, uses) => uses.includes(part.usable) && !part.pitchDeg && !part.rollDeg && !['mass', 'canopy-tree', 'stalk-cluster', 'gable'].includes(part.shape);
const partBase = part => part.position[1] - part.dimensions[1] / 2;

/** A person's height. A smaller difference is a step or a dais, not another storey. */
export const STOREY = 1.8;

/** The highest surface at this point. With `level`, surfaces a person standing there could walk under do not count. */
export function supportTop(space, point, uses = ['stand', 'sit'], level = Infinity) {
  let top = -Infinity;
  const surfaces = space.parts.filter(part => isLevelSurface(part, uses) && containsXZ(part, point)).sort((a, b) => partTop(a) - partTop(b));
  for (const part of surfaces) {
    if (partBase(part) >= Math.max(top, level) + STOREY - 0.001) break;
    top = partTop(part);
  }
  return top;
}

function footprintPoints(part) {
  const angle = part.yawDeg * Math.PI / 180;
  return [-0.5, -0.25, 0, 0.25, 0.5].flatMap(across => [-0.5, 0, 0.5].map(along => {
    const x = across * part.dimensions[0], z = along * part.dimensions[2];
    return [part.position[0] + x * Math.cos(angle) + z * Math.sin(angle), 0, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)];
  }));
}

/**
 * The lowest and highest floor level that belongs to a placement at this landmark. A pillar through two storeys
 * belongs to the one it starts on. Something that hangs belongs to the floors below its middle.
 */
export function plannedLevels(space, part, placement) {
  const surfaces = space.parts.filter(item => item !== part && isLevelSurface(item, ['stand']));
  const points = footprintPoints(part), base = partBase(part), top = partTop(part);
  const under = surfaces.filter(item => points.some(point => containsXZ(item, point)));
  const lowest = items => items.length ? Math.min(...items.map(partTop)) : null;
  const highest = items => items.length ? Math.max(...items.map(partTop)) : null;
  const rests = lowest(under.filter(item => partTop(item) >= base - 0.3 && partTop(item) <= top && partBase(item) <= base + 0.3))
    ?? lowest(surfaces.filter(item => item.kind === 'ground' && Math.abs(partTop(item) - base) <= 0.3));
  const below = rests ?? highest(under.filter(item => partTop(item) < base));
  if (part.usable === 'stand') return { low: Math.min(below ?? top, top), high: top, planned: placement === 'on' ? top : null };
  if (rests !== null) return { low: rests, high: rests, planned: null };
  const high = highest(surfaces.filter(item => partTop(item) <= part.position[1]));
  return high === null ? null : { low: below ?? -Infinity, high: Math.max(high, below ?? high), planned: null };
}

export const onPlannedLevel = (levels, height) => !levels || (height > levels.low - STOREY && height < levels.high + STOREY);
