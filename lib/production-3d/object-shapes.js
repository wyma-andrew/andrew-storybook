import * as THREE from 'three';
import { FLAME, at, ball, block, ends, rod, sheet, sides, turned } from './form-tools.js';
import { PERIOD_SHAPES } from './period-shapes.js';
import { nounPhrase, subjectOf } from './part-names.js';

function hull(length, height, width, deck) {
  const stations = [[-0.5, 0.12, 0.5], [-0.38, 0.62, 0.12], [-0.15, 1, 0], [0.15, 1, 0], [0.38, 0.62, 0.12], [0.5, 0.04, 0.5]];
  const ring = ([along, wide, rise]) => {
    const top = deck ? height : height * (0.78 + 0.22 * (along * 2) ** 2), half = wide * width / 2, x = along * length, low = rise * height;
    return [[x, top, -half], [x, low + (top - low) * 0.35, -half * 0.85], [x, low, -half * 0.35], [x, low, half * 0.35], [x, low + (top - low) * 0.35, half * 0.85], [x, top, half]];
  };
  const rings = stations.map(ring), points = [];
  const quad = (a, b, c, d) => points.push(...a, ...b, ...c, ...a, ...c, ...d);
  // An open boat shows its inside, so the skin is drawn from both sides and the floor lies low.
  const skin = (from, to, flip) => from.slice(1).forEach((point, index) => flip ? quad(from[index], point, to[index + 1], to[index]) : quad(from[index], to[index], to[index + 1], point));
  rings.slice(1).forEach((to, index) => {
    const from = rings[index];
    skin(from, to, false);
    if (!deck) skin(from, to, true);
    const level = deck ? height : height * 0.4, inside = deck ? 1 : 0.8;
    const edge = (row, side) => [row[0][0], Math.max(level, row[2][1]), row[side ? 5 : 0][2] * inside];
    quad(edge(from, 0), edge(from, 1), edge(to, 1), edge(to, 0));
  });
  for (const [row, flip] of [[rings[0], true], [rings.at(-1), false]]) for (let index = 1; index < 5; index++) points.push(...(flip ? [...row[0], ...row[index], ...row[index + 1]] : [...row[0], ...row[index + 1], ...row[index]]));
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(points.length / 3 * 2), 2));
  geometry.computeVertexNormals();
  return geometry;
}

const boat = ({ deck }) => [hull(4, 0.8, 1.2, deck), ...(deck ? [] : [-0.8, 0.2, 1].map(x => block(0.22, 0.05, 1, x, 0.5)))];
const ship = () => [hull(6, 1.6, 2, false), rod([0.2, 0.6, 0], [0.2, 5.5, 0], 0.09), rod([0.2, 5, -1.5], [0.2, 5, 1.5], 0.06),
  block(0.06, 3, 2.8, 0.32, 1.9)];
const raft = () => [...Array.from({ length: 7 }, (_, index) => rod([-1.5, 0.12, (index - 3) * 0.25], [1.5, 0.12, (index - 3) * 0.25], 0.12)), ...sides(x => [block(0.12, 0.06, 1.7, x, 0.2)])];

function wheel(radius, x, z, width = 0.1) {
  const ring = new THREE.TorusGeometry(radius - 0.05, 0.05, 6, 18).scale(1, 1, width / 0.1);
  return [ring, new THREE.CylinderGeometry(0.1, 0.1, width * 1.4, 8).rotateX(Math.PI / 2), ...[0, 1, 2, 3].map(index => new THREE.BoxGeometry(radius * 1.9, 0.05, width * 0.5).rotateZ(index * Math.PI / 4))]
    .map(geometry => at(geometry, x, radius, z));
}
/** Carts and litters that people are on: their floor is the recorded top. */
const openChariot = () => [block(1.5, 0.1, 1.1, 0, 0.9), ...sides(z => wheel(0.45, 0, z * 0.68)), rod([0, 0.45, -0.7], [0, 0.45, 0.7], 0.05), ...sides(z => [block(1.3, 0.12, 0.08, 0, 0.8, z * 0.4), block(0.1, 0.45, 0.08, 0, 0.45, z * 0.4)]), rod([0.6, 0.85, 0], [2.1, 0.7, 0], 0.05), rod([2, 0.72, -0.5], [2, 0.72, 0.5], 0.04)];
const openLitter = () => [block(1.6, 0.12, 0.95, 0, 0.5), ...sides(z => [rod([-1.7, 0.45, z * 0.42], [1.7, 0.45, z * 0.42], 0.05), ...sides(x => [block(0.1, 0.5, 0.1, x * 0.7, 0, z * 0.4)])])];
const chariot = ({ deck }) => deck ? openChariot() : [
  block(1.1, 0.1, 1.1, 0, 0.55), ...sides(z => [...wheel(0.5, 0, z * 0.68), sheet([[-0.55, 0.6], [0.55, 0.6], [0.55, 1.35], [0.1, 1.2], [-0.55, 0.85]], 0.06, z * 0.55 - 0.03)]),
  block(0.06, 0.8, 1.1, 0.55, 0.6), rod([0.4, 0.55, 0], [2.1, 0.75, 0], 0.05), rod([2, 0.75, -0.55], [2, 0.75, 0.55], 0.04), rod([0, 0.5, -0.7], [0, 0.5, 0.7], 0.05),
];
const palanquin = ({ deck }) => deck ? openLitter() : [
  ...sides(z => [rod([-1.7, 0.5, z * 0.42], [1.7, 0.5, z * 0.42], 0.05), ...sides(x => [block(0.07, 1.2, 0.07, x * 0.68, 0.4, z * 0.42)])]),
  block(1.5, 0.3, 0.95, 0, 0.3), ...sides(x => [block(0.05, 0.45, 0.9, x * 0.7, 0.6)]),
  new THREE.CylinderGeometry(0.2, Math.SQRT1_2, 0.4, 4).rotateY(Math.PI / 4).scale(1.75, 1, 1.15).translate(0, 1.75, 0),
];

const fire = () => [
  ...Array.from({ length: 7 }, (_, index) => { const angle = index * Math.PI * 2 / 7; return rod([Math.cos(angle) * 0.55, 0.05, Math.sin(angle) * 0.55], [-Math.cos(angle) * 0.08, 0.42, -Math.sin(angle) * 0.08], 0.06, 0.04); }),
  turned(FLAME, 0, 0.2, 0, 7), turned(FLAME, 0.17, 0.12, 0.08, 6), turned(FLAME, -0.14, 0.1, -0.12, 6),
];
const brazier = () => [turned([[0, 0.55], [0.25, 0.55], [0.45, 0.75], [0.5, 0.95], [0.44, 0.95], [0.36, 0.8], [0, 0.72]]), ...[0, 1, 2].map(index => { const angle = index * Math.PI * 2 / 3; return rod([Math.cos(angle) * 0.42, 0, Math.sin(angle) * 0.42], [Math.cos(angle) * 0.25, 0.62, Math.sin(angle) * 0.25], 0.04); }), turned(FLAME, 0, 0.72, 0, 7)];
const torch = () => [rod([0, 0, 0], [0, 1.5, 0], 0.035, 0.05), turned([[0, 1.45], [0.06, 1.45], [0.12, 1.65], [0, 1.65]]), turned(FLAME, 0, 1.6, 0, 7)];
const stove = () => [
  ...sides(x => [block(0.28, 0.6, 0.8, x * 0.36)]), block(0.6, 0.6, 0.2, 0, 0, -0.3), block(1, 0.14, 0.8, 0, 0.5),
  turned([[0, 0.64], [0.3, 0.64], [0.28, 0.76], [0.21, 0.76], [0.19, 0.66], [0, 0.66]]), ...[-0.1, 0.1].map(x => rod([x, 0.05, -0.2], [x * 1.4, 0.05, 0.5], 0.04)),
];
const well = ({ tall }) => [
  turned([[0.44, 0], [0.62, 0], [0.62, 0.7], [0.68, 0.7], [0.68, 0.82], [0.44, 0.82], [0.44, 0.15], [0, 0.15]], 0, 0, 0, 16),
  ...(tall ? [...sides(x => [block(0.1, 1.9, 0.1, x * 0.62)]), rod([-0.68, 1.8, 0], [0.68, 1.8, 0], 0.06), rod([0, 1.8, 0], [0, 1.15, 0], 0.015), turned([[0, 0.9], [0.1, 0.9], [0.14, 1.16], [0, 1.16]])] : []),
];
const trough = () => [block(1.6, 0.1, 0.5), ...sides(side => [block(1.6, 0.45, 0.08, 0, 0, side * 0.24), block(0.08, 0.45, 0.5, side * 0.78)])];

const sack = () => [turned([[0, 0], [0.36, 0], [0.44, 0.12], [0.42, 0.42], [0.25, 0.64], [0.1, 0.7], [0.1, 0.74], [0.2, 0.88], [0.12, 0.86], [0, 0.78]], 0, 0, 0, 11)];
const woodpile = () => Array.from({ length: 4 }, (_, row) => Array.from({ length: 5 - row }, (_, index) => rod([-0.8, 0.1 + row * 0.17, (index - (4 - row) / 2) * 0.2], [0.8, 0.1 + row * 0.17, (index - (4 - row) / 2) * 0.2], 0.1))).flat();
const haystack = () => [turned([[0, 0], [0.75, 0], [0.85, 0.3], [0.78, 0.75], [0.5, 1.2], [0.15, 1.5], [0, 1.6]], 0, 0, 0, 12)];
const bucket = () => [turned([[0, 0], [0.34, 0], [0.38, 0.2], [0.41, 0.2], [0.42, 0.28], [0.4, 0.28], [0.46, 0.7], [0.4, 0.7], [0.32, 0.1], [0, 0.1]])];
const cauldron = () => [turned([[0, 0], [0.3, 0.02], [0.5, 0.22], [0.52, 0.42], [0.4, 0.62], [0.36, 0.66], [0.46, 0.74], [0.38, 0.74], [0.3, 0.64], [0, 0.5]])];
const dish = () => [turned([[0, 0], [0.28, 0], [0.3, 0.04], [0.5, 0.15], [0.46, 0.15], [0.28, 0.07], [0, 0.06]], 0, 0, 0, 20)];
const mortar = () => [turned([[0, 0], [0.3, 0], [0.3, 0.1], [0.18, 0.25], [0.2, 0.35], [0.34, 0.7], [0.27, 0.7], [0.14, 0.45], [0, 0.42]]), rod([0, 0.45, 0], [0.16, 1.3, 0], 0.045, 0.06)];
const quern = () => [turned([[0, 0], [0.5, 0], [0.5, 0.2], [0, 0.2]], 0, 0, 0, 18), turned([[0, 0.22], [0.42, 0.22], [0.42, 0.42], [0.1, 0.42], [0.07, 0.34], [0, 0.34]], 0, 0, 0, 18), rod([0.3, 0.4, 0], [0.3, 0.62, 0], 0.035)];
const oilLamp = () => [turned([[0, 0], [0.18, 0], [0.16, 0.06], [0.34, 0.2], [0.3, 0.2], [0, 0.12]]), ball(0.3, 0.12, 0.16, 0.34, 0.16), turned(FLAME.map(([x, y]) => [x * 0.45, y * 0.45]), 0.42, 0.18, 0, 6)];
const lantern = () => [block(0.44, 0.06, 0.44), ...sides(x => sides(z => [block(0.05, 0.6, 0.05, x * 0.18, 0.05, z * 0.18)])), block(0.26, 0.5, 0.26, 0, 0.06), turned([[0, 0.64], [0.34, 0.64], [0.1, 0.86], [0, 0.86]], 0, 0, 0, 4), at(new THREE.TorusGeometry(0.07, 0.015, 5, 10), 0, 0.93, 0)];

const chest = () => [block(1, 0.45, 0.6), block(1.05, 0.05, 0.65, 0, 0.43), new THREE.CylinderGeometry(0.31, 0.31, 1.03, 12, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).scale(1, 0.6, 1).translate(0, 0.48, 0), ...[-0.35, 0.35].map(x => block(0.06, 0.5, 0.64, x)), block(0.12, 0.14, 0.05, 0, 0.36, 0.32)];
const shelves = ({ dimensions: [width, height, depth] }) => {
  const rows = Math.max(2, Math.min(6, Math.round(height / 0.45))), board = 0.04;
  return [block(width, height, board, 0, 0, (board - depth) / 2), ...sides(x => [block(board, height, depth, x * (width - board) / 2)]), ...Array.from({ length: rows + 1 }, (_, index) => block(width, board, depth, 0, index / rows * (height - board)))];
};
const ladder = ({ dimensions: [width, height] }) => {
  const rungs = Math.max(3, Math.min(30, Math.round(height / 0.32))), rail = Math.min(0.06, width * 0.15);
  return [...sides(x => [block(rail, height, rail, x * (width - rail) / 2)]), ...Array.from({ length: rungs }, (_, index) => block(width, rail * 0.7, rail * 0.7, 0, (index + 0.5) * height / rungs))];
};
const fence = ({ dimensions: [width, height, depth] }) => {
  const posts = Math.max(2, Math.min(40, Math.round(width / 1.6) + 1)), post = Math.min(depth, 0.14);
  return [...Array.from({ length: posts }, (_, index) => block(post, height, depth, -width / 2 + post / 2 + index * (width - post) / (posts - 1))), ...[0.3, 0.72].map(y => block(width, height * 0.1, depth * 0.5, 0, y * height))];
};
const signpost = () => [rod([0, 0, 0], [0, 1.9, 0], 0.05), sheet([[-0.5, 1.3], [0.4, 1.3], [0.6, 1.5], [0.4, 1.7], [-0.5, 1.7]], 0.05, 0.05)];
const banner = () => [rod([0, 0, 0], [0, 3, 0], 0.04), rod([-0.05, 2.85, 0], [0.75, 2.85, 0], 0.03), sheet([[0.05, 2.85], [0.7, 2.85], [0.7, 1.2], [0.375, 0.95], [0.05, 1.2]], 0.03)];
const curtain = ({ dimensions: [width] }) => {
  const folds = Math.max(3, Math.min(24, Math.round(width / 0.3))), steps = folds * 6;
  const wave = offset => Array.from({ length: steps + 1 }, (_, index) => [index / steps, Math.sin(index / steps * folds * Math.PI * 2) * 0.03 + offset]);
  return [new THREE.ExtrudeGeometry(new THREE.Shape([...wave(0.01), ...wave(-0.01).reverse()].map(point => new THREE.Vector2(...point))), { depth: 2, bevelEnabled: false }).rotateX(-Math.PI / 2), rod([0, 2, 0], [1, 2, 0], 0.02)];
};
const tent = () => [
  ...sides(z => [new THREE.BoxGeometry(2.2, 0.05, 1.75).rotateX(z * 0.9).translate(0, 0.75, z * 0.53)]),
  sheet([[-1, 0], [1, 0], [0, 1.4]], 0.04).rotateY(Math.PI / 2).translate(-1, 0, 0), ...sides(x => [rod([x * 1.1, 0, 0], [x * 1.1, 1.55, 0], 0.04)]),
];
const drum = ({ lying }) => {
  const body = turned([[0, 0], [0.32, 0], [0.35, 0.03], [0.35, 0.08], [0.33, 0.1], [0.42, 0.45], [0.33, 0.8], [0.35, 0.82], [0.35, 0.87], [0.32, 0.9], [0, 0.9]], 0, 0, 0, 16);
  return lying ? [body.rotateZ(Math.PI / 2).translate(0.45, 0.55, 0), ...sides(x => [block(0.08, 0.3, 0.6, x * 0.25)])] : [body];
};
const bell = () => [turned([[0, 0.05], [0.4, 0.05], [0.5, 0], [0.44, 0.15], [0.36, 0.4], [0.33, 0.75], [0.2, 0.92], [0.07, 0.95], [0, 0.95]], 0, 0, 0, 16), at(new THREE.TorusGeometry(0.1, 0.03, 6, 12), 0, 1.03, 0)];
const gong = () => [...sides(x => [block(0.08, 1.5, 0.08, x * 0.6), block(0.1, 0.06, 0.5, x * 0.6)]), block(1.4, 0.09, 0.1, 0, 1.45), new THREE.CylinderGeometry(0.45, 0.45, 0.06, 20).rotateX(Math.PI / 2).translate(0, 0.85, 0), ball(0.25, 0.25, 0.14, 0, 0.85, 0.03), ...sides(x => [rod([x * 0.25, 1.15, 0], [x * 0.25, 1.48, 0], 0.012)])];
const plough = () => [rod([-0.3, 0.1, 0], [1.9, 0.75, 0], 0.05), rod([-0.2, 0.1, 0], [-0.65, 1, 0], 0.045), rod([-0.65, 1, -0.14], [-0.65, 1, 0.14], 0.035), new THREE.ConeGeometry(0.13, 0.7, 4).rotateZ(-Math.PI / 2 - 0.15).translate(0.1, 0.09, 0), rod([1.85, 0.75, -0.6], [1.85, 0.75, 0.6], 0.05)];
const torana = () => [...sides(x => [block(0.3, 3.2, 0.3, x * 1.1), block(0.42, 0.25, 0.42, x * 1.1, 2.1)]), ...[2.5, 2.95, 3.4].map((y, index) => block(3.2 - index * 0.25, 0.2, 0.26, 0, y)), ...sides(x => [block(0.2, 0.8, 0.2, x * 0.4, 2.6)]), turned([[0, 3.6], [0.18, 3.6], [0.2, 3.75], [0, 4]])];
const stupa = () => [
  block(0.95, 0.85, 0.95, 0, 0.3),
  block(2.4, 0.25, 2.4), block(2.1, 0.25, 2.1, 0, 0.25),
  turned([[0, 0.5], [0.95, 0.5], [0.95, 0.62], [0.9, 0.64], [0.9, 0.95], [0.75, 1.3], [0.45, 1.55], [0, 1.62]], 0, 0, 0, 20), block(0.42, 0.25, 0.42, 0, 1.55),
  turned([[0, 1.8], [0.26, 1.8], [0.24, 1.92], [0.16, 1.94], [0.17, 2.06], [0.1, 2.08], [0.11, 2.2], [0.04, 2.24], [0, 2.7]], 0, 0, 0, 12),
];
const statue = ({ seated }) => seated ? [
  block(1.3, 0.25, 0.9), ball(1.2, 0.34, 0.75, 0, 0.4, 0.05), turned([[0, 0.4], [0.3, 0.4], [0.27, 0.65], [0.36, 0.98], [0.28, 1.1], [0.1, 1.14], [0, 1.14]]).scale(1, 1, 0.7),
  rod([0, 1.1, 0], [0, 1.25, 0], 0.09), ball(0.3, 0.38, 0.32, 0, 1.38), ball(0.14, 0.12, 0.14, 0, 1.58),
  ...sides(x => [rod([x * 0.36, 1, 0], [x * 0.44, 0.68, 0.06], 0.08, 0.07), rod([x * 0.44, 0.68, 0.06], [x * 0.08, 0.56, 0.34], 0.07, 0.05)]),
] : [
  block(0.75, 0.2, 0.6), turned([[0, 0.2], [0.24, 0.2], [0.2, 0.9], [0.17, 1.15], [0.25, 1.5], [0.2, 1.6], [0, 1.64]]).scale(1, 1, 0.65),
  rod([0, 1.58, 0], [0, 1.72, 0], 0.06), ball(0.2, 0.26, 0.22, 0, 1.83), ...sides(x => [rod([x * 0.25, 1.52, 0], [x * 0.31, 1.18, 0.02], 0.06), rod([x * 0.31, 1.18, 0.02], [x * 0.27, 0.9, 0.1], 0.05, 0.04)]),
];

function animal({ leg, body: [long, high, wide], neck: [reach, rise, thick], head: [snout, skull, cheek], extras = () => [] }, { lying, deck }) {
  // A ridden animal holds its head low, because the rider is on the recorded top.
  const stand = lying ? 0 : leg, mid = stand + high / 2, top = [long * 0.4 + reach, mid + high * 0.15 + (deck ? -high * 0.25 : rise), 0];
  return [
    ...(deck ? [block(long * 0.4, high * 0.12, wide * 0.8, 0, mid + high * 0.46)] : []),
    ball(long, high, wide, 0, mid), ball(long * 0.45, high * 1.02, wide * 0.95, long * 0.25, mid + high * 0.03),
    ...sides(z => sides(x => [lying ? rod([x * long * 0.25, high * 0.14, z * wide * 0.34], [x * long * 0.25 + leg * 0.55, high * 0.14, z * wide * 0.4], high * 0.14)
      : rod([x * long * 0.33, 0, z * wide * 0.27], [x * long * 0.33, stand + high * 0.4, z * wide * 0.27], high * 0.09, high * 0.17)])),
    rod([long * 0.32, mid + high * 0.08, 0], top, thick * 1.3, thick), ball(snout, skull, cheek, top[0] + snout * 0.3, top[1], 0),
    rod([-long * 0.47, mid + high * 0.2, 0], [-long * 0.56, mid - high * 0.35, 0], high * 0.05), ...extras(top, { long, high, wide, mid, deck }),
  ];
}
const ears = (size, up, out) => ([x, y]) => sides(z => [ball(size * 0.4, size, size * 0.4, x - size * 0.3, y + up, z * out)]);
const horns = (spread, height) => ([x, y]) => sides(z => [rod([x, y + 0.1, z * 0.08], [x, y + 0.16, z * spread], 0.04, 0.03), rod([x, y + 0.16, z * spread], [x + 0.06, y + 0.16 + height, z * spread * 0.85], 0.03, 0.008)]);
const antlers = ([x, y]) => sides(z => [rod([x, y + 0.08, z * 0.05], [x - 0.1, y + 0.45, z * 0.24], 0.02), rod([x - 0.05, y + 0.25, z * 0.14], [x + 0.14, y + 0.42, z * 0.18], 0.016), rod([x - 0.1, y + 0.45, z * 0.24], [x - 0.02, y + 0.7, z * 0.2], 0.016, 0.006)]);
const ANIMALS = {
  elephant: { leg: 1, body: [2.5, 1.5, 1.4], neck: [0.15, 0.25, 0.4], head: [0.9, 1, 0.8], extras: ([x, y]) => [
    rod([x + 0.6, y - 0.1, 0], [x + 0.85, y - 0.8, 0], 0.2, 0.14), rod([x + 0.85, y - 0.8, 0], [x + 0.85, y - 1.35, 0], 0.14, 0.09), rod([x + 0.85, y - 1.35, 0], [x + 1.05, y - 1.5, 0], 0.09, 0.07),
    ...sides(z => [ball(0.16, 0.95, 0.7, x - 0.05, y - 0.05, z * 0.6), rod([x + 0.5, y - 0.3, z * 0.2], [x + 1, y - 0.5, z * 0.24], 0.06, 0.02)])] },
  horse: { leg: 0.85, body: [1.6, 0.68, 0.5], neck: [0.3, 0.58, 0.13], head: [0.58, 0.27, 0.2], extras: (top, { long, mid }) => [...ears(0.16, 0.17, 0.07)(top), rod([long * 0.3, mid + 0.3, 0], [top[0] - 0.08, top[1] + 0.12, 0], 0.05), rod([-long * 0.47, mid + 0.2, 0], [-long * 0.6, mid - 0.5, 0], 0.09, 0.05)] },
  ox: { leg: 0.65, body: [1.8, 0.85, 0.65], neck: [0.28, 0.14, 0.2], head: [0.52, 0.34, 0.28], extras: (top, { long, high, mid }) => [...horns(0.27, 0.24)(top), ball(0.45, 0.24, 0.3, long * 0.24, mid + high * 0.45)] },
  deer: { leg: 0.72, body: [1.15, 0.45, 0.34], neck: [0.2, 0.45, 0.07], head: [0.34, 0.18, 0.15], extras: top => [...ears(0.14, 0.1, 0.1)(top), ...antlers(top)] },
  doe: { leg: 0.72, body: [1.15, 0.45, 0.34], neck: [0.2, 0.45, 0.07], head: [0.34, 0.18, 0.15], extras: ears(0.17, 0.11, 0.1) },
  goat: { leg: 0.42, body: [0.95, 0.5, 0.4], neck: [0.14, 0.24, 0.09], head: [0.3, 0.2, 0.16], extras: top => [...ears(0.12, 0.02, 0.12)(top), ...horns(0.07, 0.15)(top)] },
  dog: { leg: 0.38, body: [0.8, 0.32, 0.26], neck: [0.12, 0.16, 0.08], head: [0.32, 0.2, 0.18], extras: ears(0.13, 0.1, 0.07) },
  lion: { leg: 0.55, body: [1.6, 0.6, 0.48], neck: [0.1, 0.2, 0.18], head: [0.42, 0.36, 0.32], extras: ([x, y]) => [ball(0.42, 0.78, 0.7, x - 0.08, y - 0.03)] },
  tiger: { leg: 0.5, body: [1.7, 0.55, 0.46], neck: [0.12, 0.14, 0.17], head: [0.42, 0.34, 0.32], extras: ears(0.12, 0.17, 0.12) },
  boar: { leg: 0.35, body: [1.2, 0.6, 0.45], neck: [0.1, 0.02, 0.18], head: [0.5, 0.32, 0.28], extras: ears(0.16, 0.16, 0.1) },
  bear: { leg: 0.45, body: [1.5, 0.85, 0.7], neck: [0.1, 0.12, 0.24], head: [0.46, 0.4, 0.38], extras: ears(0.14, 0.2, 0.14) },
  rhino: { leg: 0.6, body: [2.4, 1.2, 1], neck: [0.15, -0.1, 0.32], head: [0.95, 0.5, 0.42], extras: ([x, y]) => [...ears(0.2, 0.26, 0.15)([x, y]), new THREE.ConeGeometry(0.09, 0.4, 6).rotateZ(-0.2).translate(x + 0.6, y + 0.35, 0)] },
  cat: { leg: 0.2, body: [0.5, 0.2, 0.16], neck: [0.05, 0.1, 0.05], head: [0.18, 0.16, 0.16], extras: (top, { long, mid }) => [...ears(0.08, 0.09, 0.05)(top), rod([-long * 0.48, mid, 0], [-long * 0.75, mid + 0.25, 0], 0.02)] },
  mouse: { leg: 0.05, body: [0.3, 0.16, 0.15], neck: [0.03, 0, 0.05], head: [0.16, 0.11, 0.1], extras: (top, { long, mid }) => [...ears(0.09, 0.06, 0.05)(top), rod([-long * 0.45, mid, 0], [-long * 1.1, 0.02, 0], 0.012, 0.004)] },
  camel: { leg: 1.15, body: [1.7, 0.75, 0.6], neck: [0.55, 0.7, 0.1], head: [0.48, 0.24, 0.2], extras: (top, { high, mid, deck }) => deck ? [] : [ball(0.7, 0.6, 0.4, -0.05, mid + high * 0.5)] },
};
const bird = ({ tail }) => [
  ...sides(z => [rod([0, 0, z * 0.07], [0, 0.3, z * 0.07], 0.018), rod([-0.02, 0.01, z * 0.07], [0.12, 0.01, z * 0.07], 0.015)]),
  ball(0.6, 0.34, 0.32, 0, 0.42), rod([0.2, 0.5, 0], [0.34, 0.85, 0], 0.08, 0.05), ball(0.16, 0.14, 0.13, 0.36, 0.89), rod([0.42, 0.88, 0], [0.54, 0.85, 0], 0.03, 0.006),
  tail ? ball(1.3, 0.16, 0.42, -0.8, 0.36) : ball(0.4, 0.1, 0.24, -0.38, 0.46),
];

const HERD = /\b(?:herds?|flocks?|groups?|pairs?|packs?|teams?)\b/i;

/** Several animals in one recorded box, as many as fit at their natural proportions. */
function herd(build, length, across) {
  return options => {
    const { dimensions: [width, height, depth], many } = options;
    const columns = many ? Math.max(1, Math.min(4, Math.round(width / (height * length)))) : 1, rows = many ? Math.max(1, Math.min(4, Math.round(depth / (height * across)))) : 1;
    if (columns * rows === 1) return build(options);
    return Array.from({ length: columns * rows }, (_, index) => {
      const pieces = build(options), bounds = new THREE.Box3();
      for (const piece of pieces) { piece.computeBoundingBox(); bounds.union(piece.boundingBox); }
      const size = bounds.getSize(new THREE.Vector3()), x = index % columns, z = Math.floor(index / columns), shift = (index * 7 % 5 - 2) * 0.03;
      return pieces.map(piece => piece.translate(((x - (columns - 1) / 2) * 1.12 + shift) * size.x, 0, (z - (rows - 1) / 2) * 1.5 * size.z));
    }).flat();
  };
}

const COPY = '(?: (?:statues?|sculptures?|figures?|carvings?))?';
const beast = (kind, words) => ({
  role: kind, name: new RegExp(`\\b(?:(?:${words})${COPY}|(?:${words}) (?:herds?|flocks?|packs?|pairs?|groups?|teams?)|(?:herds?|flocks?|packs?|pairs?|groups?|teams?) (?:of )?(?:\\w+ )?(?:${words}))$`, 'i'),
  whole: true, herd: true, use: true, flat: [0.25, 0.5], length: [0.6, 3], build: herd(options => animal(ANIMALS[kind], options), 1.4, 0.7),
});

/**
 * One row per category of object. `length` is the allowed longest horizontal side for a height of 1, `round` means as wide as deep,
 * `side` means that the front is a long side. `use` lets people sit or stand on it, and `flat` is the part of it that they can use.
 * `whole` reads the full name, for "heap of grain". `kinds` are further recorded kinds. `only` is for objects that people are on.
 */
const SHAPES = [
  { role: 'ship', name: ends('ships?|sail(?:ing )?boats?|sailing vessels?|galleys?|dhows?'), length: [0.5, 3], build: ship },
  { role: 'boat', name: ends('(?:\\w*boats?|canoes?|ferr(?:y|ies)|skiffs?|dingh(?:y|ies)|dugouts?|barges?)'), length: [2, 14], use: true, flat: [0.74, 0.6], build: boat },
  { role: 'raft', name: ends('rafts?'), length: [2, 40], use: true, build: raft },
  { role: 'chariot', name: ends('chariots?|carriages?'), length: [0.6, 4], use: true, flat: [0.3, 0.6], build: chariot },
  { role: 'flat-cart', name: ends('\\w*carts?|wagons?'), only: true, length: [0.6, 4], use: true, flat: [0.3, 0.6], build: openChariot },
  { role: 'palanquin', name: ends('palanquins?|sedan chairs?|(?:royal|covered|carrying) litters?'), length: [0.8, 4], use: true, flat: [0.4, 0.7], build: palanquin },
  { role: 'fire', name: ends('(?:camp|bon|cook(?:ing)? ?|open |burning )?fires?(?: pits?)?'), round: true, length: [0.5, 5], build: fire },
  { role: 'brazier', name: ends('braziers?|fire (?:bowls?|basins?)'), round: true, length: [0.4, 2.5], build: brazier },
  { role: 'torch', name: ends('torch(?:es)?'), round: true, length: [0, 0.5], build: torch },
  { role: 'stove', name: ends('stoves?|hearths?|cookers?'), length: [0.7, 4], side: true, build: stove },
  { role: 'well', name: ends('wells?'), round: true, length: [0.4, 3], build: well },
  { role: 'trough', name: ends('troughs?|mangers?'), length: [1, 9], build: trough },
  { role: 'woodpile', name: /\b(?:(?:fire)?wood|sticks?|faggots?|kindling|timber)\b.*\b(?:piles?|stacks?|heaps?|bundles?)$|\b(?:piles?|stacks?|heaps?|bundles?) (?:of )?(?:\w+ )?(?:(?:fire)?wood|sticks?|timber)$|\bfirewood$|\bpyres?$/i, whole: true, length: [0.7, 8], build: woodpile },
  { role: 'haystack', name: /\b(?:hay|straw)\b.*\b(?:piles?|stacks?|heaps?|ricks?|mounds?)$|\b(?:piles?|stacks?|heaps?) (?:of )?(?:hay|straw)$|\bhay(?:stacks?|ricks?)$/i, whole: true, round: true, length: [0.4, 3], build: haystack },
  { role: 'sack', name: ends('sacks?|(?:grain|rice|cloth|travel(?:ing)?|money|leather) bags?|bags?|(?:cloth|travel(?:ing)?|clothes) bundles?|bundles?'), round: true, length: [0.3, 2.5], build: sack },
  { role: 'bucket', name: ends('buckets?|pails?|tubs?|vats?'), round: true, length: [0.5, 4], build: bucket },
  { role: 'cauldron', name: ends('cauldrons?|kettles?|censers?|incense burners?|amphora[es]?|ewers?|(?:water|storage|clay|metal|bronze|brass) (?:vessels?|containers?)'), round: true, length: [0.3, 3], build: cauldron },
  { role: 'dish', name: ends('dish(?:es)?|plates?|platters?|round trays?'), round: true, length: [2, 20], build: dish },
  { role: 'mortar', name: ends('mortars?'), round: true, length: [0.2, 2.5], build: mortar },
  { role: 'quern', name: ends('querns?|millstones?|grindstones?|grinding (?:stones?|mills?)|hand ?mills?'), round: true, length: [0.6, 5], build: quern },
  { role: 'oil-lamp', name: ends('(?:oil|clay|butter|ghee) lamps?|diyas?'), length: [0.7, 4], build: oilLamp },
  { role: 'lantern', name: ends('lanterns?'), round: true, length: [0.2, 1.3], build: lantern },
  { role: 'chest', name: ends('chests?|coffers?|caskets?|coffins?|strongbox(?:es)?'), length: [0.8, 5], side: true, build: chest },
  { role: 'shelves', name: ends('shel(?:f|ves)|shelving|bookcases?|bookshelf|cupboards?|(?:storage|drying|display) racks?'), length: [0.2, 8], side: true, build: shelves },
  { role: 'ladder', name: ends('ladders?'), length: [0.03, 0.8], side: true, tilted: true, build: ladder },
  { role: 'fence', name: ends('fences?|fencing|hurdles?|paddock rails?'), length: [0.6, 60], side: true, build: fence },
  { role: 'signpost', name: ends('sign ?posts?|waymarkers?'), length: [0.1, 1.2], side: true, build: signpost },
  { role: 'banner', name: ends('banners?|flags?|pennants?|standards?'), not: /\b(?:hanging|wall|prayer|string)\b/i, length: [0.08, 0.8], side: true, build: banner },
  { role: 'curtain', name: ends('curtains?|drapes?|draper(?:y|ies)'), length: [0.15, 8], thin: true, side: true, build: curtain },
  { role: 'tent', name: ends('tents?'), length: [0.8, 4], build: tent },
  { role: 'drum', name: ends('drums?'), not: /\b(?:column|pillar|stone|dome)\b/i, length: [0.3, 3], build: drum },
  { role: 'bell', name: ends('bells?'), round: true, length: [0.4, 1.5], build: bell },
  { role: 'gong', name: ends('gongs?'), length: [0.3, 2], side: true, build: gong },
  { role: 'plough', name: ends('plou?ghs?|plows?'), length: [1, 5], build: plough },
  { role: 'torana', name: ends('toranas?|(?:ceremonial|stupa|temple) (?:gateways?|archways?)'), length: [0.4, 2.5], side: true, build: torana },
  { role: 'stupa', name: ends('stupas?|pagodas?|cet(?:iya|i)s?|chedis?|dagobas?'), round: true, length: [0.3, 2.5], kinds: ['wall'], core: true, build: stupa },
  beast('elephant', 'elephants?'), beast('horse', 'horses?|stallions?|mares?|pon(?:y|ies)|mules?|donkeys?'), beast('ox', 'ox(?:en)?|bulls?|bullocks?|cows?|buffalo(?:es)?|cattle|cal(?:f|ves)'),
  beast('deer', 'stags?|antlered deers?|bucks?'), beast('doe', 'deers?|does?|fawns?|antelopes?|gazelles?'), beast('goat', 'goats?|sheep|rams?|ewes?|lambs?'), beast('dog', 'dogs?|hounds?|pupp(?:y|ies)|jackals?|wol(?:f|ves)|fox(?:es)?'),
  beast('boar', 'boars?|pigs?|sows?|hogs?|piglets?'), beast('bear', 'bears?'), beast('rhino', 'rhino(?:ceros(?:es)?)?s?'), beast('cat', 'cats?|kittens?|mongooses?'), beast('mouse', 'mouse|mice|rats?'),
  beast('lion', 'lions?'), beast('tiger', 'tigers?|lioness(?:es)?|leopards?|panthers?'), beast('camel', 'camels?'),
  { role: 'bird', name: ends(`(?:peacocks?|peahens?|swans?|geese|goose|ducks?|hens?|roosters?|cockerels?|chickens?|herons?|storks?|cranes?|parrots?|mynahs?|eagles?|hawks?|falcons?|vultures?|crows?|ravens?|owls?|pigeons?|doves?|sparrows?|quails?|partridges?|birds?)${COPY}`), length: [0.5, 4], herd: true, build: herd(bird, 1.3, 0.6) },
  ...PERIOD_SHAPES,
  { role: 'statue', name: ends('statues?|idols?|(?:buddha|deity|god|goddess) (?:images?|figures?|sculptures?)'), length: [0.15, 1.6], side: true, build: statue },
];

/** The category of an object that has a form of its own here, or null. */
export function objectShape(part) {
  const [width, height, depth] = part.dimensions, long = Math.max(width, depth), thin = Math.min(width, depth);
  if (!['box', 'cylinder', 'mass'].includes(part.shape) || (part.shape === 'cylinder' && long > thin * 1.5)) return null;
  const phrase = nounPhrase(part.name), full = part.name.trim(), subject = subjectOf(part.name), used = ['sit', 'stand'].includes(part.usable);
  const tilted = Boolean(part.pitchDeg || part.rollDeg);
  const [, middle, longest] = [...part.dimensions].sort((a, b) => a - b);
  return SHAPES.find(shape => {
    if (!(shape.name.test(phrase) || (shape.whole && shape.name.test(full))) || shape.not?.test(subject)) return false;
    if (part.kind !== 'prop' && !(shape.use && used && ['platform', 'seat'].includes(part.kind)) && !shape.kinds?.includes(part.kind)) return false;
    if (shape.only && !used) return false;
    if ((used && !shape.use) || (tilted && !shape.tilted && !shape.pole)) return false;
    if (shape.pole) return longest >= middle * (shape.least ?? 2.5);
    if (shape.herd && HERD.test(full)) return height <= long * 2;
    return (!shape.round || long <= thin * 1.5) && (!shape.thin || thin <= 0.6) && height <= (shape.most ?? Infinity) && height >= (shape.tallest ?? 0) &&
      long >= height * shape.length[0] && long <= height * shape.length[1];
  }) ?? null;
}

/** Quarter turns keep the form along the box. The one nearest to the recorded front wins, else the one that faces the location image's camera. */
function turnOf(part, side) {
  const [width, , depth] = part.dimensions, wide = width >= depth, free = Math.max(width, depth) <= Math.min(width, depth) * 1.2;
  const base = side ? 0 : 90, turns = free ? [0, 90, 180, -90] : wide ? [0, 180] : [90, -90];
  const front = part.frontDeg != null ? part.frontDeg - (part.yawDeg ?? 0) : free || Boolean(side) === wide ? 0 : 90;
  const fit = turn => Math.cos((base + turn - front) * Math.PI / 180);
  return turns.reduce((best, turn) => fit(turn) > fit(best) + 1e-6 ? turn : best);
}

/** Pieces of the form, filling the recorded box exactly. */
function objectPieces(part, shape) {
  const [width, height, depth] = part.dimensions, name = part.name, long = Math.max(width, depth), lies = Boolean(shape.pole) && long > height;
  const turn = turnOf(part, shape.side || (shape.pole && !lies));
  const dimensions = turn % 180 ? [depth, height, width] : [width, height, depth];
  const pieces = shape.build({
    dimensions, name, many: HERD.test(name), round: long <= Math.min(width, depth) * 1.2, deck: ['sit', 'stand'].includes(part.usable), tall: height > long * 0.95, seated: height < long * 2.2,
    lying: shape.role === 'drum' ? long > height * 1.15 : /\b(?:resting|lying|sleeping|reclining|recumbent|kneeling|seated|sitting)\b/i.test(name), tail: /\bpeacock/i.test(name),
  });
  const bounds = new THREE.Box3();
  for (const piece of pieces) {
    if (lies) piece.rotateY(Math.PI / 2).rotateZ(-Math.PI / 2);
    piece.rotateY(turn * Math.PI / 180).computeBoundingBox();
    bounds.union(piece.boundingBox);
  }
  const size = bounds.getSize(new THREE.Vector3()), center = bounds.getCenter(new THREE.Vector3());
  for (const piece of pieces) piece.translate(-center.x, -center.y, -center.z).scale(width / size.x, height / size.y, depth / size.z);
  return pieces;
}

/** Geometries of an object's form. What people stand on and what a camera must stay out of keep a box, which those checks look for. */
export function objectGeometry(part, shape, merge) {
  const pieces = objectPieces(part, shape), [width, height, depth] = part.dimensions;
  if (shape.core) return [pieces[0], merge(pieces.slice(1))];
  if (part.kind !== 'platform') return [merge(pieces)];
  const gap = Math.min(0.01, height * 0.05), [along, across] = shape.flat ?? [0.98, 0.98], inside = width >= depth ? [along, across] : [across, along];
  return [new THREE.BoxGeometry(width * inside[0], gap * 2, depth * inside[1]).translate(0, height / 2 - gap, 0), merge(pieces).scale(1, 1 - gap / height, 1).translate(0, -gap / 2, 0)];
}
