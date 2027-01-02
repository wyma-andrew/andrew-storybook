import * as THREE from 'three';
import { ConvexGeometry } from 'three/addons/geometries/ConvexGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { nounPhrase, subjectOf } from './part-names.js';

const WORKED = /\b(?:seat|bench|slab|steps?|stairs?|block|brick|base|plinth|pedestal|pillar|column|wall|table|altar|lamp|lantern|statue|sculpture|stele|pot|jar|bowl|basin|trough|cut|carved|hewn|dressed|polished|inscribed|paving|grinding|mill|foundation|boundary|threshold|kerb|curb|edging|coping|marker|platform|grave|tomb|post|gate|fence|hut|roof|mat|basket|crate|box|bundle|bale|sheaf)\b/i;
const PILE_BASE = /\b(pile|heap|cluster|outcrop)s? base\b/i;
const CATEGORIES = {
  rock: /\b(?:rocks?|boulders?|crags?|outcrops?|cobbles?|pebbles?|rubble|cairns?|caves?|caverns?|grottos?|rocky|craggy|stony)\b|\bstones?(?=$| (?:piles?|heaps?|clusters?|groups?|scatter|formations?)\b)/gi,
  root: /\broots?\b/gi,
  terrain: /\b(?:hills?|hillside|mountains?|ridges?|peaks?|mounds?|slopes?|cliffs?|dunes?|knolls?|hillocks?|hummocks?|bluffs?|embankments?|riverbanks?|(?:river|stream|earth(?:en)?|mud|sandy?|grassy) banks?|anthills?)\b/gi,
  shrub: /\b(?:shrubs?|shrubbery|bush(?:es)?|thickets?|scrub|hedges?|hedgerows?|foliage|vegetation|undergrowth|ferns?|bracken|brambles?)\b/gi,
  crown: /\b(?:canop(?:y|ies)|crowns?|leaves|treeline)\b/gi,
  trunk: /\b(?:trunks?|stems?|boles?|stumps?)\b/gi,
  branch: /\b(?:branch(?:es)?|boughs?|limbs?|buttress(?:es)?|logs?)\b/gi,
  tree: /\b(?:forest|woods|woodland|jungle|trees?|grove)\b/gi,
  grass: /\b(?:grass(?:es)?|reeds?|sedges?|rushes)\b/gi,
  bamboo: /\bbamboo\b/gi,
};
const NOT_GROUND_ROOT = /\b(?:aerial|hanging|logs?|fallen|felled)\b/i;
const VINES = /\b(?:vines?|lianas?|creepers?|ivy)(?: (?:strands?|curtains?|tangles?|clusters?|clumps?|tendrils?))?$/i;
const LEAFY = /\b(?:plants?|weeds?|ferns?|flowers?|shrubs?|leafy|herbs?|crops?)\b/i;
// Rock that only its form makes sound worked: a "rock slab" can lie anywhere, a "rock-cut slab" cannot.
const RAW_FORM = /\b(rocks?|rocky|boulders?) (?:slabs?|blocks?|step)\b|\b(caves?|caverns?|grottos?) walls?\b/i;
const LOOSE_STONE = /\bstone (?:step|slab|block)$/i;
const FURNISHED = ['seat', 'platform', 'door', 'wall', 'pillar'];

function seeded(text) {
  let state = [...text].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) >>> 0, 7);
  return () => (state = (state * 1664525 + 1013904223) >>> 0) / 2 ** 32;
}

const smooth = t => t * t * (3 - 2 * t);

function interpolate(stops, t) {
  const next = Math.max(1, stops.findIndex(([at]) => at >= t));
  const [fromAt, from] = stops[next - 1], [toAt, to] = stops[next];
  return from + (to - from) * smooth(Math.min(1, Math.max(0, (t - fromAt) / (toAt - fromAt))));
}

function partMatrix(part) {
  const radians = Math.PI / 180;
  return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler((part.pitchDeg ?? 0) * radians, part.yawDeg * radians, (part.rollDeg ?? 0) * radians, 'YXZ'))
    .setPosition(...part.position);
}

const isRow = ([width, , depth]) => Math.max(width, depth) > Math.min(width, depth) * 3;

/** A cylinder runs along its height; other shapes run along their longest side. */
function runAxis({ shape, dimensions }) {
  return shape === 'cylinder' && !isRow(dimensions) ? 1 : dimensions.indexOf(Math.max(...dimensions));
}

function placed(part, run = runAxis(part)) {
  const radians = Math.PI / 180;
  const rotation = new THREE.Euler((part.pitchDeg ?? 0) * radians, part.yawDeg * radians, (part.rollDeg ?? 0) * radians, 'YXZ');
  const center = new THREE.Vector3(...part.position);
  const axis = new THREE.Vector3().setComponent(run, 1).applyEuler(rotation);
  const length = part.dimensions[run];
  const half = axis.clone().multiplyScalar(length / 2);
  return { part, axis, radius: Math.min(...part.dimensions.filter((_, index) => index !== run)) / 2, length, ends: [center.clone().sub(half), center.clone().add(half)] };
}

/** The last category word names the object: "Scrub-covered hill" is a hill, "Hillside shrubs" are shrubs. */
function categoryOf(name) {
  const phrase = nounPhrase(name);
  let category = null, last = -1;
  for (const [key, words] of Object.entries(CATEGORIES)) for (const { index } of phrase.matchAll(words)) {
    if (index > last) [category, last] = [key, index];
  }
  return category;
}

const isWorked = name => WORKED.test(subjectOf(name).replace(PILE_BASE, '$1').replace(RAW_FORM, '$1$2'));

/** The natural category a name describes, or null for worked or unnamed things. */
export const naturalCategory = name => isWorked(name) ? null : categoryOf(name);

// Words that only say which part, form or growth of nature is meant: a "cliff face" is cliff, a "hillside house" is a house.
const LANDFORM = [
  'faces?|ledges?|shel(?:f|ves)|edges?|rims?|brows?|crests?|summits?|tops?|caps?|foot|toes?|sides?|flanks?|shoulders?|banks?|embankments?|spurs?|overhangs?|inclines?|drops?|bends?',
  'foothills?|hillocks?|knolls?|hummocks?|bluffs?|scarps?|escarpments?|precipices?|promontor(?:y|ies)|headlands?|mesas?|buttes?|pinnacles?|spires?|needles?|outcroppings?|saddles?|pass(?:es)?|gaps?|notch(?:es)?',
  'gorges?|canyons?|ravines?|gull(?:y|ies)|valleys?|glens?|hollows?|caves?|caverns?|grottos?|mouths?|holes?|crevices?|crevasses?|clefts?|cracks?|fissures?|chasms?|(?<=rock[\\s-])(?:arch(?:es)?|shelters?|domes?)',
  'scree|talus|debris|gravel|sand|soil|earth|dirt|mud|fragments?|chunks?|snow|snowcaps?|ice|glaciers?|water|waterfalls?|falls|cascades?|streams?|creeks?|brooks?|rivers?|lakes?|ponds?|pools?|springs?|shores?|shorelines?|coasts?|beach(?:es)?|islands?|islets?',
  'meadows?|fields?|pastures?|grasslands?|glades?|saplings?|seedlings?|sprouts?|shoots?|twigs?|bark|vines?|lianas?|creepers?|ivy|ferns?|palms?|pines?|oaks?|plants?|weeds?|flowers?|blossoms?|moss|lichens?|litter|brush|understor(?:y|ey)|growth|overgrowth|cover|stands?|copses?|orchards?',
  'formations?|features?|mass(?:es)?|piles?|heaps?|stacks?|clusters?|groups?|clumps?|patch(?:es)?|belts?|bands?|rows?|lines?|ranges?|chains?|strips?|fringes?|margins?|borders?|layers?|sections?|segments?|parts?|surfaces?',
  '(?<=(?:cave|cavern|grotto)[\\s-])walls?|(?<=(?:rocks?|rocky|boulder)[\\s-])(?:slabs?|blocks?|step)',
  'backdrops?|backgrounds?|silhouettes?|outlines?|contours?|profiles?|shapes?|forms?|skylines?|horizons?|scenery|landscapes?|terrain|haze|mist|fog|shadows?',
].join('|');
const STANDING = 'terraces?|plateaus?|floors?|ground|clearings?|verges?|(?:foot)?paths?|trails?|tracks?|rises?|levels?';
const BUILDING = /(?:house|home|hall|tower|mill|shop|store|building)s?\b|\b(?:villas?|shrines?|granar(?:y|ies)|lodges?|cabins?|cottages?|temples?|monaster(?:y|ies)|viharas?|hermitages?|ashrams?|pagodas?|stupas?|chapels?|church(?:es)?|mosques?|palaces?|castles?|forts?|fortress(?:es)?|barns?|sheds?|stables?|inns?|taverns?|markets?|stalls?|pavilions?|bungalows?|chalets?|barracks|refuges?|sanctuar(?:y|ies)|dwellings?|residences?|mansions?|manors?|farms?|settlements?|villages?|towns?|cit(?:y|ies)|retreats?|camps?|tents?|shelters?|kilns?|schools?|verandas?|balcon(?:y|ies)|porch(?:es)?|bridges?|dams?|ruins?|compounds?)\b/i;
const EARTH_BANK = /\b(?:river|stream|earth(?:en)?|mud|sandy?|grassy) banks?$/i;
const ending = words => new RegExp(`[\\s-]+(?:${words})$`, 'i');
const PART_OF_NATURE = ending(LANDFORM), SURFACE_OF_NATURE = ending(`${LANDFORM}|${STANDING}`);

/** Whether a name means the natural thing in it, and not something that stands there. `fallback` decides for a last noun no list knows. */
function namesNature(name, ends, fallback) {
  let phrase = nounPhrase(name), longer;
  if (EARTH_BANK.test(phrase)) return true;
  do {
    longer = phrase;
    phrase = nounPhrase(phrase.replace(/[^\p{L}\p{M}]+$/u, '').replace(ends, ''));
  } while (phrase !== longer);
  if (categoryOf(phrase.match(/[\p{L}\p{M}]+$/u)?.[0] ?? '') !== null) return true;
  return fallback && !BUILDING.test(phrase);
}

/** The natural category of a wall or platform that is a cliff, a ledge or a slope, or null for a built one. */
export function naturalSurface({ kind, name, shape }) {
  // The analyzer records irregular things as a mass, and buildings as regular shapes.
  if (!['wall', 'platform'].includes(kind) || !namesNature(name, kind === 'platform' ? SURFACE_OF_NATURE : PART_OF_NATURE, shape === 'mass')) return null;
  return naturalCategory(name);
}

/** How a wall or platform is drawn when it is nature, or null for a block. A rough stone laid on a ledge is as irregular as the ledge. */
function surfaceRole(part, parts) {
  const category = part.shape === 'box' || part.shape === 'mass' ? naturalSurface(part) : null;
  if (['rock', 'terrain'].includes(category)) return part.kind === 'platform' ? 'ledge' : 'cliff';
  if (part.kind === 'wall') return ['shrub', 'crown', 'tree'].includes(category) ? 'bush' : null;
  if (part.kind !== 'platform' || !LOOSE_STONE.test(nounPhrase(part.name)) || WORKED.test(nounPhrase(part.name).replace(LOOSE_STONE, ''))) return null;
  return isNaturalSurface(parts.find(item => item.id === part.parentId)) ? 'ledge' : null;
}

const isNaturalSurface = part => Boolean(part) && naturalSurface(part) !== null;

/** Whether a prop belongs to the furniture or building it is on. A boulder or shrub stays nature on a built floor, while a bare "stone" there is worked. */
function isFurnishing(part, parent, category) {
  if (!FURNISHED.includes(parent?.kind) || isNaturalSurface(parent)) return false;
  return !['platform', 'wall'].includes(parent.kind) || !['rock', 'shrub', 'grass'].includes(category) ||
    /\bstones?\b/i.test(subjectOf(part.name)) || !namesNature(part.name, SURFACE_OF_NATURE, false);
}

function isTreeStem(part) {
  if (part?.kind !== 'tree') return false;
  const category = categoryOf(part.name);
  if (part.shape === 'cylinder') return !isRow(part.dimensions) && !['shrub', 'crown'].includes(category);
  if (part.shape === 'mass' ? category !== 'trunk' : part.shape !== 'box' || ['shrub', 'crown', 'grass', 'bamboo'].includes(category)) return false;
  const [across, thick, long] = [...part.dimensions].sort((a, b) => a - b);
  return long > thick * 1.5 && thick <= across * 3 && !WORKED.test(subjectOf(part.name).replace(/\bbase\b/i, ''));
}

function isFlare(part, parent, category) {
  if (!isTreeStem(parent) || isRow(part.dimensions) || ['shrub', 'crown', 'grass', 'bamboo'].includes(category)) return false;
  if (part.shape === 'mass' && !['root', 'trunk'].includes(category)) return false;
  const bottom = part.position[1] - part.dimensions[1] / 2, parentBottom = parent.position[1] - parent.dimensions[1] / 2;
  return Math.abs(placed(part, 1).axis.y) > 0.95 && part.dimensions[0] > parent.dimensions[0] && part.dimensions[1] < parent.dimensions[1] * 0.6 &&
    Math.abs(bottom - parentBottom) < 0.3;
}

/** A stem that stands on the ground beside its trunk and leans against it. A free-standing prop root is too far out. */
function isButtress(part, parent) {
  if (part.kind !== 'tree' || isRow(part.dimensions) || !isTreeStem(part) || !isTreeStem(parent)) return false;
  const stem = placed(part, 1), trunk = placed(parent, 1);
  if (Math.abs(trunk.axis.y) < 0.95 || Math.abs(stem.axis.y) < 0.7) return false;
  const [foot, head] = [...stem.ends].sort((a, b) => a.y - b.y);
  const out = point => Math.hypot(point.x - parent.position[0], point.z - parent.position[2]);
  const bottom = parent.position[1] - parent.dimensions[1] / 2, reach = Math.max(parent.dimensions[0], parent.dimensions[2]) / 2;
  return Math.abs(foot.y - bottom) < 0.3 && head.y < bottom + parent.dimensions[1] * 0.8 && stem.radius < reach * 0.6 &&
    out(foot) > out(head) && out(head) < reach + stem.radius && out(foot) < reach * 2 + stem.radius;
}

const isVines = ({ kind, shape, dimensions: [width, height, depth] }, subject) => ['prop', 'tree'].includes(kind) && VINES.test(nounPhrase(subject)) &&
  height >= 1.6 && (shape === 'stalk-cluster' || ['box', 'mass'].includes(shape) && height > Math.max(width, depth) * 1.5);

/**
 * Classifies by the recorded kind, parent and orientation, then by the category word in the name.
 * The recorded shape is only the analyzer's drawing choice, so it must not decide what an object is.
 */
export function naturalRole(part, parts) {
  if (part.shape === 'canopy-tree') return 'canopy-tree';
  const category = categoryOf(part.name), subject = subjectOf(part.name), height = part.dimensions[1];
  if (isVines(part, subject)) return 'vines';
  if (part.shape === 'stalk-cluster') {
    if (category === 'root') return 'aerial-roots';
    return category === 'grass' || (height < 1.6 && !/\bbamboo\b/i.test(part.name)) ? 'grass' : null;
  }
  if (!['prop', 'tree'].includes(part.kind) || !['box', 'cylinder', 'mass'].includes(part.shape)) return null;
  const parent = parts.find(item => item.id === part.parentId);
  if (part.kind === 'prop' && (isFurnishing(part, parent, category) || isWorked(part.name))) return null;

  // The analyzer marks roots people can step over as 'stand', so only a recorded seat keeps its block.
  const seatRoot = part.usable === 'sit';
  const contact = part.usable === 'sit' || part.usable === 'stand';
  const { axis, length, radius } = placed(part);
  const lying = Math.abs(axis.y) < 0.5 && length > radius * 4;
  const hanging = NOT_GROUND_ROOT.test(subject);
  if (category === 'root') {
    if (lying && !hanging) return seatRoot ? null : 'root';
    if (hanging && (part.shape === 'mass' || isRow(part.dimensions))) return 'aerial-roots';
  }
  if (part.kind === 'prop') {
    // A hill or forest in a name can be the place where something built stands.
    if (['terrain', 'tree'].includes(category) && !namesNature(part.name, SURFACE_OF_NATURE, part.shape !== 'box')) return null;
    if (category === 'rock') return 'rock';
    if (contact) return null;
    if (category === 'terrain') return part.shape === 'mass' || Math.min(part.dimensions[0], part.dimensions[2]) >= 1.5 ? 'terrain' : null;
    if (category === 'shrub' || (part.shape === 'mass' && ['tree', 'crown'].includes(category))) return 'bush';
    return category === 'grass' && height >= 0.1 ? 'grass' : null;
  }
  const stem = isTreeStem(part);
  if (lying && !hanging && !seatRoot && stem && isTreeStem(parent) && part.position[1] < parent.position[1] - parent.dimensions[1] * 0.3) return 'root';
  if (isFlare(part, parent, category)) return 'flare';
  if (stem) {
    if (isTreeStem(parent)) return !parent.parentId && isButtress(part, parent) ? 'buttress' : 'limb';
    return Math.abs(placed(part, 1).axis.y) > 0.85 && (part.shape === 'cylinder' || runAxis(part) === 1) ? 'trunk' : null;
  }
  if (contact || category === 'root') return null;
  if (category === 'grass') return 'grass';
  if (part.shape !== 'mass' && !['shrub', 'crown'].includes(category)) return null;
  return part.position[1] - height / 2 > 0.5 ? 'canopy' : 'bush';
}

const TRUNK = [[0, 1], [0.25, 0.94], [0.85, 0.82], [1, 0.4]];

function trunkGeometry([width, height, depth], random, radiusAt, fluting) {
  const phase = random() * Math.PI * 2, second = random() * Math.PI * 2;
  const geometry = new THREE.CylinderGeometry(1, 1, height, 18, 12);
  const vertices = geometry.attributes.position;
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index);
    if (Math.hypot(x, z) < 1e-6) continue;
    const t = Math.min(1, Math.max(0, y / height + 0.5)), angle = Math.atan2(z, x);
    const ridges = (Math.sin(angle * 3 + phase) * 0.6 + Math.sin(angle * 5 + second) * 0.4 - 1) / 2;
    const scale = radiusAt(t) * (1 + fluting * (1 - t * 0.6) * ridges);
    vertices.setXYZ(index, x * scale * width / 2, y, z * scale * depth / 2);
  }
  return geometry;
}

function sweep(points, radiusAt, segments = 18, sides = 9) {
  const curve = new THREE.CatmullRomCurve3(points, false, 'centripetal');
  const { normals, binormals } = curve.computeFrenetFrames(segments);
  const positions = [], index = [];
  for (let ring = 0; ring <= segments; ring++) {
    const t = ring / segments, center = curve.getPointAt(t);
    const radius = ring === 0 || ring === segments ? 0 : radiusAt(t);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2;
      const point = center.clone().addScaledVector(normals[ring], Math.cos(angle) * radius).addScaledVector(binormals[ring], Math.sin(angle) * radius);
      positions.push(point.x, point.y, point.z);
      if (ring === segments) continue;
      const a = ring * sides + side, b = ring * sides + (side + 1) % sides;
      index.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return { geometry, curve };
}

function closestOnAxis({ ends: [from, to] }, point, limit = 1) {
  const line = to.clone().sub(from);
  const t = Math.min(limit, Math.max(0, point.clone().sub(from).dot(line) / line.lengthSq()));
  return from.clone().addScaledVector(line, t);
}

function limbGeometry(part, parts, random) {
  const limb = placed(part);
  const family = parts.filter(item => item !== part && ['trunk', 'limb'].includes(naturalRole(item, parts)) &&
    (item.id === part.parentId || item.parentId === part.parentId)).map(item => placed(item))
    .filter(item => item.radius > limb.radius || (item.radius === limb.radius && item.length > limb.length));
  let joint = null;
  for (const [index, end] of limb.ends.entries()) for (const stem of family) {
    const point = closestOnAxis(stem, end, stem.part.id === part.parentId ? 0.7 : 1);
    const gap = point.distanceTo(end);
    if (gap < stem.radius + limb.length * 0.4 && (!joint || gap < joint.gap)) joint = { index, point, gap, radius: stem.radius };
  }
  const [near, tip] = joint?.index === 1 ? [limb.ends[1], limb.ends[0]] : limb.ends;
  const start = joint?.point ?? near;
  const side = new THREE.Vector3().crossVectors(limb.axis, new THREE.Vector3(0.3, 0.2, 1)).normalize();
  const bow = (random() < 0.5 ? -1 : 1) * limb.radius * 0.45;
  const points = [start, near.clone().lerp(tip, 0.35).addScaledVector(side, bow), near.clone().lerp(tip, 0.7).addScaledVector(side, -bow * 0.6), tip];
  const collar = joint ? Math.max(1, Math.min(1.6, joint.radius * 0.65 / limb.radius)) : 1;
  const radii = [[0, collar], [0.3, 0.95], [1, 0.6]];
  return [sweep(points, t => limb.radius * interpolate(radii, t)).geometry];
}

/** A fin from inside the trunk out to the recorded outer edge: widest at the ground, merging into the trunk at the top. */
function buttressGeometry(part, parts) {
  const trunk = parts.find(item => item.id === part.parentId), stem = placed(part, 1);
  const [foot, head] = [...stem.ends].sort((a, b) => a.y - b.y);
  const levels = 14, sides = 16, positions = [], index = [];
  for (let level = 0; level <= levels; level++) {
    const t = level / levels, center = foot.clone().lerp(head, t);
    const axis = new THREE.Vector3(trunk.position[0], center.y, trunk.position[2]);
    const out = center.clone().sub(axis), distance = out.length();
    out.normalize();
    const across = new THREE.Vector3(-out.z, 0, out.x);
    const surface = 1 / Math.hypot(out.x / (trunk.dimensions[0] / 2), out.z / (trunk.dimensions[2] / 2));
    const inner = surface * 0.4, merge = smooth(Math.max(0, (t - 0.55) / 0.45));
    const edge = distance + stem.radius * (1 - 0.7 * Math.sin(Math.PI * t));
    const outer = edge + (surface * 0.7 - edge) * merge;
    const half = stem.radius * (0.42 + 0.33 * (1 - t) ** 2);
    for (let side = 0; side < sides; side++) {
      const angle = side / sides * Math.PI * 2, c = Math.cos(angle), s = Math.sin(angle);
      const along = (inner + outer) / 2 + Math.sign(c) * Math.abs(c) ** 0.8 * (outer - inner) / 2;
      const point = axis.clone().addScaledVector(out, along).addScaledVector(across, Math.sign(s) * Math.abs(s) ** 0.8 * half);
      positions.push(point.x, point.y, point.z);
      const next = (side + 1) % sides, ring = level * sides;
      if (level < levels) index.push(ring + side, ring + side + sides, ring + next, ring + next, ring + side + sides, ring + next + sides);
      if (level === 0 && side > 1) index.push(0, side - 1, side);
      if (level === levels && side > 1) index.push(ring, ring + side, ring + side - 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return [geometry];
}

function rootGeometry(part, parts, random) {
  const root = placed(part);
  const ground = root.ends.reduce((sum, end) => sum + end.y, 0) / 2 - root.radius;
  const stems = parts.filter(item => naturalRole(item, parts) === 'trunk').map(item => {
    const flare = parts.find(child => child.parentId === item.id && naturalRole(child, parts) === 'flare');
    const [width, height, depth] = (flare ?? item).dimensions;
    return { item, center: new THREE.Vector3(item.position[0], ground, item.position[2]), reach: Math.min(width, depth) / 2, rise: flare ? height * 0.45 : root.radius * 2 };
  });
  const level = point => point.clone().setY(ground);
  let trunk = null;
  for (const [index, end] of root.ends.entries()) for (const stem of stems) {
    const gap = level(end).distanceTo(stem.center) - stem.reach;
    if (stem.item.id !== part.parentId && gap > 0.75) continue;
    if (!trunk || gap < trunk.gap) trunk = { ...stem, index, gap };
  }
  const [near, tip] = (trunk?.index === 1 ? [root.ends[1], root.ends[0]] : root.ends).map(level);
  const along = tip.clone().sub(near), length = along.length();
  const side = new THREE.Vector3(-along.z, 0, along.x).normalize();
  const bend = (random() < 0.5 ? -1 : 1) * Math.min(length * 0.075, root.radius * 2);
  const at = (t, offset, lift) => near.clone().addScaledVector(along, t).addScaledVector(side, bend * offset).setY(ground + root.radius * lift);
  const buried = -1.1;
  const points = trunk
    ? [trunk.center.clone().lerp(near, Math.min(1, trunk.reach * 0.35 / Math.max(0.01, trunk.center.distanceTo(near)))).setY(ground + trunk.rise),
      at(0.22, 0.3, 0.7), at(0.45, 1, 0.45), at(0.72, -0.5, 0.15), at(1, 0.9, buried)]
    : [at(0, 0, buried), at(0.25, 0.9, 0.35), at(0.55, -0.6, 0.6), at(0.8, 0.3, 0.1), at(1, 1, buried)];
  const radii = trunk ? [[0, 1.6], [0.35, 1.05], [0.7, 0.75], [1, 0.25]] : [[0, 0.4], [0.35, 1], [1, 0.3]];
  const main = sweep(points, t => root.radius * interpolate(radii, t), 26);
  const geometries = [main.geometry];
  const forks = length > 1.5 ? 2 : length > 0.8 ? 1 : 0;
  for (let index = 0; index < forks; index++) {
    const t = 0.42 + index * 0.2 + random() * 0.06;
    const start = main.curve.getPointAt(t), radius = root.radius * interpolate(radii, t) * 0.7;
    const turn = (index % 2 ? -1 : 1) * Math.sign(bend) * (0.5 + random() * 0.25);
    const direction = main.curve.getTangentAt(t).setY(0).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), turn);
    const reach = length * (0.3 - index * 0.06);
    const middle = start.clone().addScaledVector(direction, reach * 0.5).addScaledVector(side, bend * 0.2).setY(ground + radius * 0.25);
    const end = start.clone().addScaledVector(direction, reach).setY(ground - radius);
    geometries.push(sweep([start, middle, end], u => radius * (1 - 0.7 * u), 12, 7).geometry);
  }
  return geometries;
}

function rockGeometry(part, random) {
  // A person may sit on the recorded top, so a sittable rock keeps a level one at the same height.
  const flatTop = part.usable === 'sit' || part.usable === 'stand';
  const points = [];
  const ring = (count, height, reach, jitter) => {
    const turn = random() * Math.PI * 2;
    for (let index = 0; index < count; index++) {
      const angle = turn + (index + (random() - 0.5) * 0.6) / count * Math.PI * 2;
      const x = Math.cos(angle), z = Math.sin(angle);
      const radius = (reach + (random() - 0.5) * jitter) / (Math.abs(x) ** 3 + Math.abs(z) ** 3) ** (1 / 3);
      points.push(new THREE.Vector3(x * radius, height(), z * radius));
    }
  };
  ring(8, () => -0.5, 0.86, 0.16);
  ring(8, () => (random() - 0.5) * 0.4, 0.96, 0.14);
  if (flatTop) ring(7, () => 0.5, 0.74, 0.16);
  else ring(6, () => 0.22 + random() * 0.28, 0.5, 0.4);
  const geometry = new ConvexGeometry(points);
  geometry.userData.convex = true;
  return fitTo(geometry, part.dimensions);
}

/**
 * A box with broken edges and rough sides. A level one keeps its top flat, because people stand there.
 * It keeps the six face groups of a box, which the visibility check uses to tell the top from the sides.
 */
function rockFaceGeometry(dimensions, random, level) {
  const [width, height, depth] = dimensions, thin = Math.min(width, depth);
  const pieces = (length, size, least, most) => Math.min(most, Math.max(least, Math.round(length / size)));
  const size = Math.max(0.25, Math.min(thin / 5, height));
  const box = new THREE.BoxGeometry(width, height, depth, pieces(width, size, 5, 20), pieces(height, size, 2, 10), pieces(depth, size, 5, 20));
  const vertices = box.attributes.position, phases = Array.from({ length: 6 }, () => random() * Math.PI * 2);
  const wave = Math.PI * 2 / Math.max(0.6, thin * 0.45), dent = Math.min(0.5, thin * 0.07), corner = thin * 0.14;
  for (let index = 0; index < vertices.count; index++) {
    const x = vertices.getX(index), y = vertices.getY(index), z = vertices.getZ(index), rise = y / height + 0.5;
    const rough = offset => (Math.sin((x + z * 0.7) * wave + phases[offset]) + Math.sin((z - x * 0.6) * wave * 1.7 + phases[offset + 1]) * 0.7 + Math.sin(rise * 4 + phases[offset + 2])) / 5.4 + 0.5;
    const px = x / (width / 2), pz = z / (depth / 2), side = Math.max(Math.abs(px), Math.abs(pz)) ** 6;
    const toCorner = Math.hypot(width / 2 - Math.abs(x), depth / 2 - Math.abs(z));
    const cut = (dent * rough(0) * (0.4 + 0.6 * rise) + corner * smooth(Math.max(0, 1 - toCorner / (thin * 0.45)))) * side;
    vertices.setXYZ(index, x - px * cut, level ? y : y - height * 0.25 * rough(3) * rise ** 2, z - pz * cut);
  }
  const geometry = box.toNonIndexed();
  box.dispose();
  return fitTo(geometry, dimensions);
}

function fitTo(geometry, dimensions, center = [0, 0, 0]) {
  geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox;
  geometry.translate(-(min.x + max.x) / 2, -(min.y + max.y) / 2, -(min.z + max.z) / 2);
  geometry.scale(...['x', 'y', 'z'].map((key, index) => dimensions[index] / (max[key] - min[key])));
  geometry.computeVertexNormals();
  return geometry.translate(...center);
}

function foliageGeometry([width, height, depth], random, grounded = false) {
  const size = Math.min(Math.cbrt(width * height * depth) * 0.25, height * 0.42);
  const count = Math.min(24, Math.max(9, Math.round(width * depth / (size * size * 1.7))));
  const turn = random() * Math.PI * 2, golden = Math.PI * (3 - Math.sqrt(5));
  const clusters = Array.from({ length: count }, (_, index) => {
    const radius = size * (0.72 + random() * 0.55);
    const cluster = new THREE.IcosahedronGeometry(1, 2);
    const vertices = cluster.attributes.position, point = new THREE.Vector3();
    const [a, b, c] = [random() * 6, random() * 6, random() * 6];
    for (let vertex = 0; vertex < vertices.count; vertex++) {
      point.fromBufferAttribute(vertices, vertex);
      point.multiplyScalar(1 + 0.1 * Math.sin(point.x * 7 + a) + 0.1 * Math.sin(point.y * 8 + b) + 0.1 * Math.sin(point.z * 7 + c));
      vertices.setXYZ(vertex, point.x, point.y, point.z);
    }
    cluster.scale(radius * (0.95 + random() * 0.35), radius * (0.6 + random() * 0.25), radius * (0.8 + random() * 0.3));
    cluster.rotateX((random() - 0.5) * 0.7).rotateZ((random() - 0.5) * 0.7).rotateY(random() * Math.PI * 2);
    const level = grounded ? 1 - 1.1 * (index + 0.5) / count : 1 - 2 * (index + 0.5) / count, angle = turn + index * golden + (random() - 0.5) * 0.5;
    const reach = Math.sqrt(1 - level * level) * (0.7 + random() * 0.3);
    return cluster.translate(
      Math.cos(angle) * reach * Math.max(0, width / 2 - radius),
      grounded ? level * Math.max(0, height - radius * 0.7) - height / 2 : level * Math.max(0, height / 2 - radius * 0.7),
      Math.sin(angle) * reach * Math.max(0, depth / 2 - radius));
  });
  const merged = mergeGeometries(clusters);
  for (const cluster of clusters) cluster.dispose();
  return merged;
}

function canopyGeometry(part, parts, random) {
  const foliage = fitTo(foliageGeometry(part.dimensions, random), part.dimensions);
  const center = new THREE.Vector3(...part.position);
  let joint = null;
  for (const stem of parts.filter(item => ['trunk', 'limb'].includes(naturalRole(item, parts)) &&
    (!part.parentId || item.id === part.parentId || item.parentId === part.parentId)).map(item => placed(item))) {
    const point = closestOnAxis(stem, center), gap = point.distanceTo(center);
    if (!joint || gap < joint.gap) joint = { point, gap, radius: stem.radius, color: stem.part.color };
  }
  if (!joint || joint.gap < 0.3 || joint.gap > Math.max(...part.dimensions) * 1.5) return [foliage];
  const middle = joint.point.clone().lerp(center, 0.5);
  middle.y += joint.gap * 0.08;
  const branch = sweep([joint.point, middle, center], t => Math.min(joint.radius * 0.5, 0.14) * (1 - 0.55 * t), 10, 7).geometry;
  branch.applyMatrix4(partMatrix(part).invert());
  branch.userData.color = joint.color;
  branch.userData.wood = true;
  return [foliage, branch];
}

function bushGeometry([width, height, depth], random) {
  const sunk = height * 0.12;
  return fitTo(foliageGeometry([width, height, depth], random, true), [width, height + sunk, depth], [0, -sunk / 2, 0]);
}

function terrainGeometry(dimensions, random) {
  const rings = 7, sides = 22, points = [[0, 1, 0]], index = [];
  const [a, b, c] = [random() * 6, random() * 6, random() * 6];
  for (let ring = 1; ring <= rings; ring++) for (let side = 0; side < sides; side++) {
    const angle = side / sides * Math.PI * 2, r = ring / rings;
    const edge = 1 + 0.07 * Math.sin(angle * 3 + a) + 0.05 * Math.sin(angle * 7 + b);
    const spurs = 0.13 * Math.sin(angle * 5 + c) * Math.sin(r * Math.PI) + (random() - 0.5) * 0.07;
    const rise = ring === rings ? 0 : 0.72 * Math.sqrt(1 - r * r) + 0.28 * (1 - r) + spurs;
    points.push([Math.cos(angle) * r * edge, rise, Math.sin(angle) * r * edge]);
    const next = (side + 1) % sides, inner = 1 + (ring - 2) * sides, outer = 1 + (ring - 1) * sides;
    if (ring === 1) index.push(0, outer + next, outer + side);
    else index.push(inner + side, inner + next, outer + side, inner + next, outer + next, outer + side);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points.flat(), 3));
  geometry.setIndex(index);
  return fitTo(geometry, dimensions);
}

function grassGeometry(part, random) {
  const [width, height, depth] = part.dimensions, leafy = LEAFY.test(part.name);
  const tufts = Math.min(30, Math.max(8, Math.round(width * depth * 6)));
  const blades = [];
  for (let tuft = 0; tuft < tufts; tuft++) {
    const turn = random() * 0.8, reach = Math.sqrt((tuft + 0.5) / tufts);
    const at = [Math.cos(turn + tuft * 2.4) * reach * width * 0.42, Math.sin(turn + tuft * 2.4) * reach * depth * 0.42];
    const count = leafy ? 6 : 9, scale = 0.6 + random() * 0.4;
    for (let index = 0; index < count; index++) {
      const long = height * scale * (0.65 + random() * 0.35), thick = Math.min(0.045, Math.max(0.012, height * 0.028)) * (leafy ? 2.4 : 1);
      const blade = new THREE.CylinderGeometry(0, thick, long, 3, 3, true).translate(0, long / 2, 0);
      const lean = long * (index ? 0.2 + random() * 0.5 : 0.08);
      const vertices = blade.attributes.position;
      for (let vertex = 0; vertex < vertices.count; vertex++) {
        const t = vertices.getY(vertex) / long, belly = leafy ? 0.35 + 2.2 * t : 1;
        vertices.setXYZ(vertex, vertices.getX(vertex) * belly * 0.45 + lean * t * t, vertices.getY(vertex) * (1 - 0.18 * t * t), vertices.getZ(vertex) * belly);
      }
      blades.push(blade.rotateY(turn + index / count * Math.PI * 2 + random() * 0.4).translate(at[0], 0, at[1]));
    }
  }
  const merged = mergeGeometries(blades);
  for (const blade of blades) blade.dispose();
  return fitTo(merged, part.dimensions);
}

function aerialRootGeometry(dimensions, random) {
  const [width, height, depth] = dimensions, strands = [];
  for (let index = 0; index < 20; index++) {
    const angle = index * 2.4, reach = Math.sqrt((index + 0.5) / 20) * 0.5, radius = 0.025 + random() * 0.05;
    const at = (rise, spread) => new THREE.Vector3(Math.cos(angle) * reach * spread * width + (random() - 0.5) * 0.2, (rise - 0.5) * height, Math.sin(angle) * reach * spread * depth + (random() - 0.5) * 0.2);
    strands.push(sweep([at(1, 0.7), at(0.6, 0.85), at(0.25, 0.9), at(0, 1)], t => radius * (0.6 + 0.9 * t), 24, 5).geometry);
  }
  return fitTo(mergeGeometries(strands), dimensions);
}

/** Strands of different lengths from the top, with leaves along them. Two of them reach the recorded bottom. */
function vineGeometry(dimensions, random) {
  const [width, height, depth] = dimensions, pieces = [], count = Math.min(16, Math.max(6, Math.round(width * depth * 12)));
  for (let index = 0; index < count; index++) {
    const angle = index * 2.4, reach = Math.sqrt((index + 0.5) / count) * 0.42, long = height * (index < 2 ? 1 : 0.4 + random() * 0.55);
    const sway = () => (random() - 0.5) * Math.min(width, depth) * 0.25;
    const points = [0, 0.3, 0.65, 1].map(t => new THREE.Vector3(Math.cos(angle) * reach * width + sway(), height / 2 - t * long, Math.sin(angle) * reach * depth + sway()));
    const radius = 0.014 + random() * 0.016, curve = new THREE.CatmullRomCurve3(points);
    pieces.push(sweep(points, t => radius * (1 - 0.5 * t), 16, 4).geometry);
    const leaves = Math.min(40, Math.round(long * 4));
    for (let leaf = 0; leaf < leaves; leaf++) {
      const size = 0.07 + random() * 0.07, at = curve.getPoint((leaf + random()) / leaves);
      pieces.push(new THREE.CylinderGeometry(size * 0.55, 0, size * 1.8, 4, 1).scale(1, 1, 0.3).translate(size * 0.4, -size * 0.6, 0)
        .rotateZ((random() - 0.3) * 0.8).rotateY(random() * Math.PI * 2).translate(at.x, at.y, at.z));
    }
  }
  const merged = mergeGeometries(pieces.map(piece => new THREE.BufferGeometry().setAttribute('position', (piece.index ? piece.toNonIndexed() : piece).attributes.position)));
  merged.computeVertexNormals();
  for (const piece of pieces) piece.dispose();
  return fitTo(merged, dimensions);
}

function canopyTreeGeometry([width, height, depth], random) {
  const radius = Math.min(width, depth) * 0.12, trunkHeight = height * 0.55, bottom = -height / 2;
  const trunk = trunkGeometry([radius * 2, trunkHeight, radius * 2], random, t => interpolate([[0, 1], [0.18, 0.74], [1, 0.5]], t), 0.14);
  trunk.translate(0, bottom + trunkHeight / 2, 0);
  const geometries = [trunk], turn = random() * Math.PI * 2;
  for (let index = 0; index < 3; index++) {
    const angle = turn + index * Math.PI * 2 / 3 + (random() - 0.5) * 0.5, from = 0.3 + index * 0.03;
    const at = (reach, rise) => new THREE.Vector3(Math.cos(angle) * reach * width, bottom + rise * height, Math.sin(angle) * reach * depth);
    geometries.push(sweep([at(0, from), at(0.08, from + 0.07), at(0.24, 0.56)], t => radius * (0.52 - 0.27 * t), 10, 7).geometry);
  }
  const crown = fitTo(foliageGeometry([width, height * 0.6, depth], random), [width, height * 0.6, depth], [0, height * 0.2, 0]);
  for (const stem of geometries) stem.userData.wood = true;
  crown.userData.primitive = 1;
  return [...geometries, crown];
}

/**
 * Display geometry in the part's local space, or null to keep the blocking primitive.
 * Planning keeps the primitives: see history/3d-continuity-poc.md, "Semantic geometry".
 */
export function naturalGeometry(part, parts) {
  const role = naturalRole(part, parts) ?? surfaceRole(part, parts);
  if (!role) return null;
  const random = seeded(part.id);
  if (role === 'rock') return [rockGeometry(part, random)];
  if (role === 'ledge' || role === 'cliff') return [rockFaceGeometry(part.dimensions, random, role === 'ledge')];
  if (role === 'bush') return [bushGeometry(part.dimensions, random)];
  if (role === 'terrain') return [terrainGeometry(part.dimensions, random)];
  if (role === 'grass') return [grassGeometry(part, random)];
  if (role === 'aerial-roots') return [aerialRootGeometry(part.dimensions, random)];
  if (role === 'vines') {
    const vines = vineGeometry(part.dimensions, random);
    vines.userData.color = part.color;
    return [vines];
  }
  if (role === 'canopy-tree') return canopyTreeGeometry(part.dimensions, random);
  if (role === 'canopy') return canopyGeometry(part, parts, random);
  if (role === 'trunk') return [trunkGeometry(part.dimensions, random, t => interpolate(TRUNK, t), 0.12)];
  if (role === 'flare') {
    const trunk = parts.find(item => item.id === part.parentId);
    const top = Math.min(1, interpolate(TRUNK, part.dimensions[1] / trunk.dimensions[1]) * trunk.dimensions[0] / part.dimensions[0]);
    return [trunkGeometry(part.dimensions, random, t => top + (1 - top) * (1 - t) ** 1.5, 0.2)];
  }
  const geometries = role === 'root' ? rootGeometry(part, parts, random) : role === 'buttress' ? buttressGeometry(part, parts) : limbGeometry(part, parts, random);
  const toLocal = partMatrix(part).invert();
  return geometries.map(geometry => geometry.applyMatrix4(toLocal));
}
