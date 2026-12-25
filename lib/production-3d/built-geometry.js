import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nounPhrase, withoutPlace } from './part-names.js';

const LATTICE = /\b(?:jali|lattice|windows?|grilles?|trellis|screens?)\b/i;
const VESSEL = /\b(?:urns?|pots?|jars?|vases?|pitchers?|jugs?|bowls?|basins?)\b/i;
const ROUND_VESSEL = /\b(?:urns?|pots?|jars?|vases?|pitchers?|jugs?|bowls?)$/i;
const DOOR = /\bdoors?(?: (?:leaf|leaves|panels?))?$/i;
const PARASOL_NAME = /\b(?:parasols?|umbrellas?)\b/i;
const CANOPY = /\b(?:canop(?:y|ies)|parasols?|umbrellas?|awnings?)\b/i;
const LEGGED = /\b(?:tables?|desks?|stools?|footstools?|footrests?|chairs?|bench(?:es)?|couch(?:es)?|beds?|cots?)\b/i;
const SQUARE_FRAME = /\b(?:rectangular|square|lintels?|door ?frames?)\b/i;

const level = part => !part.pitchDeg && !part.rollDeg;

/** Every form fills the recorded box and keeps its top height, so contacts and placement still hold. */
export function builtRole(part, parts) {
  const [width, height, depth] = part.dimensions;
  const name = withoutPlace(part.name);
  if (part.shape === 'arch') return SQUARE_FRAME.test(name) ? null : 'arch';
  if (['cylinder', 'box', 'mass'].includes(part.shape) && part.kind === 'prop' && level(part) && Math.max(width, depth) <= Math.min(width, depth) * 1.5) {
    const round = part.shape === 'cylinder';
    if (round ? VESSEL.test(name) : part.usable !== 'sit' && ROUND_VESSEL.test(nounPhrase(part.name))) return 'vessel';
    if ((round ? CANOPY : PARASOL_NAME).test(name) && width > height * 1.5) return 'parasol';
  }
  if (part.shape !== 'box') return null;
  const thin = Math.min(width, depth), long = Math.max(width, depth);
  const parent = parts.find(item => item.id === part.parentId);
  if (part.kind === 'door' || (part.kind === 'prop' && DOOR.test(nounPhrase(part.name)))) return thin <= 0.4 && height > long ? 'door' : null;
  if (!['prop', 'wall', 'seat'].includes(part.kind)) return null;
  if (part.kind !== 'seat' && LATTICE.test(name) && thin <= 0.35 && long > thin * 3 && height > thin * 2) return 'lattice';
  if (part.kind === 'wall') return null;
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

const revolve = (profile, [width, height, depth], sides) =>
  [new THREE.LatheGeometry(profile.map(([x, y]) => new THREE.Vector2(x, y)), sides).scale(width / 2, height, depth / 2)];
const PARASOL = [[0, -0.2], [0.94, -0.42], [0.94, -0.5], [1, -0.5], [1, -0.32], [0.86, -0.08], [0.6, 0.18], [0.3, 0.34], [0.07, 0.4], [0.05, 0.5], [0, 0.5]];
const JAR = [[0, -0.5], [0.52, -0.5], [0.6, -0.44], [0.9, -0.14], [1, 0.08], [0.88, 0.27], [0.56, 0.38], [0.52, 0.43], [0.7, 0.5], [0.56, 0.5], [0.42, 0.4], [0, 0.32]];
const BOWL = [[0, -0.5], [0.42, -0.5], [0.44, -0.4], [0.78, -0.12], [0.95, 0.22], [1, 0.5], [0.9, 0.5], [0.74, 0.02], [0, -0.28]];

/** Display geometry for furniture and built details, or null to keep the blocking primitive. */
export function builtGeometry(part, parts) {
  const role = builtRole(part, parts);
  if (!role) return null;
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
    vessel: () => revolve(width > height * 1.3 ? BOWL : JAR, part.dimensions, 16),
  }[role]();
  const flat = pieces.map(piece => {
    const geometry = piece.index ? piece.toNonIndexed() : piece;
    if (geometry !== piece) piece.dispose();
    return geometry;
  });
  const merged = mergeGeometries(flat);
  for (const geometry of flat) geometry.dispose();
  return [merged];
}
