import * as THREE from 'three';
import { buildDisplayPart } from './display-part.js';
import { meshesOf } from './camera-search.js';
import { landOf } from './ground.js';
import { containsXZ, partTop } from './space.js';

const KINDS = ['wall', 'tree', 'prop'];
const SHAPES = ['box', 'cylinder', 'canopy-tree', 'stalk-cluster', 'mass'];
export const BACKDROP_ARRANGEMENTS = ['rows', 'scattered'];
/** Metres around the origin that belong to the detailed parts. */
const CLEAR = 40;
/** Free width along routes, parts and camera views. */
const MARGIN = 2;
const MAX_COPIES = 1000;
const MAX_KINDS = 12;
const HEX = /^#[0-9a-f]{6}$/i;

const finite = value => typeof value === 'number' && Number.isFinite(value);
const round = value => Math.round(value * 100) / 100;

function randomFrom(text) {
  let state = 2166136261;
  for (const letter of text) state = Math.imul(state ^ letter.charCodeAt(0), 16777619);
  return () => {
    state = state + 0x6D2B79F5 | 0;
    let value = Math.imul(state ^ state >>> 15, 1 | state);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

const isItem = item => item && KINDS.includes(item.kind) && SHAPES.includes(item.shape) && Array.isArray(item.dimensions) && item.dimensions.length === 3 &&
  item.dimensions.every(value => finite(value) && value >= 0.3 && value <= 60) && ['west', 'east', 'north', 'south'].every(side => finite(item.area?.[side])) &&
  item.area.west < item.area.east && item.area.north < item.area.south;

const distanceToLine = ([x, z], [ax, , az], [bx, , bz]) => {
  const dx = bx - ax, dz = bz - az, along = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * along, z - az - dz * along);
};

const overlap = (a, b) => Math.max(0, Math.min(a.east, b.east) - Math.max(a.west, b.west)) * Math.max(0, Math.min(a.south, b.south) - Math.max(a.north, b.north));
const surface = ({ west, east, north, south }) => (east - west) * (south - north);
const union = (a, b) => ({ west: Math.min(a.west, b.west), east: Math.max(a.east, b.east), north: Math.min(a.north, b.north), south: Math.max(a.south, b.south) });
const within = ({ west, east, north, south }, x, z) => x >= west && x <= east && z >= north && z <= south;
const gapOf = item => finite(item.spacing) ? Math.max(0.5, Math.min(60, item.spacing)) : 4;

const isLoose = ({ rows, items }) => !rows && items[0].kind === 'wall';

/** Buildings of several kinds along the same streets share one grid. Alone, the first kind would take every plot. */
function layoutsOf(items) {
  const layouts = [];
  for (const item of items) {
    const rows = item.arrangement === 'rows';
    const shared = rows && layouts.find(layout => layout.rows && overlap(layout.area, item.area) > Math.min(surface(layout.area), surface(item.area)) * 0.6);
    if (shared) {
      shared.items.push(item);
      shared.area = union(shared.area, item.area);
    } else layouts.push({ rows, items: [item], area: item.area });
  }
  const widest = (layout, axis) => Math.max(...layout.items.map(item => item.dimensions[axis]));
  return layouts.map(layout => ({ ...layout, width: widest(layout, 0), depth: widest(layout, 2), gap: layout.items.reduce((sum, item) => sum + gapOf(item), 0) / layout.items.length }))
    // The sparse things go first, or the dense ones leave them no room. Loose buildings come last and fill what the streets leave.
    .sort((a, b) => Number(isLoose(a)) - Number(isLoose(b)) || b.gap + b.width - a.gap - a.width);
}

/** Rows follow the longer side, leave a street after every second row, and face that street. */
function spots({ area, rows, ...layout }, random) {
  if (!rows || area.south - area.north <= area.east - area.west) return grid({ area, rows, ...layout }, random);
  return grid({ ...layout, rows, area: { west: area.north, east: area.south, north: area.west, south: area.east } }, random).map(spot => ({ ...spot, x: spot.z, z: spot.x, yaw: 90 - spot.yaw }));
}

function grid({ area, rows, width, depth, gap }, random) {
  const found = [], stepX = width + gap, stepZ = rows ? depth + 1.5 : depth + gap, street = rows ? Math.max(4, gap) : 0;
  let row = 0;
  for (let z = area.north + depth / 2; z <= area.south - depth / 2; z += stepZ + (row % 2 ? 0 : street), row++) {
    for (let x = area.west + width / 2 + random() * stepX * 0.5; x <= area.east - width / 2; x += stepX) {
      found.push({ x: x + (random() - 0.5) * gap * (rows ? 0.5 : 0.9), z: z + (random() - 0.5) * (rows ? 1.2 : gap * 0.9),
        yaw: rows ? (row % 2 ? 180 : 0) + (random() - 0.5) * 10 : random() * 360, keep: random() < (rows ? 0.93 : 0.85), size: 0.85 + random() * 0.35, tall: 0.85 + random() * 0.4, pick: random() });
    }
  }
  return found;
}

/**
 * What a place continues with past its detailed parts, as copies of a few simple things.
 * It is scenery only: nobody stands there, and staging never sees it.
 * @param {any} raw @param {any} space
 */
export function layBackdrop(raw, space) {
  const items = (Array.isArray(raw) ? raw : []).filter(isItem).slice(0, MAX_KINDS);
  if (space.setting === 'interior' || !items.length) return [];
  const [base, ...others] = landOf(space.parts), floor = base ? partTop(base) : 0;
  const lands = base ? [base, ...others.filter(part => Math.abs(partTop(part) - floor) < 0.3)] : [];
  const taken = space.parts.filter(part => !lands.includes(part) && part.position[1] - part.dimensions[1] / 2 < floor + 20).map(part => ({ ...part, shape: 'box' }));
  const views = [space.analysisCamera, space.reverseCamera].filter(Boolean);
  const placed = new Map();
  const cellOf = value => Math.floor(value / 30);
  const near = (x, z) => [-1, 0, 1].flatMap(i => [-1, 0, 1].flatMap(j => placed.get(`${cellOf(x) + i},${cellOf(z) + j}`) ?? []));
  const copies = new Map(items.map(item => [item, []]));
  for (const [index, layout] of layoutsOf(items).entries()) {
    for (const { x, z, keep, pick, yaw, size, tall } of spots(layout, randomFrom(`${layout.items[0].name}-${index}`))) {
      const members = layout.items.filter(item => within(item.area, x, z)), item = members[Math.floor(pick * members.length)];
      if (!item || !keep) continue;
      const [width, , depth] = item.dimensions, reach = Math.hypot(width, depth) / 2;
      if (Math.hypot(x, z) < CLEAR + reach || base && !lands.some(part => containsXZ(part, [x, 0, z], reach))) continue;
      if (taken.some(part => containsXZ(part, [x, 0, z], -reach - MARGIN)) || views.some(view => distanceToLine([x, z], view.position, view.target) <= reach + 4)) continue;
      if (near(x, z).some(other => Math.hypot(other.x - x, other.z - z) < (other.width + Math.min(width, depth)) / 2 + 0.5)) continue;
      const key = `${cellOf(x)},${cellOf(z)}`;
      placed.set(key, [...placed.get(key) ?? [], { x, z, width: Math.min(width, depth) }]);
      copies.get(item).push([round(x), round(z), Math.round(yaw), round(size), round(tall)]);
    }
  }
  const found = items.map(item => ({ item, copies: copies.get(item) }));
  const total = found.reduce((sum, { copies }) => sum + copies.length, 0), step = Math.max(1, total / MAX_COPIES);
  return found.flatMap(({ item, copies }, index) => {
    const kept = copies.filter((_, order) => Math.floor(order / step) !== Math.floor((order - 1) / step));
    if (!kept.length) return [];
    const [x, z] = kept[0], height = item.dimensions[1];
    return [{ id: `backdrop-${index + 1}`, kind: item.kind, shape: item.shape, parentId: null, name: String(item.name || item.kind).slice(0, 80), position: [x, round(floor + height / 2), z],
      yawDeg: 0, pitchDeg: 0, rollDeg: 0, frontDeg: 0, dimensions: [...item.dimensions], color: HEX.test(item.color) ? Number.parseInt(item.color.slice(1), 16) : 0x9a8f80, usable: 'blocked',
      materialIndex: Number.isInteger(item.materialIndex) ? item.materialIndex : null, visibility: 'visible', guessed: false, note: '', copies: kept }];
  });
}

const backdropOf = space => space.backdrop ?? [];

const copiesOf = new WeakMap();

/** Every copy as a part of its own, for checks that only need boxes. */
export function backdropCopies(space) {
  if (!space.backdrop) return [];
  if (!copiesOf.has(space.backdrop)) copiesOf.set(space.backdrop, expand(space.backdrop));
  return copiesOf.get(space.backdrop);
}

const expand = backdrop => backdrop.flatMap(({ copies, ...item }) => copies.map(([x, z, yawDeg, size, tall]) => {
  const [width, height, depth] = item.dimensions;
  return { ...item, yawDeg, position: [x, item.position[1] + height * (tall - 1) / 2, z], dimensions: [width * size, height * tall, depth * size] };
}));

/** Everything the frame draws of a place. Staging and the camera search use `space.parts` only. */
export const drawnParts = space => space.backdrop?.length ? [...space.parts, ...space.backdrop] : space.parts;

/** One group per kind of thing, drawn with instances so hundreds of copies cost a few draw calls. */
export function buildBackdrop(space) {
  return backdropOf(space).map(item => {
    const model = buildDisplayPart({ ...item, position: [0, 0, 0] }, []), group = new THREE.Group();
    group.name = item.id;
    model.updateMatrixWorld(true);
    for (const mesh of meshesOf(model, () => true)) {
      const copies = new THREE.InstancedMesh(mesh.geometry, mesh.material, item.copies.length), placed = new THREE.Object3D(), matrix = new THREE.Matrix4();
      item.copies.forEach(([x, z, yaw, size, tall], index) => {
        placed.position.set(x, item.position[1] + item.dimensions[1] * (tall - 1) / 2, z);
        placed.rotation.y = yaw * Math.PI / 180;
        placed.scale.set(size, tall, size);
        placed.updateMatrix();
        copies.setMatrixAt(index, matrix.multiplyMatrices(placed.matrix, mesh.matrixWorld));
      });
      copies.name = mesh.name;
      copies.userData = { ...mesh.userData };
      copies.castShadow = mesh.castShadow;
      copies.receiveShadow = mesh.receiveShadow;
      group.add(copies);
    }
    return group;
  });
}

/** True when a camera would stand in one of the copies. */
export const insideBackdrop = (space, { x, y, z }) => backdropCopies(space).some(copy => y < partTop(copy) + 0.3 && containsXZ({ ...copy, shape: 'box' }, [x, 0, z], -0.3));
