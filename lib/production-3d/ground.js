import { containsXZ, partTop } from './space.js';

export const BASE_NOTE = 'Ground under the whole place';
/** A ground this wide on both sides is land. A smaller one is a road, a square or a yard lying on it. */
const LAND = 100;
/** Metres around the origin where people act. A hole there is small beside the whole place, so it is looked for on its own. */
const NEAR = 40;
const SAMPLES = 24, MOST_OPEN = 0.1;
/** Lower than this is water in its bed, a pit or a valley, and not a road a little below zero. */
const SUNKEN = -0.05;
const WATER = /\b(?:water|rivers?|streams?|creeks?|brooks?|canals?|channels?|lakes?|ponds?|pools?|seas?|oceans?|moats?|tanks?|lagoons?)$/i;

const level = part => !part.pitchDeg && !part.rollDeg;
const isSurface = part => ['ground', 'platform'].includes(part.kind) && level(part);
const isSunken = part => isSurface(part) && partTop(part) < SUNKEN && part.dimensions[0] * part.dimensions[2] >= 4;
const isLand = part => part.kind === 'ground' && level(part) && !isSunken(part) && part.usable === 'stand' && !WATER.test(part.name);
const surface = part => part.dimensions[0] * part.dimensions[2];

/** The smallest rectangle around the parts, along axes turned by `yaw`. */
function outline(parts, yaw = 0) {
  const cos = Math.cos(yaw), sin = Math.sin(yaw), box = { west: Infinity, east: -Infinity, north: Infinity, south: -Infinity };
  for (const { position: [x, , z], dimensions: [width, , depth], yawDeg } of parts) {
    const turn = yawDeg * Math.PI / 180 - yaw, u = x * cos - z * sin, v = x * sin + z * cos;
    const across = (Math.abs(width * Math.cos(turn)) + Math.abs(depth * Math.sin(turn))) / 2, along = (Math.abs(width * Math.sin(turn)) + Math.abs(depth * Math.cos(turn))) / 2;
    box.west = Math.min(box.west, u - across); box.east = Math.max(box.east, u + across);
    box.north = Math.min(box.north, v - along); box.south = Math.max(box.south, v + along);
  }
  return box;
}

/** True when a tenth of the rectangle, or for open country of the ellipse in it, has nothing to stand on. */
function hasHoles({ west, east, north, south }, surfaces, round) {
  let open = 0, all = 0;
  for (let i = 0; i < SAMPLES; i++) for (let j = 0; j < SAMPLES; j++) {
    const u = (i + 0.5) / SAMPLES, v = (j + 0.5) / SAMPLES;
    if (round && Math.hypot(u - 0.5, v - 0.5) > 0.5) continue;
    all++;
    if (!surfaces.some(part => containsXZ(part, [west + u * (east - west), 0, north + v * (south - north)]))) open++;
  }
  return open > all * MOST_OPEN;
}

/** What is left of a rectangle around a hole in it. */
function without(area, hole) {
  const west = Math.max(area.west, hole.west), east = Math.min(area.east, hole.east), north = Math.max(area.north, hole.north), south = Math.min(area.south, hole.south);
  if (west >= east || north >= south) return [area];
  return [{ ...area, south: north }, { ...area, north: south }, { ...area, north, south, east: west }, { ...area, north, south, west: east }]
    .filter(piece => piece.east - piece.west > 0.05 && piece.south - piece.north > 0.05);
}

/**
 * Parts with ground under the whole place. A design often lists only its roads and squares, and everything
 * between them would then show the sky. Water and valleys below the ground stay open.
 * @param {any[]} parts @param {{ interior: boolean, bounds: number[], color: number, limit: number }} place
 */
export function completeGround(parts, { interior, bounds, color, limit }) {
  const surfaces = parts.filter(isSurface), lands = parts.filter(isLand), walls = parts.filter(part => part.kind === 'wall');
  const extent = interior && walls.length ? walls : parts.filter(part => part.kind !== 'opening' && part.kind !== 'roof');
  if (!surfaces.some(part => part.kind === 'ground') || !extent.length) return parts;
  const whole = outline(extent);
  const near = { west: Math.max(whole.west, -NEAR), east: Math.min(whole.east, NEAR), north: Math.max(whole.north, -NEAR), south: Math.min(whole.south, NEAR) };
  if (!hasHoles(whole, surfaces, !interior) && (interior || near.west >= near.east || near.north >= near.south || !hasHoles(near, surfaces, true))) return parts;

  const reach = axis => Math.min(limit, Math.max(bounds[axis], 2 * Math.max(...(axis ? [-whole.north, whole.south] : [-whole.west, whole.east]))));
  const sunken = parts.filter(isSunken).sort((a, b) => Math.max(...b.dimensions) - Math.max(...a.dimensions));
  const wide = lands.filter(part => Math.min(part.dimensions[0], part.dimensions[2]) >= LAND);
  if (!interior && wide.length === 1 && !sunken.length && !hasHoles(near, surfaces, true)) {
    const [land] = wide, size = Math.min(limit, 2 * Math.hypot(land.position[0], land.position[2]) + Math.max(reach(0), reach(2)));
    return parts.map(part => part === land ? { ...land, dimensions: [Math.max(size, land.dimensions[0]), land.dimensions[1], Math.max(size, land.dimensions[2])] } : part);
  }

  const yaw = sunken.length ? sunken[0].yawDeg * Math.PI / 180 : 0;
  const top = Math.min(0, ...lands.map(part => partTop(part) - 0.02));
  const thick = Math.max(0.1, ...sunken.map(part => top - partTop(part) + 0.5));
  const area = interior ? outline(extent, yaw) : { west: -reach(0) / 2, east: reach(0) / 2, north: -reach(2) / 2, south: reach(2) / 2 };
  const pieces = sunken.reduce((left, part) => left.flatMap(piece => without(piece, outline([part], yaw))), [area]);
  const taken = new Set(parts.map(part => part.id));
  const idOf = index => { let id = index ? `ground-base-${index + 1}` : 'ground-base'; while (taken.has(id)) id += '-x'; return id; };
  return [...pieces.sort((a, b) => (b.east - b.west) * (b.south - b.north) - (a.east - a.west) * (a.south - a.north)).map(({ west, east, north, south }, index) => {
    const u = (west + east) / 2, v = (north + south) / 2;
    return { id: idOf(index), kind: 'ground', shape: 'box', parentId: null, name: interior ? 'Floor' : 'Open ground', yawDeg: yaw * 180 / Math.PI, pitchDeg: 0, rollDeg: 0, frontDeg: null,
      position: [u * Math.cos(yaw) + v * Math.sin(yaw), top - thick / 2, v * Math.cos(yaw) - u * Math.sin(yaw)], dimensions: [east - west, thick, south - north],
      color, usable: 'stand', materialIndex: null, visibility: 'visible', guessed: false, note: BASE_NOTE };
  }), ...parts];
}

/** The ground that scenery may stand on: all wide land, or else the widest ground there is. A field lying on land is not land itself. */
export function landOf(parts) {
  const lands = parts.filter(isLand).sort((a, b) => surface(b) - surface(a)), own = lands.filter(part => part.note !== BASE_NOTE);
  const wide = lands.filter(part => part.note === BASE_NOTE || Math.min(part.dimensions[0], part.dimensions[2]) >= LAND &&
    !own.some(other => other !== part && surface(other) > surface(part) && containsXZ(other, part.position)));
  return wide.length ? wide : lands.slice(0, 1);
}
