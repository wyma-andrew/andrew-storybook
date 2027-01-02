import * as THREE from 'three';
import { builtGeometry, builtRole } from './built-geometry.js';
import { buildPart } from './geometry.js';
import { naturalGeometry, naturalRole } from './natural-geometry.js';
import { withoutPlace } from './part-names.js';

const LAMP = /\blamps?(?:[ -]?stands?)?\b/i;
const MOUNTED_LAMP = /\b(?:hanging|wall|ceiling|posts?|poles?)\b/i;

function isLampStand({ kind, shape, name, dimensions: [width, height, depth] }) {
  return kind === 'prop' && ['cylinder', 'box'].includes(shape) && Math.max(width, depth) <= Math.min(width, depth) * 1.5 &&
    height >= width * 2 && LAMP.test(withoutPlace(name)) && !MOUNTED_LAMP.test(withoutPlace(name));
}

/** An object that no rule gives a form, so the frame shows its bare block or cylinder. */
export const isBareObject = (part, parts) => part.kind === 'prop' && ['box', 'cylinder'].includes(part.shape) && !naturalRole(part, parts) && !builtRole(part, parts) && !isLampStand(part);

/** A part as the frame draws it. `buildPart` gives the plain shapes that staging and the usual camera choice use. */
export function buildDisplayPart(part, parts) {
  const group = buildPart(part);
  const natural = naturalGeometry(part, parts) ?? builtGeometry(part, parts);
  if (natural) {
    const primitives = [...group.children];
    for (const geometry of natural) {
      const mesh = primitives[geometry.userData.primitive ?? 0].clone();
      mesh.geometry = geometry;
      mesh.userData.wood = Boolean(geometry.userData.wood);
      mesh.userData.mark = Boolean(geometry.userData.mark);
      mesh.position.set(0, 0, 0);
      mesh.scale.set(1, 1, 1);
      if (geometry.userData.color !== undefined) {
        mesh.material = mesh.material.clone();
        mesh.material.color.set(geometry.userData.color);
      }
      group.add(mesh);
    }
    for (const primitive of primitives) {
      group.remove(primitive);
      primitive.geometry.dispose();
    }
    return group;
  }
  const [width, height, depth] = part.dimensions;
  if (!isLampStand(part)) return group;

  const [base] = group.children;
  const radius = width / 2;
  const profile = [
    [0.06, 1, 0.85],
    [0.08, 0.85, 0.24],
    [0.64, 0.24, 0.2],
    [0.05, 0.2, 0.48],
    [0.04, 0.48, 0.3],
    [0.09, 0.3, 1],
    [0.04, 1, 1],
  ];
  let bottom = -height / 2;
  for (const [fraction, lower, upper] of profile) {
    const segmentHeight = fraction * height;
    const mesh = base.clone();
    mesh.geometry = new THREE.CylinderGeometry(upper * radius, lower * radius, segmentHeight, 12);
    mesh.position.y = bottom + segmentHeight / 2;
    mesh.scale.z = depth / width;
    group.add(mesh);
    bottom += segmentHeight;
  }
  group.remove(base);
  base.geometry.dispose();
  return group;
}
