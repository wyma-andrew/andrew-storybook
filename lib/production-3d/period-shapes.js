import * as THREE from 'three';
import { FLAME, ball, block, ends, rod, sheet, sides, turned } from './form-tools.js';

// Objects of an ancient Indian story, built like the rows in `object-shapes.js`. A `pole` stands on its end, and is laid down for a box that lies.
const ring = (radius, tube, x = 0, y = 0, z = 0) => new THREE.TorusGeometry(radius, tube, 6, 18).translate(x, y, z);
const disc = (radius, depth, x = 0, y = 0, z = 0) => new THREE.CylinderGeometry(radius, radius, depth, 18).rotateX(Math.PI / 2).translate(x, y, z);
const around = (count, build) => Array.from({ length: count }, (_, index) => build(index * Math.PI * 2 / count, index)).flat();
const heap = (rows, size, build) => Array.from({ length: rows }, (_, row) => around(Math.max(1, (rows - row - 1) * 5), angle => {
  const out = (rows - row - 1) * size * 0.85;
  return build(Math.cos(angle) * out, size * (0.5 + row * 0.75), Math.sin(angle) * out);
})).flat();

const handle = (length, radius = 0.025) => rod([0, 0, 0], [0, length, 0], radius);
const sword = () => [handle(0.2, 0.02), block(0.2, 0.03, 0.05, 0, 0.2), sheet([[-0.035, 0.22], [0.035, 0.22], [0.04, 0.8], [0, 1], [-0.035, 0.8]], 0.015)];
const spear = ({ name }) => /trident/i.test(name) ? [handle(1.7), block(0.36, 0.04, 0.04, 0, 1.7), ...[-0.16, 0, 0.16].map(x => rod([x, 1.7, 0], [x, 2.05, 0], 0.025, 0.004))] : [handle(1.8), sheet([[-0.02, 1.78], [-0.07, 1.9], [0, 2.15], [0.07, 1.9], [0.02, 1.78]], 0.02)];
const staff = () => [handle(1.6), ring(0.1, 0.02, 0, 1.7)];
const bow = () => [new THREE.TorusGeometry(0.75, 0.025, 6, 18, Math.PI * 0.8).rotateZ(Math.PI * 0.6), rod([-0.23, -0.71, 0], [-0.23, 0.71, 0], 0.006)];
const arrow = () => [handle(0.8, 0.01), new THREE.ConeGeometry(0.03, 0.09, 4).translate(0, 0.84, 0), block(0.08, 0.14, 0.006, 0, 0.02), block(0.006, 0.14, 0.08, 0, 0.02)];
const axe = () => [handle(0.9), sheet([[0, 0.72], [0.22, 0.64], [0.26, 0.78], [0.22, 0.92], [0, 0.84]], 0.05)];
const hammer = () => [handle(0.8), block(0.3, 0.16, 0.16, 0, 0.76)];
const club = () => [turned([[0, 0], [0.03, 0], [0.035, 0.35], [0.1, 0.65], [0.11, 0.85], [0, 0.95]])];
const hoe = () => [handle(1.3), sheet([[0, 1.3], [0.3, 1.16], [0.28, 1.1], [0, 1.22]], 0.2)];
const spade = () => [handle(1.1), block(0.18, 0.03, 0.03), sheet([[-0.13, 1.05], [0.13, 1.05], [0.13, 1.3], [0, 1.42], [-0.13, 1.3]], 0.03)];
const rake = () => [handle(1.4), block(0.5, 0.05, 0.05, 0, 1.38), ...[-0.22, -0.11, 0, 0.11, 0.22].map(x => block(0.025, 0.18, 0.025, x, 1.4))];
const sickle = () => [handle(0.22, 0.03), new THREE.TorusGeometry(0.22, 0.022, 4, 14, Math.PI * 1.2).rotateZ(-Math.PI / 2).scale(1, 1, 0.5).translate(0, 0.44, 0)];
const broom = () => [handle(1.1, 0.02), turned([[0, 1.05], [0.05, 1.05], [0.16, 1.55], [0, 1.55]], 0, 0, 0, 9)];
const oar = () => [handle(1.6), sheet([[-0.03, 1.55], [-0.1, 1.75], [-0.1, 2.1], [0, 2.18], [0.1, 2.1], [0.1, 1.75], [0.03, 1.55]], 0.03)];
const flute = () => [handle(0.7, 0.02), ...[0.3, 0.38, 0.46, 0.54].map(y => ball(0.02, 0.02, 0.03, 0, y, 0.015))];
const fan = () => [handle(0.45, 0.015), sheet(Array.from({ length: 16 }, (_, index) => { const angle = index * Math.PI / 8; return [Math.cos(angle) * 0.2, 0.62 + Math.sin(angle) * 0.24]; }), 0.015)];
const whisk = () => [handle(0.3, 0.02), turned([[0, 0.28], [0.04, 0.3], [0.1, 0.6], [0.06, 0.85], [0, 0.88]], 0, 0, 0, 9)];
const lute = () => [turned([[0, 0], [0.14, 0.05], [0.2, 0.2], [0.15, 0.36], [0.04, 0.46], [0, 0.46]]).scale(1, 1, 0.55), rod([0, 0.4, 0], [0, 1.15, 0], 0.03), block(0.2, 0.03, 0.03, 0, 1.03), block(0.2, 0.03, 0.03, 0, 1.11)];
const candle = () => [turned([[0, 0], [0.1, 0], [0.1, 0.03], [0.05, 0.05], [0.05, 0.5], [0, 0.5]]), turned(FLAME.map(([x, y]) => [x * 0.25, y * 0.25]), 0, 0.5, 0, 6)];
const incense = () => [turned([[0, 0], [0.1, 0], [0.12, 0.12], [0, 0.12]]), ...[-0.05, 0, 0.05].map(x => rod([x * 0.5, 0.1, 0], [x * 1.6, 0.55, x * 0.4], 0.008))];

const harp = () => [new THREE.TorusGeometry(0.6, 0.05, 6, 16, Math.PI * 0.75).rotateZ(Math.PI * 0.5).translate(0.2, 0.7, 0), rod([-0.25, 0.26, 0], [0.6, 0.26, 0], 0.11, 0.07), ...[0, 1, 2, 3, 4].map(index => rod([-0.15 + index * 0.13, 0.3, 0], [-0.3 + index * 0.1, 0.95 + index * 0.08, 0], 0.006))];
const conch = () => [turned([[0, 0], [0.05, 0.05], [0.2, 0.3], [0.17, 0.36], [0.21, 0.42], [0.13, 0.5], [0.14, 0.54], [0.06, 0.62], [0, 0.7]]).rotateZ(Math.PI / 2)];
const cymbals = () => [-0.3, 0.3].map(x => turned([[0, 0], [0.28, 0], [0.12, 0.04], [0.09, 0.12], [0, 0.14]], x));
const shield = () => [turned([[0, -0.05], [0.52, -0.05], [0.5, 0], [0.16, 0.07], [0.12, 0.12], [0, 0.14]], 0, 0, 0, 20).rotateX(Math.PI / 2)];
const quiver = () => [turned([[0, 0], [0.09, 0], [0.12, 0.6], [0, 0.6]]), ...around(5, angle => [rod([Math.cos(angle) * 0.05, 0.5, Math.sin(angle) * 0.05], [Math.cos(angle) * 0.07, 0.85, Math.sin(angle) * 0.07], 0.008), block(0.05, 0.1, 0.01, Math.cos(angle) * 0.07, 0.76, Math.sin(angle) * 0.07)])];
const helmet = () => [turned([[0, 0], [0.24, 0], [0.24, 0.05], [0.2, 0.08], [0.19, 0.2], [0.1, 0.32], [0.03, 0.36], [0.02, 0.48], [0, 0.5]])];
const weaponRack = () => [...sides(x => [block(0.08, 1.1, 0.08, x * 0.7), block(0.1, 0.06, 0.5, x * 0.7)]), block(1.5, 0.07, 0.08, 0, 1), block(1.5, 0.07, 0.08, 0, 0.3), ...[-0.5, -0.17, 0.17, 0.5].flatMap(x => spear({ name: '' }).map(piece => piece.translate(x, 0, 0.08)))];

const loom = () => [...sides(x => sides(z => [block(0.08, 1.4, 0.08, x * 0.6, 0, z * 0.5)])), ...sides(z => [block(1.28, 0.08, 0.08, 0, 1.3, z * 0.5), rod([-0.6, 0.7, z * 0.5], [0.6, 0.7, z * 0.5], 0.06)]), ...sides(x => [block(0.08, 0.08, 1.08, x * 0.6, 1.3)]), block(1, 0.02, 1, 0, 0.72), block(1.1, 0.4, 0.04, 0, 0.75), block(1.1, 0.06, 0.25, 0, 0.4, 0.75)];
const spinningWheel = () => [block(1.1, 0.08, 0.2, 0, 0.1), ...sides(x => [block(0.1, 0.1, 0.4, x * 0.45)]), ...sides(z => [block(0.06, 0.5, 0.04, 0.25, 0.15, z * 0.07)]), ring(0.38, 0.025, 0.25, 0.6), ...[0, 1, 2, 3].map(index => new THREE.BoxGeometry(0.72, 0.03, 0.02).rotateZ(index * Math.PI / 4).translate(0.25, 0.6, 0)), block(0.05, 0.35, 0.05, -0.4, 0.15), rod([-0.4, 0.45, -0.15], [-0.4, 0.45, 0.15], 0.03, 0.01)];
const potterWheel = () => [turned([[0, 0], [0.12, 0], [0.08, 0.2], [0.5, 0.2], [0.5, 0.3], [0, 0.3]], 0, 0, 0, 20), turned([[0, 0.3], [0.1, 0.3], [0.18, 0.42], [0.1, 0.56], [0.13, 0.62], [0, 0.56]])];
const anvil = () => [block(0.4, 0.35, 0.4), sheet([[-0.15, 0.35], [0.15, 0.35], [0.1, 0.48], [0.25, 0.55], [0.25, 0.65], [-0.45, 0.65], [-0.2, 0.53], [-0.1, 0.48]], 0.2)];
const yoke = () => [rod([-0.9, 0.3, 0], [0.9, 0.3, 0], 0.06), ...[-0.65, -0.3, 0.3, 0.65].map(x => rod([x, 0, 0], [x, 0.42, 0], 0.025))];
const carryingPole = () => [rod([-0.8, 1, 0], [0.8, 1, 0], 0.03), ...sides(x => [turned([[0, 0], [0.2, 0], [0.28, 0.25], [0.22, 0.25], [0, 0.1]], x * 0.7), ...sides(z => [rod([x * 0.7, 0.24, z * 0.22], [x * 0.7, 1, 0], 0.01)])])];
const cage = ({ round }) => round ? [turned([[0, 0], [0.4, 0], [0.4, 0.05], [0, 0.05]]), ...around(14, angle => [rod([Math.cos(angle) * 0.38, 0, Math.sin(angle) * 0.38], [Math.cos(angle) * 0.38, 0.6, Math.sin(angle) * 0.38], 0.014), rod([Math.cos(angle) * 0.38, 0.6, Math.sin(angle) * 0.38], [0, 0.85, 0], 0.014)]), ring(0.06, 0.015, 0, 0.9)]
  : [block(1.2, 0.06, 0.8), block(1.2, 0.06, 0.8, 0, 0.84), ...Array.from({ length: 9 }, (_, index) => sides(z => [block(0.03, 0.9, 0.03, (index / 8 - 0.5) * 1.15, 0, z * 0.38)])).flat(), ...Array.from({ length: 5 }, (_, index) => sides(x => [block(0.03, 0.9, 0.03, x * 0.58, 0, (index / 4 - 0.5) * 0.74)])).flat()];
const net = () => [...sides(x => [rod([x, 0, 0], [x, 1.5, 0], 0.03)]), ...Array.from({ length: 12 }, (_, index) => block(0.014, 1.25, 0.014, (index + 1) / 6.5 - 1, 0.2)), ...Array.from({ length: 8 }, (_, index) => block(2, 0.014, 0.014, 0, 0.2 + index * 0.178))];
const coil = () => [0, 1, 2, 3].map(index => new THREE.TorusGeometry(0.3 - index % 2 * 0.03, 0.045, 6, 18).rotateX(Math.PI / 2).translate(0, 0.045 + index * 0.075, 0));
const scales = () => [turned([[0, 0], [0.2, 0], [0.2, 0.04], [0.03, 0.08], [0.03, 0.9], [0, 0.92]]), block(0.9, 0.03, 0.03, 0, 0.84), ...sides(x => [turned([[0, 0.3], [0.08, 0.3], [0.17, 0.37], [0, 0.34]], x * 0.43), ...sides(z => [rod([x * 0.43, 0.36, z * 0.14], [x * 0.43, 0.85, 0], 0.007)])])];
const mirror = () => [turned([[0, 0], [0.18, 0], [0.18, 0.04], [0.03, 0.08], [0.03, 0.35], [0, 0.35]]), disc(0.3, 0.03, 0, 0.64), ring(0.3, 0.03, 0, 0.64)];
const anchor = () => [rod([0, 0.08, 0], [0, 1, 0], 0.04), ring(0.09, 0.025, 0, 1.08), rod([-0.25, 0.88, 0], [0.25, 0.88, 0], 0.03), new THREE.TorusGeometry(0.42, 0.045, 6, 14, Math.PI * 0.8).rotateZ(Math.PI * 1.1).translate(0, 0.46, 0)];

const throne = () => [block(1, 0.12, 0.9), block(0.9, 0.38, 0.8, 0, 0.1), block(1, 0.08, 0.85, 0, 0.45), sheet([[-0.48, 0.5], [0.48, 0.5], [0.48, 1.25], [0.28, 1.45], [0, 1.65], [-0.28, 1.45], [-0.48, 1.25]], 0.1, -0.42), ...sides(x => [block(0.1, 0.06, 0.7, x * 0.45, 0.78), block(0.1, 0.3, 0.1, x * 0.45, 0.5, 0.28), ball(0.14, 0.14, 0.14, x * 0.45, 0.84, 0.33)])];
const altar = () => [block(1.2, 0.12, 0.7), block(1.08, 0.1, 0.6, 0, 0.12), block(0.98, 0.5, 0.5, 0, 0.2), block(1.08, 0.08, 0.6, 0, 0.68), block(1.2, 0.1, 0.7, 0, 0.75)];
const shrine = () => [block(1, 0.15, 0.8), ...sides(x => sides(z => [block(0.08, 0.7, 0.08, x * 0.38, 0.15, z * 0.28)])), block(0.76, 0.7, 0.05, 0, 0.15, -0.28), ...sides(x => [block(0.05, 0.7, 0.56, x * 0.38, 0.15)]), new THREE.CylinderGeometry(0.16, Math.SQRT1_2, 0.35, 4).rotateY(Math.PI / 4).scale(1, 1, 0.85).translate(0, 1.02, 0), new THREE.ConeGeometry(0.1, 0.35, 8).translate(0, 1.35, 0)];
const pavilion = () => [block(3, 0.25, 3), ...sides(x => sides(z => [rod([x * 1.25, 0.25, z * 1.25], [x * 1.25, 2.3, z * 1.25], 0.1)])), block(2.8, 0.15, 2.8, 0, 2.25), new THREE.ConeGeometry(Math.SQRT1_2, 1.1, 4).rotateY(Math.PI / 4).scale(3.4, 1, 3.4).translate(0, 2.9, 0)];
const gate = ({ dimensions: [width, height, depth] }) => {
  const post = Math.min(0.3, width * 0.1, height * 0.15), leaf = (width - post * 2) / 2, bars = Math.max(3, Math.min(9, Math.round(leaf / 0.25)));
  return [...sides(x => [block(post, height, depth, x * (width - post) / 2)]), ...sides(x => [...Array.from({ length: bars }, (_, index) => block(leaf / bars * 0.8, height * 0.82, depth * 0.3, x * (index + 0.5) * leaf / bars, height * 0.04)), ...[0.15, 0.7].map(y => block(leaf * 0.97, height * 0.07, depth * 0.5, x * leaf / 2, height * y))])];
};
const bridge = ({ dimensions: [width, height, depth] }) => {
  const deck = Math.min(0.25, height * 0.4), bays = Math.max(1, Math.min(12, Math.round(width / 2.5)));
  return [block(width, deck, depth, 0, height - deck), ...Array.from({ length: bays + 1 }, (_, index) => sides(z => [block(0.22, height, 0.22, (index / bays - 0.5) * (width - 0.22), 0, z * (depth - 0.22) / 2)])).flat(), ...sides(z => [block(width, deck * 0.5, 0.1, 0, (height - deck) * 0.5, z * (depth - 0.22) / 2)])];
};
const pillarWithCapital = ({ name }) => [
  turned([[0, 0], [0.5, 0], [0.5, 0.2], [0.3, 0.2], [0.24, 4.6], [0.4, 4.8], [0.42, 5], [0.26, 5.15], [0.42, 5.25], [0.42, 5.45], [0, 5.45]]),
  ...(/wheel|chakra/i.test(name) ? wheelOfLaw().map(piece => piece.translate(0, 5.4, 0)) : sides(x => [ball(0.45, 0.7, 0.4, x * 0.15, 5.8), ball(0.36, 0.42, 0.42, x * 0.25, 6.2), ...sides(z => [rod([x * 0.3, 5.45, z * 0.1], [x * 0.25, 5.9, z * 0.1], 0.06)])])),
];
const wheelOfLaw = () => [ring(0.5, 0.06, 0, 0.62), disc(0.13, 0.12, 0, 0.62), ...[0, 1, 2, 3].map(index => new THREE.BoxGeometry(0.98, 0.05, 0.04).rotateZ(index * Math.PI / 4).translate(0, 0.62, 0)), block(0.5, 0.1, 0.25)];
const fountain = () => [turned([[0, 0], [0.9, 0], [1, 0.4], [0.9, 0.4], [0.82, 0.15], [0.12, 0.15], [0.1, 0.8], [0.5, 0.95], [0.45, 1], [0.08, 0.92], [0.06, 1.3], [0, 1.35]], 0, 0, 0, 20)];
const gravestone = () => [block(0.9, 0.15, 0.4), sheet([[-0.35, 0.15], [0.35, 0.15], [0.35, 0.85], [0.25, 1.05], [0, 1.15], [-0.25, 1.05], [-0.35, 0.85]], 0.16)];
const scaffold = () => [...sides(z => [-1, 0, 1].map(x => rod([x, 0, z * 0.4], [x, 2.6, z * 0.4], 0.04))), ...[0.9, 1.8].flatMap(y => [block(2.1, 0.05, 0.85, 0, y), ...sides(z => [rod([-1.05, y + 0.45, z * 0.4], [1.05, y + 0.45, z * 0.4], 0.03)])])];

const LOTUS = (x, y, z, size) => around(8, angle => [0.35, 0.62].map((lean, index) => ball(0.3, 0.6, 0.12, 0, 0.3).rotateZ(-lean * (index + 1) * 0.7).rotateY(angle + index * 0.39).scale(size, size, size).translate(x, y, z)));
const lotus = () => [...LOTUS(0, 0.1, 0, 1), turned([[0, 0.1], [0.12, 0.15], [0.18, 0.4], [0, 0.42]])];
const flowers = () => [turned([[0, 0], [0.16, 0], [0.24, 0.2], [0.14, 0.42], [0.18, 0.5], [0, 0.45]]), ...around(7, (angle, index) => { const tip = [Math.cos(angle) * 0.25, 0.85 + index % 3 * 0.1, Math.sin(angle) * 0.25]; return [rod([0, 0.45, 0], tip, 0.012), ball(0.17, 0.14, 0.17, ...tip)]; }), ball(0.2, 0.18, 0.2, 0, 1.1)];
const garland = () => around(20, angle => [ball(0.16, 0.14, 0.16, Math.cos(angle) * 0.5, 0.07, Math.sin(angle) * 0.5)]);
const fruit = () => [turned([[0, 0], [0.4, 0], [0.6, 0.12], [0.55, 0.13], [0, 0.06]], 0, 0, 0, 18), ...heap(3, 0.24, (x, y, z) => [ball(0.25, 0.24, 0.25, x * 0.85, y + 0.04, z * 0.85)])];
const mound = () => [turned([[0, 0], [1, 0], [0.8, 0.16], [0.45, 0.42], [0.15, 0.62], [0, 0.66]], 0, 0, 0, 13)];
const bananas = () => [rod([0, 0.5, 0], [0, 0.8, 0], 0.04), ...[0, 1, 2].flatMap(row => around(8, angle => [rod([Math.cos(angle) * 0.05, 0.62 - row * 0.17, Math.sin(angle) * 0.05], [Math.cos(angle) * 0.27, 0.5 - row * 0.17, Math.sin(angle) * 0.27], 0.035), rod([Math.cos(angle) * 0.27, 0.5 - row * 0.17, Math.sin(angle) * 0.27], [Math.cos(angle) * 0.3, 0.66 - row * 0.17, Math.sin(angle) * 0.3], 0.035, 0.015)]))];
const gourd = () => [turned([[0, 0], [0.28, 0.03], [0.36, 0.2], [0.26, 0.42], [0.12, 0.52], [0.15, 0.66], [0.06, 0.78], [0.03, 0.9], [0, 0.9]])];
const sheaf = () => [turned([[0, 0], [0.26, 0], [0.12, 0.5], [0.14, 0.56], [0.12, 0.62], [0.34, 1.1], [0, 1.2]], 0, 0, 0, 10)];
const beehive = () => [turned([[0, 0], [0.3, 0], [0.36, 0.1], [0.3, 0.14], [0.36, 0.26], [0.3, 0.3], [0.33, 0.42], [0.26, 0.46], [0.26, 0.56], [0.14, 0.66], [0, 0.7]])];
const nest = () => [turned([[0, 0], [0.3, 0], [0.45, 0.16], [0.42, 0.22], [0.34, 0.2], [0.2, 0.08], [0, 0.07]], 0, 0, 0, 11), ...around(3, angle => [ball(0.14, 0.18, 0.14, Math.cos(angle) * 0.1, 0.15, Math.sin(angle) * 0.1)])];

const cup = () => [turned([[0, 0], [0.16, 0], [0.15, 0.03], [0.04, 0.08], [0.04, 0.2], [0.16, 0.28], [0.2, 0.5], [0.17, 0.5], [0.12, 0.32], [0, 0.28]])];
const bottle = () => [turned([[0, 0], [0.17, 0], [0.2, 0.1], [0.2, 0.32], [0.07, 0.48], [0.06, 0.66], [0.09, 0.7], [0, 0.7]])];
const ladle = () => [ball(0.24, 0.14, 0.24, 0, 0.07), rod([0.08, 0.1, 0], [0.85, 0.3, 0], 0.025)];
const folded = () => [0, 1, 2, 3].flatMap(index => [block(0.96 - index % 2 * 0.05, 0.08, 0.66, 0, index * 0.095), rod([-0.48 + index % 2 * 0.02, 0.04 + index * 0.095, -0.33], [-0.48 + index % 2 * 0.02, 0.04 + index * 0.095, 0.33], 0.045)]);
const roll = () => [rod([-0.6, 0.18, 0], [0.6, 0.18, 0], 0.18), ...sides(x => [ring(0.185, 0.02).rotateY(Math.PI / 2).translate(x * 0.35, 0.18, 0), ring(0.1, 0.02).rotateY(Math.PI / 2).translate(x * 0.6, 0.18, 0)])];
const pillow = () => [new THREE.SphereGeometry(0.5, 14, 10).scale(1, 0.5, 0.7).translate(0, 0.25, 0), block(0.66, 0.26, 0.44, 0, 0.12)];
const scroll = () => [...sides(x => [rod([x * 0.4, 0.07, -0.35], [x * 0.4, 0.07, 0.35], 0.07), rod([x * 0.4, 0.07, -0.42], [x * 0.4, 0.07, 0.42], 0.025)]), block(0.8, 0.02, 0.62, 0, 0.03)];
const books = () => [0, 1, 2].flatMap(index => [block(0.9 - index * 0.05, 0.03, 0.26, 0, index * 0.14), block(0.86 - index * 0.05, 0.07, 0.23, 0, 0.03 + index * 0.14), block(0.9 - index * 0.05, 0.03, 0.26, 0, 0.1 + index * 0.14), ...[-0.25, 0.25].map(x => block(0.03, 0.14, 0.28, x, index * 0.14))]);
const cloth = () => [rod([-0.55, 2, 0], [0.55, 2, 0], 0.025), sheet([[-0.5, 2], [0.5, 2], [0.5, 0.25], [0, 0], [-0.5, 0.25]], 0.03)];
const washing = () => [...sides(x => [rod([x * 1.5, 0, 0], [x * 1.5, 1.9, 0], 0.04)]), rod([-1.5, 1.8, 0], [1.5, 1.8, 0], 0.012), ...[-0.9, 0, 0.9].map((x, index) => block(0.7, 0.9 + index % 2 * 0.3, 0.025, x, 0.9 - index % 2 * 0.3))];
const bunting = () => [rod([-1.5, 0.5, 0], [1.5, 0.5, 0], 0.012), ...Array.from({ length: 10 }, (_, index) => sheet([[-0.12, 0.5], [0.12, 0.5], [0.12, 0.12], [0, 0], [-0.12, 0.12]], 0.015).translate((index - 4.5) * 0.31, 0, 0))];
const cradle = () => [block(0.9, 0.05, 0.45, 0, 0.2), ...sides(z => [block(0.9, 0.3, 0.04, 0, 0.2, z * 0.23)]), ...sides(x => [sheet([[-0.24, 0.2], [0.24, 0.2], [0.24, 0.6], [0, 0.75], [-0.24, 0.6]], 0.04).rotateY(Math.PI / 2).translate(x * 0.44, 0, 0), new THREE.TorusGeometry(0.5, 0.03, 5, 10, Math.PI * 0.4).rotateZ(Math.PI * 1.3).rotateY(Math.PI / 2).translate(x * 0.38, 0.53, 0)])];
const swing = () => [...sides(x => sides(z => [rod([x * 0.9, 0, z * 0.5], [x * 0.9, 2.2, 0], 0.05)])), rod([-1, 2.2, 0], [1, 2.2, 0], 0.06), block(0.9, 0.06, 0.4, 0, 0.6), ...sides(x => [rod([x * 0.4, 0.62, 0], [x * 0.4, 2.2, 0], 0.015)])];
const bier = () => [...sides(z => [rod([-1.3, 0.35, z * 0.3], [1.3, 0.35, z * 0.3], 0.045)]), ...Array.from({ length: 7 }, (_, index) => block(0.07, 0.04, 0.6, (index - 3) * 0.28, 0.36)), ...sides(x => sides(z => [block(0.06, 0.35, 0.06, x * 0.85, 0, z * 0.3)]))];
const shroud = () => [ball(1.1, 0.3, 0.46, 0.1, 0.15), ball(1, 0.22, 0.34, -0.45, 0.12), ball(0.3, 0.27, 0.28, 0.72, 0.15), ball(0.16, 0.3, 0.3, -0.9, 0.17), ...[-0.5, 0, 0.45].map(x => ring(0.17, 0.02).scale(1.3, 0.9, 1).rotateY(Math.PI / 2).translate(x, 0.15, 0))];
const skull = () => [ball(0.42, 0.36, 0.34, -0.04, 0.3), ball(0.24, 0.24, 0.24, 0.08, 0.17), block(0.12, 0.08, 0.15, 0.11, 0.04)];
const bones = () => [0, 0.9, 2, 2.6].flatMap((angle, index) => { const x = Math.cos(angle) * 0.4, z = Math.sin(angle) * 0.4, y = 0.06 + index * 0.05; return [rod([-x, y, -z], [x, y, z], 0.03), ...sides(end => [ball(0.12, 0.1, 0.12, end * x, y, end * z)])]; });
const bricks = () => [0, 1, 2, 3].flatMap(row => Array.from({ length: 4 }, (_, index) => sides(z => [block(0.23, 0.095, 0.23, (index - 1.5) * 0.25 + (row % 2 ? 0.03 : -0.03), row * 0.1, z * 0.125)])).flat());
const jewel = () => [turned([[0, 0], [0.3, 0.28], [0.2, 0.42], [0, 0.42]], 0, 0, 0, 8)];
const toyBall = () => [ball(1, 1, 1, 0, 0.5)];
const coins = () => [...heap(3, 0.16, (x, y, z) => [turned([[0, 0], [0.09, 0], [0.09, 0.03], [0, 0.03]], x, y * 0.6, z, 9)]), turned([[0, 0], [0.34, 0], [0.18, 0.14], [0, 0.22]], 0, 0, 0, 11)];

const snake = ({ name }) => {
  const hood = /cobra|naga/i.test(name);
  const coiled = [0, 1, 2].map(index => new THREE.TorusGeometry(0.42 - index * 0.1, 0.085, 6, 18).rotateX(Math.PI / 2).translate(0, 0.085 + index * 0.13, 0));
  return [...coiled, rod([0.15, 0.4, 0], [0.05, 0.95, 0], 0.08, 0.06), ...(hood ? [ball(0.14, 0.5, 0.42, 0.06, 0.98)] : []), ball(0.28, 0.14, 0.16, 0.16, 1.1)];
};
const crawlingSnake = () => Array.from({ length: 14 }, (_, index) => { const point = at => [(at / 14 - 0.5) * 2, 0.07, Math.sin(at * 0.9) * 0.2]; return rod(point(index), point(index + 1), 0.03 + 0.045 * Math.sin((index + 1) / 16 * Math.PI), 0.03 + 0.045 * Math.sin((index + 2) / 16 * Math.PI)); }).concat(ball(0.2, 0.11, 0.14, 1.05, 0.08, 0));
const turtle = () => [ball(0.9, 0.55, 0.75, 0, 0.25), ball(0.3, 0.2, 0.2, 0.55, 0.25), ...sides(x => sides(z => [ball(0.28, 0.16, 0.22, x * 0.3, 0.08, z * 0.34)])), rod([-0.4, 0.15, 0], [-0.56, 0.08, 0], 0.05, 0.01)];
const crocodile = () => [ball(1.5, 0.34, 0.5, 0, 0.27), ball(0.5, 0.26, 0.34, 0.8, 0.28), block(0.6, 0.1, 0.2, 1.15, 0.2), rod([-0.6, 0.25, 0], [-1.9, 0.08, 0], 0.15, 0.02), ...sides(x => sides(z => [rod([x * 0.45, 0.2, z * 0.2], [x * 0.45 + 0.08, 0, z * 0.38], 0.06)])), ...Array.from({ length: 9 }, (_, index) => new THREE.ConeGeometry(0.05, 0.1, 4).translate(0.5 - index * 0.2, 0.46 - Math.max(0, index - 4) * 0.045, 0))];
const fish = () => [ball(1, 0.42, 0.24, 0, 0.25), sheet([[-0.42, 0.25], [-0.75, 0.48], [-0.66, 0.25], [-0.75, 0.02]], 0.05), sheet([[-0.1, 0.42], [0.2, 0.42], [-0.05, 0.56]], 0.04)];
const monkey = () => [turned([[0, 0], [0.24, 0.02], [0.27, 0.2], [0.18, 0.55], [0, 0.62]]), ball(0.32, 0.32, 0.3, 0.04, 0.72), ball(0.18, 0.15, 0.18, 0.17, 0.67), ...sides(z => [ball(0.06, 0.13, 0.12, 0, 0.74, z * 0.18), rod([0, 0.5, z * 0.17], [0.3, 0.2, z * 0.2], 0.05, 0.04), rod([0, 0.12, z * 0.2], [0.34, 0.3, z * 0.24], 0.07, 0.05), rod([0.34, 0.3, z * 0.24], [0.38, 0.03, z * 0.24], 0.05, 0.04)]), rod([-0.2, 0.05, 0], [-0.6, 0.2, 0], 0.03, 0.02), rod([-0.6, 0.2, 0], [-0.68, 0.5, 0], 0.02, 0.012)];
const rabbit = () => [ball(0.62, 0.42, 0.34, 0, 0.23), ball(0.3, 0.27, 0.23, 0.33, 0.43), ...sides(z => [ball(0.09, 0.36, 0.07, 0.26, 0.7, z * 0.06), ball(0.3, 0.14, 0.13, -0.05, 0.07, z * 0.14), rod([0.25, 0.25, z * 0.08], [0.28, 0, z * 0.08], 0.04)]), ball(0.13, 0.13, 0.13, -0.33, 0.28)];

const flat = { use: true, side: true };
export const PERIOD_SHAPES = [
  { role: 'sword', name: ends('swords?|daggers?|kni(?:fe|ves)|scimitars?|machetes?'), pole: true, build: sword },
  { role: 'spear', name: ends('spears?|lances?|javelins?|tridents?|pikes?'), pole: true, build: spear },
  { role: 'staff', name: ends('sta(?:ff|ffs|ves)|walking sticks?|khakkharas?|scept(?:er|re)s?'), pole: true, build: staff },
  { role: 'bow', name: ends('bows?'), not: /\b(?:boat|ship|ferry|barge)\b/i, pole: true, least: 1.5, build: bow },
  { role: 'arrow', name: ends('arrows?'), pole: true, build: arrow }, { role: 'axe', name: ends('axes?|hatchets?|adzes?'), pole: true, build: axe },
  { role: 'hammer', name: ends('hammers?|mallets?'), pole: true, build: hammer }, { role: 'club', name: ends('clubs?|maces?|cudgels?'), pole: true, build: club },
  { role: 'hoe', name: ends('hoes?|mattocks?|pickaxes?|picks?'), pole: true, build: hoe }, { role: 'spade', name: ends('spades?|shovels?'), pole: true, build: spade },
  { role: 'rake', name: ends('rakes?|(?:pitch|hay) ?forks?'), pole: true, build: rake }, { role: 'sickle', name: ends('sickles?|scythes?'), pole: true, least: 1.2, build: sickle },
  { role: 'broom', name: ends('brooms?|brushes'), pole: true, build: broom }, { role: 'oar', name: ends('oars?|paddles?'), pole: true, build: oar }, { role: 'flute', name: ends('flutes?|pipes?'), pole: true, build: flute },
  { role: 'fan', name: ends('fans?'), pole: true, least: 1.2, build: fan }, { role: 'whisk', name: ends('(?:fly[ -]?)?whisks?|chauris?|chamaras?'), pole: true, build: whisk },
  { role: 'lute', name: ends('lutes?|ve?enas?|vinas?|sitars?'), pole: true, build: lute }, { role: 'candle', name: ends('candles?|candlesticks?'), round: true, length: [0.1, 1], build: candle },
  { role: 'incense', name: ends('(?:incense|joss) ?sticks?|incense'), length: [0.1, 2], build: incense },
  { role: 'harp', name: ends('harps?|lyres?'), length: [0.5, 2.5], side: true, build: harp }, { role: 'conch', name: ends('conch(?:es)?(?: shells?)?'), length: [0.8, 4], build: conch }, { role: 'cymbals', name: ends('cymbals'), length: [1, 9], side: true, build: cymbals },
  { role: 'shield', name: ends('shields?'), length: [0.4, 1.6], thin: true, side: true, build: shield }, { role: 'quiver', name: ends('quivers?'), round: true, length: [0.1, 0.8], build: quiver }, { role: 'helmet', name: ends('helmets?'), round: true, length: [0.5, 2], build: helmet },
  { role: 'weapon-rack', name: ends('(?:weapons?|spear|sword|arms) racks?'), length: [0.4, 4], side: true, build: weaponRack },
  { role: 'loom', name: ends('looms?'), length: [0.5, 2.5], side: true, build: loom }, { role: 'spinning-wheel', name: ends('spinning wheels?'), length: [0.7, 3], side: true, build: spinningWheel }, { role: 'potter-wheel', name: ends("potter'?s'? wheels?|pottery wheels?"), round: true, length: [0.6, 5], build: potterWheel },
  { role: 'anvil', name: ends('anvils?'), length: [0.5, 2.5], side: true, build: anvil }, { role: 'yoke', name: ends('yokes?'), length: [1.5, 12], side: true, build: yoke }, { role: 'carrying-pole', name: ends('(?:carrying|shoulder) (?:poles?|yokes?)'), length: [0.8, 4], side: true, build: carryingPole },
  { role: 'cage', name: ends('\\w*cages?'), length: [0.3, 3], build: cage }, { role: 'net', name: ends('(?:fishing )?nets?|netting'), length: [0.5, 8], thin: true, side: true, build: net },
  { role: 'coil', name: ends('rope coils?|coils?(?: rope)?|(?:coiled )?ropes?'), round: true, length: [1, 6], build: coil },
  { role: 'scales', name: ends('(?:weighing |balance |market |merchant )?scales|balances?'), length: [0.4, 2], side: true, build: scales }, { role: 'mirror', name: ends('mirrors?'), length: [0.25, 1.2], side: true, build: mirror }, { role: 'anchor', name: ends('anchors?'), length: [0.4, 1.6], side: true, build: anchor },
  { role: 'throne', name: ends('thrones?|throne chairs?|armchairs?'), length: [0.35, 1.3], side: true, build: throne }, { role: 'altar', name: ends('altars?|(?:statue|stone|offering) (?:pedestals?|plinths?|bases?)|pedestals?|plinths?'), ...flat, length: [0.4, 8], build: altar },
  { role: 'shrine', name: ends('shrines?|spirit houses?|niche shrines?'), length: [0.3, 1.5], side: true, most: 2.5, build: shrine },
  { role: 'pavilion', name: ends('pavilions?|gazebos?|mandapas?|zayats?|salas?|rest ?houses?|howdahs?'), length: [0.5, 3], build: pavilion },
  { role: 'gate', name: ends('gates?'), length: [0.4, 4], thin: true, side: true, kinds: ['door'], build: gate },
  { role: 'bridge', name: ends('(?:foot)?bridges?|jett(?:y|ies)|piers?|docks?|wharfs?|wharves|landing stages?|boardwalks?'), ...flat, length: [2, 60], tallest: 0.35, build: bridge },
  { role: 'pillar-capital', name: ends('(?:ashokan?|lion|edict|wheel|dharma|dhamma|memorial) (?:pillars?|columns?)'), kinds: ['pillar'], round: true, length: [0.04, 0.4], build: pillarWithCapital },
  { role: 'dharma-wheel', name: ends('(?:dharma|dhamma|law|sacred|prayer) ?(?:wheels?|chakras?)|dharmachakras?|dhammacakkas?'), length: [0.5, 1.6], side: true, build: wheelOfLaw },
  { role: 'fountain', name: ends('fountains?'), round: true, length: [0.6, 4], build: fountain }, { role: 'gravestone', name: ends('gravestones?|tombstones?|headstones?|stel(?:e|ae|as)|milestones?'), length: [0.25, 1.5], side: true, build: gravestone }, { role: 'scaffold', name: ends('scaffolds?|scaffolding'), length: [0.3, 5], side: true, build: scaffold },
  { role: 'lotus', name: ends('lotus(?:es)?(?: (?:flowers?|blossoms?))?'), round: true, length: [0.7, 4], build: lotus }, { role: 'flowers', name: ends('flower (?:vases?|pots?|offerings?|arrangements?)|bouquets?|offering flowers?'), round: true, length: [0.3, 1.5], build: flowers },
  { role: 'garland', name: ends('garlands?|wreaths?'), round: true, length: [2, 20], build: garland }, { role: 'bananas', name: ends('bananas?|banana bunch(?:es)?|plantains?'), round: true, length: [0.4, 2], build: bananas },
  { role: 'fruit', name: ends('fruits?|fruit (?:piles?|trays?|offerings?)|(?:food )?offerings?|mangoe?s|oranges|apples|coconuts|vegetables?'), round: true, length: [0.8, 5], build: fruit },
  { role: 'coins', name: ends('coins?|coin (?:piles?|heaps?)|treasures?|(?:piles?|heaps?) (?:of )?(?:gold )?(?:coins?|gold|jewels?|treasure)'), whole: true, round: true, length: [1, 8], build: coins },
  { role: 'mound', name: /\b(?:piles?|heaps?|mounds?) (?:of )?(?:\w+ )?(?:grain|rice|salt|spices?|flour|seeds?|beans|lentils|ash(?:es)?|charcoal|sand|earth|dung)$|\b(?:grain|rice|salt|spices?|flour|seeds?|ash|charcoal|dung) (?:piles?|heaps?|mounds?)$/i, whole: true, round: true, length: [1, 9], build: mound },
  { role: 'gourd', name: ends('gourds?|pumpkins?|calabash(?:es)?|coconut'), round: true, length: [0.4, 2], build: gourd }, { role: 'sheaf', name: ends('shea(?:f|ves)'), round: true, length: [0.3, 1.5], build: sheaf }, { role: 'beehive', name: ends('beehives?|hives?'), round: true, length: [0.5, 2], build: beehive }, { role: 'nest', name: ends('nests?'), round: true, length: [1.2, 6], build: nest },
  { role: 'cup', name: ends('cups?|goblets?|chalices?|beakers?'), round: true, length: [0.4, 1.8], build: cup }, { role: 'bottle', name: ends('bottles?|flasks?|water ?skins?'), round: true, length: [0.2, 1.2], build: bottle }, { role: 'ladle', name: ends('ladles?|spoons?'), length: [1.5, 9], build: ladle },
  { role: 'folded', name: /\b(?:folded|stacked)\b.*\b(?:robes?|cloths?|blankets?|garments?|clothes|textiles?|fabrics?|linens?)\b|\b(?:robes?|cloths?|blankets?|garments?|textiles?|fabrics?) (?:stacks?|piles?)$/i, whole: true, length: [1, 9], side: true, build: folded },
  { role: 'roll', name: ends('bedrolls?|(?:mat|cloth|carpet|textile|fabric) rolls?|(?:rolled|rolled[ -]up) (?:\\w+ )?(?:mats?|carpets?|cloths?|rugs?|blankets?|bedding)'), length: [1.5, 9], build: roll }, { role: 'pillow', name: ends('pillows?|cushions?|bolsters?'), length: [1, 6], side: true, build: pillow },
  { role: 'scroll', name: ends('scrolls?'), length: [2, 20], side: true, build: scroll }, { role: 'books', name: ends('(?:palm[ -]leaf )?(?:manuscripts?|books?|scriptures?|sutras?)(?: stacks?)?'), length: [0.8, 9], side: true, build: books },
  { role: 'cloth', name: ends('hanging (?:robes?|cloths?|banners?|textiles?|garments?|tapestr(?:y|ies))|tapestr(?:y|ies)|wall hangings?|robes?'), length: [0.2, 2], thin: true, side: true, build: cloth },
  { role: 'washing', name: ends('clothes ?lines?|washing(?: lines?)?|laundry|drying (?:robes?|clothes|cloths?)'), length: [0.7, 5], side: true, build: washing }, { role: 'bunting', name: ends('prayer flags?|bunting|flag (?:strings?|lines?)|flower (?:strings?|swags?)'), length: [2, 30], thin: true, side: true, build: bunting },
  { role: 'cradle', name: ends('cradles?|cribs?'), length: [0.7, 3], build: cradle }, { role: 'swing', name: ends('swings?'), length: [0.4, 2], side: true, build: swing }, { role: 'bier', name: ends('biers?|stretchers?'), length: [2, 9], build: bier },
  { role: 'shroud', name: ends('(?:shrouded|wrapped|covered) (?:bod(?:y|ies)|corpses?|figures?)|corpses?|dead bod(?:y|ies)|mumm(?:y|ies)'), length: [2, 9], build: shroud }, { role: 'skull', name: ends('skulls?'), length: [0.7, 2], build: skull }, { role: 'bones', name: ends('bones?|skeletons?|bone piles?'), length: [1.5, 12], build: bones },
  { role: 'bricks', name: ends('bricks|brick (?:stacks?|piles?)'), length: [0.7, 6], build: bricks }, { role: 'jewel', name: ends('jewels?|gems?|gemstones?|diamonds?|rub(?:y|ies)'), round: true, length: [0.6, 3], build: jewel }, { role: 'ball', name: ends('balls?'), round: true, length: [0.8, 1.25], build: toyBall },
  { role: 'coiled-snake', name: ends('snakes?|serpents?|cobras?|nagas?|pythons?|vipers?'), round: true, length: [0.4, 2.5], build: snake }, { role: 'snake', name: ends('snakes?|serpents?|cobras?|nagas?|pythons?|vipers?'), length: [2.5, 40], build: crawlingSnake },
  { role: 'turtle', name: ends('turtles?|tortoises?'), length: [1, 4], build: turtle }, { role: 'crocodile', name: ends('crocodiles?|alligators?|lizards?|geckos?|monitors?'), length: [2.5, 15], build: crocodile }, { role: 'fish', name: ends('fish(?:es)?|carps?|dolphins?'), length: [1.2, 6], build: fish },
  { role: 'monkey', name: ends('monkeys?|apes?|langurs?|macaques?'), length: [0.5, 1.7], build: monkey }, { role: 'rabbit', name: ends('rabbits?|hares?|squirrels?'), length: [0.6, 2], build: rabbit },
];
