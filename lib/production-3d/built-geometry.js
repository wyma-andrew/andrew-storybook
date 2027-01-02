import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { naturalSurface } from './natural-geometry.js';
import { objectGeometry, objectShape } from './object-shapes.js';
import { nounPhrase, subjectOf, withoutPlace } from './part-names.js';

const LATTICE = /\b(?:jali|lattice|windows?|grilles?|trellis|screens?)\b/i;
const VESSEL = /\b(?:urns?|pots?|jars?|vases?|pitchers?|jugs?|bowls?|basins?)\b/i;
const ROUND_VESSEL = /\b(?:urns?|pots?|jars?|vases?|pitchers?|jugs?|bowls?)$/i;
const DOOR = /\bdoors?(?: (?:leaf|leaves|panels?))?$/i;
const PARASOL_NAME = /\b(?:parasols?|umbrellas?)\b/i;
const CANOPY = /\b(?:canop(?:y|ies)|parasols?|umbrellas?|awnings?)\b/i;
const LEGGED = /\b(?:tables?|desks?|stools?|footstools?|footrests?|chairs?|bench(?:es)?|couch(?:es)?|beds?|cots?)\b/i;
const SQUARE_FRAME = /\b(?:rectangular|square|lintels?|door ?frames?)\b/i;

const TOWER = /\b(?:(?:watch|bell|gate|clock)?towers?|turrets?|bastions?)\b/i;
const CRENELLATED = /\b(?:watch ?towers?|turrets?)\b/i;
const FORTIFIED = /\b(?:crenell?ated|battlements?|battlemented|fort|fortress|fortified|fortification|ramparts?|citadel|castle|(?:city|town) walls?)\b/i;
const LONG_WALL = /\b(?:walls?|ramparts?|battlements?|fortifications?)$/i;
const SOLID = /\b(?:stupas?|domes?|monuments?|obelisks?|plinths?|pedestals?|bases?|altars?|piers?|buttress(?:es)?|chimneys?|kilns?|ovens?|wells?|columns?|statues?|blocks?|stacks?|piles?|heaps?|tanks?|cisterns?|foundations?)$/i;
const SLOPED = /\b(?:tiled?|thatch(?:ed)?|gabled?|pitched|shingled?|huts?|cottages?|barns?|cabins?)\b/i;
/** Houses of wood get a roof sloping to all four sides, and grand halls one in two tiers. Earth houses keep a flat one. */
const HIPPED = /\b(?:timber|wooden|wood|teak|bamboo|log|plank)\b/i;
const TIERED = /\b(?:temples?|monaster(?:y|ies)|viharas?|palaces?|(?:assembly|audience|royal|throne|ordination|prayer|dhamma|great) halls?|pagodas?)$/i;
const ROOFED = /\b(?:roofed|tiled?|thatch(?:ed)?)\b/i;
const OPENING = 0x2a2420;
const CART = /\b(?:\w*carts?|wagons?|\w*barrows?|carriages?|chariots?)$/i;
const WHEEL = /\b(?:cart|wagon|barrow|carriage|chariot|wooden|spoked)?\s*wheels?(?: (?:assembly|assemblies|pair|set|and axle))?$/i;
const STALL = /\b(?:stalls?|goods|wares|merchandise)$/i;
const BOOTH = /\b(?:stalls?|booths?)$/i;
const ANIMAL_STALL = /\b(?:horses?|cows?|ox(?:en)?|cattle|elephants?|goats?|animals?|stables?) stalls?$/i;
const CRATE = /\bcrates?$/i;
const BASKET = /\bbaskets?$/i;
const BARREL = /\b(?:barrels?|casks?|kegs?)$/i;

const level = part => !part.pitchDeg && !part.rollDeg;

/** True when a recorded roof or ceiling already tops this volume. An awning at its side does not. */
function covered(part, parts) {
  const over = (area, [x, , z]) => {
    const yaw = (area.yawDeg ?? 0) * Math.PI / 180, dx = x - area.position[0], dz = z - area.position[2];
    return Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)) <= area.dimensions[0] / 2 && Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw)) <= area.dimensions[2] / 2;
  };
  const top = part.position[1] + part.dimensions[1] / 2;
  return parts.some(item => ['roof', 'ceiling'].includes(item.kind) && item.position[1] + item.dimensions[1] / 2 >= top - part.dimensions[1] * 0.15 &&
    (over(item, part.position) || over(part, item.position)));
}

/** A wall thick enough to hold rooms stands for a whole building, whatever its name. */
function volumeRole(part, parts) {
  const [width, height, depth] = part.dimensions, thin = Math.min(width, depth), long = Math.max(width, depth);
  const name = subjectOf(part.name), noun = nounPhrase(part.name);
  if (!level(part) || naturalSurface(part)) return null;
  if (LONG_WALL.test(noun) && FORTIFIED.test(name) && thin >= 0.5 && height >= 2.5 && long > thin * 3) return 'battlement';
  if (thin < 1.5 || height < 1.8 || long > thin * 4 || SOLID.test(noun) || covered(part, parts)) return null;
  return TOWER.test(name) ? 'tower' : 'building';
}

/** Parts that stand for a whole building or fortification in the frame. */
export const isBuilding = (part, parts) => ['building', 'tower', 'battlement'].includes(builtRole(part, parts));

const hasWheels = (part, parts) => parts.some(item => item.parentId === part.id && builtRole(item, parts) === 'wheels');

/** Carts, goods and containers. A surface that people use stays solid. */
function wareRole(part) {
  const [width, height, depth] = part.dimensions, noun = nounPhrase(part.name);
  const thin = Math.min(width, depth), long = Math.max(width, depth), compact = long <= thin * 1.5;
  if (part.kind !== 'prop' || !['box', 'cylinder'].includes(part.shape) || !level(part) || ['sit', 'stand'].includes(part.usable)) return null;
  if (compact && BASKET.test(noun)) return 'basket';
  if (compact && BARREL.test(noun)) return 'barrel';
  if (part.shape !== 'box') return null;
  if (WHEEL.test(noun)) return Math.min(Math.abs(height - width), Math.abs(height - depth)) <= height * 0.35 ? 'wheels' : null;
  if (CART.test(noun)) return height >= 0.3 && thin >= 0.4 ? 'cart' : null;
  if (BOOTH.test(noun) && !ANIMAL_STALL.test(noun) && height > 1.4 && height <= 4.5 && thin >= 0.8) return 'booth';
  if (STALL.test(noun)) return height >= 0.3 && height <= 1.4 && thin >= 0.4 ? 'stall' : null;
  return CRATE.test(noun) && Math.min(thin, height) >= 0.2 ? 'crate' : null;
}

const HOUSE = /\b(?:\w*houses?|huts?|cottages?|cabins?|halls?|palaces?|temples?|monaster(?:y|ies)|viharas?|hermitages?|kutis?|granar(?:y|ies)|barns?|sheds?|stables?|buildings?|dwellings?|watchtowers?|towers?|forts?|fortress(?:es)?)$/i;

/** Every form fills the recorded box and keeps its top height, so contacts and placement still hold. */
export function builtRole(part, parts) {
  const [width, height, depth] = part.dimensions;
  const name = withoutPlace(part.name);
  const object = objectShape(part);
  if (object && !(object.role === 'chariot' && hasWheels(part, parts))) return object.role;
  if (part.shape === 'arch') return SQUARE_FRAME.test(name) ? null : 'arch';
  if (['cylinder', 'box', 'mass'].includes(part.shape) && part.kind === 'prop' && level(part) && Math.max(width, depth) <= Math.min(width, depth) * 1.5) {
    const round = part.shape === 'cylinder';
    if (round ? VESSEL.test(name) : part.usable !== 'sit' && ROUND_VESSEL.test(nounPhrase(part.name))) return 'vessel';
    if ((round ? CANOPY : PARASOL_NAME).test(name) && width > height * 1.5) return 'parasol';
  }
  if (part.kind === 'prop' && part.shape === 'box' && part.usable !== 'stand' && HOUSE.test(nounPhrase(part.name))) return volumeRole(part, parts);
  const ware = wareRole(part);
  if (ware) return ware;
  if (part.shape !== 'box') return null;
  const thin = Math.min(width, depth), long = Math.max(width, depth);
  const parent = parts.find(item => item.id === part.parentId);
  if (part.kind === 'door' || (part.kind === 'prop' && DOOR.test(nounPhrase(part.name)))) return thin <= 0.4 && height > long ? 'door' : null;
  if (!['prop', 'wall', 'seat'].includes(part.kind)) return null;
  if (part.kind !== 'seat' && LATTICE.test(name) && thin <= 0.35 && long > thin * 3 && height > thin * 2) return 'lattice';
  if (part.kind === 'wall') return volumeRole(part, parts);
  if (parent?.kind === 'seat' && height > thin * 2.5 && long > thin * 2) return 'seat-back';
  if (CANOPY.test(name) && Math.min(width, depth) > 0.5) return 'canopy';
  if (!level(part) || height < 0.15) return null;
  if (LEGGED.test(name)) return 'legged';
  return part.kind === 'seat' && height >= 0.25 && height < long ? 'seat' : null;
}

function box(width, height, depth, x = 0, y = 0, z = 0) {
  return new THREE.BoxGeometry(width, height, depth).translate(x, y, z);
}

function acrossX(width, depth, build) {
  return width >= depth ? build(width, depth) : build(depth, width).map(geometry => geometry.rotateY(Math.PI / 2));
}

function arch(width, height, depth) {
  const half = width * 0.3, bottom = -height / 2, top = height / 2, apex = top - height * 0.12;
  const curve = Math.min(half, (apex - bottom) * 0.6), spring = apex - curve;
  const outline = new THREE.Shape([[-width / 2, bottom], [-half, bottom], [-half, spring]].map(point => new THREE.Vector2(...point)));
  for (let step = 1; step <= 16; step++) {
    const angle = Math.PI * (1 - step / 16);
    outline.lineTo(Math.cos(angle) * half, spring + Math.sin(angle) * curve);
  }
  for (const [x, y] of [[half, bottom], [width / 2, bottom], [width / 2, top], [-width / 2, top]]) outline.lineTo(x, y);
  return [new THREE.ExtrudeGeometry(outline, { depth, bevelEnabled: false }).translate(0, 0, -depth / 2)];
}

function door(width, height, depth) {
  const jamb = Math.min(width * 0.12, 0.16), panel = height - jamb;
  const leaf = (width - 2 * jamb) / 2, gap = Math.min(0.02, leaf * 0.06);
  return [
    box(jamb, height, depth, -width / 2 + jamb / 2), box(jamb, height, depth, width / 2 - jamb / 2),
    box(width, jamb, depth, 0, height / 2 - jamb / 2),
    ...[-1, 1].map(side => box(leaf - gap, panel, depth * 0.35, side * leaf / 2, -jamb / 2)),
  ];
}

function lattice(width, height, depth) {
  const frame = Math.min(0.12, height * 0.12, width * 0.12), inner = [width - 2 * frame, height - 2 * frame];
  const columns = Math.min(24, Math.max(2, Math.round(inner[0] / 0.35))), rows = Math.min(8, Math.max(2, Math.round(inner[1] / 0.35)));
  const bar = Math.min(0.05, frame * 0.6);
  return [
    ...[-1, 1].flatMap(side => [box(width, frame, depth, 0, side * (height - frame) / 2), box(frame, height, depth, side * (width - frame) / 2)]),
    box(...inner, depth * 0.2),
    ...Array.from({ length: columns - 1 }, (_, index) => box(bar, inner[1], depth * 0.7, ((index + 1) / columns - 0.5) * inner[0])),
    ...Array.from({ length: rows - 1 }, (_, index) => box(inner[0], bar, depth * 0.7, 0, ((index + 1) / rows - 0.5) * inner[1])),
  ];
}

function seatBack(width, height, depth) {
  const crest = Math.min(height * 0.28, width * 0.4), shoulder = height / 2 - crest;
  const panel = (inset, thickness) => {
    const half = width / 2 - inset, bottom = -height / 2 + inset, side = shoulder - inset * 0.4, top = height / 2 - inset;
    const outline = new THREE.Shape([new THREE.Vector2(-half, bottom), new THREE.Vector2(half, bottom), new THREE.Vector2(half, side)]);
    for (let step = 1; step <= 14; step++) {
      const angle = Math.PI * step / 14;
      outline.lineTo(Math.cos(angle) * half, side + Math.sin(angle) * (top - side));
    }
    return { outline, thickness };
  };
  const rim = Math.min(width, height) * 0.09;
  const frame = panel(0, depth), hole = panel(rim, depth * 0.45);
  frame.outline.holes.push(new THREE.Path(hole.outline.getPoints()));
  return [frame, hole].map(({ outline, thickness }) =>
    new THREE.ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false }).translate(0, 0, -thickness / 2));
}

function seat(width, height, depth) {
  const top = Math.min(0.12, height * 0.24), foot = Math.min(0.1, height * 0.2), inset = Math.min(0.08, depth * 0.1, width * 0.08);
  return [
    box(width, top, depth, 0, height / 2 - top / 2),
    box(width - 2 * inset, height - top - foot, depth - 2 * inset, 0, (foot - top) / 2),
    box(width - inset, foot, depth - inset, 0, -height / 2 + foot / 2),
  ];
}

function legged(width, height, depth, stone) {
  const top = Math.min(0.1, height * 0.25), under = height - top, y = -top / 2;
  const slab = box(width, top, depth, 0, height / 2 - top / 2);
  if (stone) return [slab, ...[-1, 1].map(side => box(width * 0.12, under, depth * 0.85, side * width * 0.34, y))];
  const leg = Math.min(0.12, Math.min(width, depth) * 0.16), x = width / 2 - leg, z = depth / 2 - leg;
  const rail = Math.min(under * 0.25, 0.08), railY = height / 2 - top - rail / 2;
  return [slab, ...[-1, 1].flatMap(side => [
    box(leg, under, leg, side * x, y, -z), box(leg, under, leg, side * x, y, z),
    box(leg * 0.6, rail, 2 * z, side * x, railY), box(2 * x, rail, leg * 0.6, 0, railY, side * z),
  ])];
}

function canopy(width, height, depth) {
  const valance = height * 0.35;
  const roof = new THREE.CylinderGeometry(0.32, Math.SQRT1_2, height - valance, 4, 1).rotateY(Math.PI / 4);
  return [box(width * 0.94, valance, depth * 0.94, 0, -height / 2 + valance / 2), roof.scale(width, 1, depth).translate(0, valance / 2, 0)];
}

/** One or two spoked wheels with their axle along X, standing on the bottom of the box. */
function wheels(width, height, depth) {
  const thick = Math.min(width, Math.max(0.05, height * 0.12)), rim = height * 0.1, apart = width > height * 0.5 ? [-1, 1] : [0];
  const outline = new THREE.Shape().absarc(0, 0, 0.5, 0, Math.PI * 2);
  outline.holes.push(new THREE.Path().absarc(0, 0, 0.5 - rim / height, 0, Math.PI * 2));
  return [
    ...apart.flatMap(side => {
      const x = side * (width - thick) / 2;
      const ring = new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false, curveSegments: 12 }).translate(0, 0, -thick / 2).scale(depth, height, 1).rotateY(Math.PI / 2);
      const spokes = [0, 1, 2, 3].map(index => box(thick * 0.5, 0.94, 0.07).rotateX(index * Math.PI / 4).scale(1, height, depth));
      const hub = new THREE.CylinderGeometry(0.1, 0.1, thick, 10).rotateZ(Math.PI / 2).scale(1, height, depth);
      return [ring, hub, ...spokes].map(geometry => geometry.translate(x, 0, 0));
    }),
    ...(apart.length > 1 ? [box(width - thick, height * 0.1, height * 0.1)] : []),
  ];
}

/** An open tray with two shafts toward +X. Wheels are added only when none are recorded. */
function cart(length, height, width, ownWheels) {
  const tray = length * 0.72, x = (tray - length) / 2, board = Math.min(0.05, width * 0.08), wheel = ownWheels ? Math.min(height * 0.75, tray * 0.8) : 0;
  const bottom = -height / 2 + wheel * 0.55, side = height / 2 - bottom, inner = ownWheels ? width * 0.84 : width;
  return [
    box(tray, board, inner, x, bottom + board / 2),
    ...[-1, 1].flatMap(end => [
      box(tray, side, board, x, bottom + side / 2, end * (inner - board) / 2),
      box(board, side * 0.75, inner, x + end * (tray - board) / 2, bottom + side * 0.375),
      box(length - tray + 0.1, board * 1.2, board * 1.2, length / 2 - (length - tray + 0.1) / 2, bottom + side * 0.45, end * (inner / 2 - board)),
    ]),
    ...(ownWheels ? wheels(width, wheel, wheel).map(geometry => geometry.rotateY(Math.PI / 2).translate(x, -height / 2 + wheel / 2, 0)) : []),
  ];
}

/** A row of baskets, jars and heaped bowls, on a table when the recorded box is high enough for one. */
function stall(length, height, depth) {
  const table = height >= 0.6 ? height * 0.62 : 0, room = height - table;
  const count = Math.max(2, Math.min(9, Math.round(length / Math.max(0.35, room * 1.5)))), step = length / count;
  const goods = Array.from({ length: count }, (_, index) => {
    const size = [step * 0.86, room * [1, 0.8, 0.9][index % 3], Math.min(depth * 0.8, step * 1.2)];
    const [geometry] = index % 3 === 1 ? [new THREE.SphereGeometry(0.5, 10, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(size[0], size[1] * 2, size[2]).translate(0, -size[1] / 2, 0)]
      : revolve(index % 3 ? JAR : WOVEN, size, 10);
    return geometry.translate((index + 0.5) * step - length / 2, -height / 2 + table + size[1] / 2, 0);
  });
  return [...(table ? legged(length, table, depth, false).map(geometry => geometry.translate(0, (table - height) / 2, 0)) : [box(length, height * 0.12, depth, 0, -height * 0.44)]), ...goods];
}

/** Four posts, a cloth roof and a table with goods. */
function booth(length, height, depth) {
  const post = Math.min(0.1, depth * 0.07), roof = height * 0.2, eaves = height - roof, table = height * 0.48;
  const x = length * 0.46 - post / 2, z = depth * 0.44 - post / 2;
  return [
    ridgeRoof(length, roof, depth, height / 2 - roof),
    box(length, height * 0.05, depth, 0, height / 2 - roof - height * 0.025),
    ...[-1, 1].flatMap(side => [-1, 1].map(end => box(post, eaves, post, side * x, -roof / 2, end * z))),
    ...stall(length * 0.84, table, depth * 0.62).map(geometry => geometry.translate(0, (table - height) / 2, 0)),
  ];
}

function crate(width, height, depth) {
  const edge = Math.min(0.09, Math.min(width, height, depth) * 0.14), rows = Math.max(2, Math.min(5, Math.round(height / 0.22))), pitch = height / rows, slat = pitch * 0.72;
  return [
    box(width - edge, height - edge, depth - edge),
    ...Array.from({ length: rows }, (_, index) => box(width - edge * 0.4, slat, depth - edge * 0.4, 0, -height / 2 + edge / 2 + (index + 0.5) * (height - edge) / rows)),
    ...[-1, 1].flatMap(x => [-1, 1].map(z => box(edge, height, edge, x * (width - edge) / 2, 0, z * (depth - edge) / 2))),
    ...[-1, 1].flatMap(side => [box(width, edge, edge, 0, (height - edge) / 2, side * (depth - edge) / 2), box(edge, edge, depth, side * (width - edge) / 2, (height - edge) / 2)]),
  ];
}

function ridgeRoof(width, height, depth, base) {
  const outline = new THREE.Shape([[-depth / 2, 0], [depth / 2, 0], [0, height]].map(point => new THREE.Vector2(...point)));
  return new THREE.ExtrudeGeometry(outline, { depth: width, bevelEnabled: false }).translate(0, base, -width / 2).rotateY(Math.PI / 2);
}

/** A roof sloping to all four sides, with its ridge along the longer one. */
function hipRoof(width, height, depth, base, flatTop = 0) {
  const long = Math.max(width, depth), short = Math.min(width, depth);
  const ridge = flatTop ? [width * flatTop / 2, depth * flatTop / 2] : width >= depth ? [(long - short * 0.7) / 2, 0.02] : [0.02, (long - short * 0.7) / 2];
  const corners = (x, z, y) => [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];
  const low = corners(width / 2, depth / 2, base), high = corners(...ridge, base + height);
  const faces = [0, 1, 2, 3].flatMap(side => {
    const next = (side + 1) % 4;
    return [low[side], low[next], high[next], low[side], high[next], high[side]];
  });
  const positions = [...faces, high[0], high[1], high[2], high[0], high[2], high[3], low[2], low[1], low[0], low[3], low[2], low[0]].flat();
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(positions.length / 3 * 2), 2));
  geometry.computeVertexNormals();
  return geometry;
}

function merlons(width, depth, base, height) {
  const long = Math.max(width, depth), thick = Math.min(0.5, Math.min(width, depth) * 0.2);
  const row = length => {
    const count = Math.max(3, Math.min(61, Math.round(length / Math.max(0.9, height) / 1.1) | 1));
    return Array.from({ length: count }, (_, index) => index).filter(index => index % 2 === 0).map(index => [((index + 0.5) / count - 0.5) * length, length / count]);
  };
  const y = base + height / 2;
  const alongX = [-1, 1].flatMap(side => row(width).map(([x, size]) => box(size, height, thick, x, y, side * (depth - thick) / 2)));
  const alongZ = [-1, 1].flatMap(side => row(depth).map(([z, size]) => box(thick, height, size, side * (width - thick) / 2, y, z)));
  // The short ends of a long wall are too narrow for a row of their own.
  return long > Math.min(width, depth) * 3 ? width >= depth ? alongX : alongZ : [...alongX, ...alongZ];
}

/** Dark doors and windows on all four sides. `front` is the local side with the door: 0 +Z, 1 +X, 2 -Z, 3 -X. */
function openings([width, height, depth], bottom, front, slits) {
  const storeys = slits ? 1 : Math.max(1, Math.min(4, Math.round(height / 3))), storey = height / storeys;
  return [0, 1, 2, 3].flatMap(side => {
    const length = side % 2 ? depth : width, reach = (side % 2 ? width : depth) / 2;
    const bays = slits ? 1 : Math.max(1, Math.min(5, Math.round(length / 2.4))), bay = length / bays;
    const place = (wide, high, x, y) => box(wide, high, 0.06, x, y, reach).rotateY(side * Math.PI / 2);
    if (slits) return [place(length * 0.16, height * 0.12, 0, bottom + height * 0.72)];
    return Array.from({ length: storeys }, (_, floor) => Array.from({ length: bays }, (_, index) => {
      const x = ((index + 0.5) / bays - 0.5) * length;
      const door = side === front && !floor && index === bays >> 1;
      const high = door ? Math.min(2.1, storey * 0.72) : storey * 0.34;
      return place(Math.min(door ? 1.2 : 1.1, bay * 0.42), high, x, bottom + floor * storey + (door ? high / 2 : storey * 0.56));
    })).flat();
  });
}

/** The core stays a box, because the camera checks use it to keep cameras out of buildings. */
function volume(part, role) {
  const [width, height, depth] = part.dimensions, name = withoutPlace(part.name), short = Math.min(width, depth);
  const bottom = -height / 2, crown = role === 'battlement' ? Math.min(1.2, height * 0.12) : role === 'tower' && (FORTIFIED.test(name) || CRENELLATED.test(name)) ? Math.min(1.4, height * 0.12) : 0;
  const sloped = role === 'tower' ? ROOFED.test(name) : role === 'building' && SLOPED.test(name);
  const tiered = role === 'building' && !sloped && TIERED.test(name), hipped = role === 'building' && !sloped && !tiered && HIPPED.test(name);
  const top = tiered ? Math.min(height * 0.5, short * 0.7) : sloped || hipped ? Math.min(height * 0.34, short * 0.45) : crown || Math.min(0.5, height * 0.1);
  const inset = role === 'battlement' ? 0 : Math.min(0.35, short * 0.07), body = [width - 2 * inset, height - top, depth - 2 * inset];
  const core = box(body[0], body[1], body[2], 0, bottom + body[1] / 2);
  const base = height / 2 - top, trim = [];
  if (sloped && role === 'tower') trim.push(new THREE.ConeGeometry(Math.SQRT1_2, top, 4).rotateY(Math.PI / 4).scale(width, 1, depth).translate(0, base + top / 2, 0));
  else if (sloped) trim.push(...(width >= depth ? [ridgeRoof(width, top, depth, base)] : [ridgeRoof(depth, top, width, base).rotateY(Math.PI / 2)]));
  else if (hipped) trim.push(hipRoof(width, top, depth, base));
  else if (tiered) trim.push(
    hipRoof(width, top * 0.36, depth, base, 0.62),
    box(width * 0.56, top * 0.24, depth * 0.56, 0, base + top * 0.46),
    hipRoof(width * 0.74, top * 0.44, depth * 0.74, base + top * 0.56));
  else if (crown) trim.push(...merlons(width, depth, base, top));
  else {
    const rim = Math.min(0.3, short * 0.08);
    trim.push(...[-1, 1].flatMap(side => [box(width, top, rim, 0, base + top / 2, side * (depth - rim) / 2), box(rim, top, depth, side * (width - rim) / 2, base + top / 2)]));
    trim.push(box(width, 0.15, depth, 0, base + 0.075));
  }
  if (role === 'battlement') return { core, trim, marks: [] };
  // Without a recorded front, the door is on the side the location image shows, which looks along -Z.
  const turn = ((part.frontDeg ?? 0) - (part.yawDeg ?? 0)) / 90;
  return { core, trim, marks: openings(body, bottom, (Math.round(turn) % 4 + 4) % 4, role === 'tower') };
}

const revolve = (profile, [width, height, depth], sides) =>
  [new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides).scale(width / 2, height, depth / 2)];
const PARASOL = [[0, -0.2], [0.94, -0.42], [0.94, -0.5], [1, -0.5], [1, -0.32], [0.86, -0.08], [0.6, 0.18], [0.3, 0.34], [0.07, 0.4], [0.05, 0.5], [0, 0.5]];
const JAR = [[0, -0.5], [0.52, -0.5], [0.6, -0.44], [0.9, -0.14], [1, 0.08], [0.88, 0.27], [0.56, 0.38], [0.52, 0.43], [0.7, 0.5], [0.56, 0.5], [0.42, 0.4], [0, 0.32]];
const WOVEN = [[0, -0.5], [0.72, -0.5], [0.8, -0.1], [0.92, 0.36], [1, 0.38], [1, 0.5], [0.86, 0.5], [0.72, 0], [0, -0.2]];
const CASK = [[0, -0.5], [0.8, -0.5], [0.88, -0.3], [0.93, -0.3], [0.93, -0.22], [0.97, -0.22], [1, 0], [0.97, 0.22], [0.93, 0.22], [0.93, 0.3], [0.88, 0.3], [0.8, 0.5], [0, 0.5]];
const BOWL = [[0, -0.5], [0.42, -0.5], [0.44, -0.4], [0.78, -0.12], [0.95, 0.22], [1, 0.5], [0.9, 0.5], [0.74, 0.02], [0, -0.28]];

function merged(pieces) {
  const flat = pieces.map(piece => {
    const geometry = piece.index ? piece.toNonIndexed() : piece;
    if (geometry !== piece) piece.dispose();
    return geometry;
  });
  const result = mergeGeometries(flat);
  for (const geometry of flat) geometry.dispose();
  return result;
}

/** Display geometry for furniture and built details, or null to keep the blocking primitive. */
export function builtGeometry(part, parts) {
  const role = builtRole(part, parts);
  if (!role) return null;
  if (['building', 'tower', 'battlement'].includes(role)) {
    const { core, trim, marks } = volume(part, role);
    const dark = marks.length ? [merged(marks)] : [];
    for (const geometry of dark) Object.assign(geometry.userData, { mark: true, color: OPENING });
    return [core, merged(trim), ...dark];
  }
  const object = objectShape(part);
  if (object?.role === role) return objectGeometry(part, object, merged);
  const [width, height, depth] = part.dimensions;
  const pieces = {
    arch: () => arch(width, height, depth),
    door: () => acrossX(width, depth, (long, thin) => door(long, height, thin)),
    lattice: () => acrossX(width, depth, (long, thin) => lattice(long, height, thin)),
    'seat-back': () => acrossX(width, depth, (long, thin) => seatBack(long, height, thin)),
    seat: () => seat(width, height, depth),
    legged: () => acrossX(width, depth, (long, thin) => legged(long, height, thin, /\b(?:stone|marble|rock)\b/i.test(part.name))),
    canopy: () => canopy(width, height, depth),
    parasol: () => revolve(PARASOL, part.dimensions, 16),
    basket: () => revolve(WOVEN, part.dimensions, 16),
    barrel: () => revolve(CASK, part.dimensions, 16),
    crate: () => crate(width, height, depth),
    wheels: () => Math.abs(height - depth) <= Math.abs(height - width) ? wheels(width, height, depth) : wheels(depth, height, width).map(geometry => geometry.rotateY(Math.PI / 2)),
    cart: () => acrossX(width, depth, (long, thin) => cart(long, height, thin, !hasWheels(part, parts))),
    stall: () => acrossX(width, depth, (long, thin) => stall(long, height, thin)),
    booth: () => acrossX(width, depth, (long, thin) => booth(long, height, thin)),
    vessel: () => revolve(width > height * 1.3 ? BOWL : JAR, part.dimensions, 16),
  }[role]();
  // The core of a crate stays a box of its own, which keeps cameras out of it.
  return role === 'crate' ? [pieces[0], merged(pieces.slice(1))] : [merged(pieces)];
}
