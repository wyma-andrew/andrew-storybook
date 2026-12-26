import { containsXZ } from './space.js';

// Local metres from the actor origin on the support plane, facing +Z. The actor's right side is -X.
export const CROSS_LEGGED = {
  legs: [
    { side: 1, hip: [0.11, 0.085, 0], knee: [0.4, 0.085, 0.2], ankle: [-0.13, 0.065, 0.335], foot: [-0.17, 0.05, 0.335] },
    { side: -1, hip: [-0.11, 0.085, 0], knee: [-0.4, 0.085, 0.2], ankle: [0.12, 0.195, 0.24], foot: [0.17, 0.195, 0.24] },
  ],
  contacts: [[-0.17, -0.135], [0.17, -0.135], [-0.17, 0.135], [0.17, 0.135], [-0.42, 0.2], [0.42, 0.2], [-0.29, 0.41], [0.29, 0.41]],
  centreZ: 0.1375,
};

// A prop at rest lies where its owner put it down and occupies no hand.
export const HOLDS = ['carry', 'offer', 'rest'];
export const GRIPS = ['two-hands', 'one-hand'];
// Sizes are the longest dimension in metres. Proportions are width, height and depth relative to it.
export const HELD_SHAPES = {
  vessel: { label: 'vessel', size: 0.28, limits: [0.06, 0.5], proportions: [1, 0.26 / 0.28, 1] },
  flat: { label: 'flat object', size: 0.3, limits: [0.08, 0.7], proportions: [1, 0.12, 0.7] },
  rod: { label: 'rod', size: 1.2, limits: [0.15, 2.4], proportions: [0.025, 1, 0.025] },
  small: { label: 'small object', size: 0.1, limits: [0.02, 0.2], proportions: [1, 1, 1] },
};

/** @returns {import('./model').Handheld | undefined} */
export function normalizeHandheld(raw) {
  const shape = raw && Object.hasOwn(HELD_SHAPES, raw.shape) ? HELD_SHAPES[raw.shape] : null;
  if (!shape) return undefined;
  const size = Number.isFinite(raw.size) && raw.size > 0 ? Math.min(shape.limits[1], Math.max(shape.limits[0], raw.size)) : shape.size;
  return { shape: raw.shape, size, grip: GRIPS.includes(raw.grip) ? raw.grip : GRIPS[0], color: /^#[0-9a-f]{6}$/i.test(raw.color) ? raw.color : '#9a8f80' };
}

/** Width, height and depth of a prop lying on a surface. A rod lies along its depth. */
export function restSize({ shape, size }) {
  const [width, height, depth] = HELD_SHAPES[shape].proportions.map(value => value * size);
  return shape === 'rod' ? [width, depth, height] : [width, height, depth];
}

const LEG_CLEARANCE = { 'sit-cross-legged': 0.3, 'sit-seat': 0.17, 'sit-floor': 0.21 };

/** Actor-local prop centre and hand targets. Side -1 is the actor's right hand. */
export function heldLayout(held, pose, hip) {
  const offer = held.hold === 'offer', two = held.grip === 'two-hands';
  const rod = held.shape === 'rod', upright = rod && !offer;
  const clearance = LEG_CLEARANCE[pose] ?? 0;
  const scaled = HELD_SHAPES[held.shape].proportions.map(value => value * held.size);
  const [width, height, depth] = rod && offer ? [scaled[1], scaled[0], scaled[2]] : scaled;
  const z = Math.max(offer ? 0.42 : 0.26, (offer ? 0.3 : 0.15) + depth / 2);
  const reach = Math.min(z, 0.45);
  const sides = two ? [-1, 1] : [-1];
  const beneath = !upright && (!two || rod || held.shape === 'flat');
  let prop, hands;
  if (upright) {
    const gripY = Math.max(hip + 0.2, clearance + 0.14);
    prop = [two ? 0 : -0.3, Math.max(clearance + held.size / 2, gripY - held.size * 0.2), z];
    hands = sides.map(side => [prop[0], gripY + (two ? side * 0.07 : 0), z]);
  } else if (beneath) {
    const y = hip + (offer ? 0.3 : 0.18);
    prop = [two ? 0 : offer ? -0.14 : -0.2, y + 0.045 + height / 2, z];
    hands = sides.map(side => [two ? side * Math.max(0.05, Math.min(0.26, width / 2 - 0.03)) : prop[0], y, reach]);
  } else {
    prop = [0, hip + (offer ? 0.35 : 0.23), z];
    hands = sides.map(side => [side * (width / 2 + (held.shape === 'small' ? 0.03 : 0.01)), prop[1] - 0.03, z - 0.01]);
  }
  const lowest = Math.min(prop[1] - height / 2, ...(upright ? [] : hands.map(hand => hand[1] - (beneath ? 0.055 : 0))));
  const lift = Math.max(0, clearance - lowest);
  const raise = ([x, y, depthAt]) => [x, y + lift, depthAt];
  return { horizontal: rod && offer, prop: raise(prop), arms: Object.fromEntries(sides.map((side, index) =>
    [side, { hand: raise(hands[index]), elbow: raise([side * (offer ? 0.27 : 0.29), hip + (offer ? 0.24 : 0.2), offer ? 0.2 : 0.05]) }])) };
}

export function localPoint(position, yaw, x, z) {
  return [position[0] + x * Math.cos(yaw) + z * Math.sin(yaw), position[1],
    position[2] - x * Math.sin(yaw) + z * Math.cos(yaw)];
}

export function crossLeggedContacts(position, yaw) {
  return CROSS_LEGGED.contacts.map(([x, z]) => localPoint(position, yaw, x, z));
}

export function crossLeggedBody(position, yaw) {
  return Array.from({ length: 13 }, (_, i) => -0.42 + i * 0.07).flatMap(x =>
    Array.from({ length: 10 }, (_, i) => -0.21 + i * 0.07).map(z => localPoint(position, yaw, x, z)));
}

export function supportsCrossLegs(part, position, yaw) {
  return crossLeggedContacts(position, yaw).every(point => containsXZ(part, point));
}
