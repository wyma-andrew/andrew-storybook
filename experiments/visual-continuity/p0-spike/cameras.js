// P0 throwaway spike: generic wide and over-shoulder cameras from characters and geometry.
import { containsXZ, partTop } from './space.js';

const HEAD = { stand: 1.62, walk: 1.62, 'sit-seat': 0.82, 'sit-floor': 0.85, kneel: 1.18, lie: 0.25 };
export const headHeight = (actor) => actor.position[1] + (HEAD[actor.pose] ?? 1.6);

function clampInside(space, position, warnings) {
  const [w, h, d] = space.bounds;
  const limit = space.setting === 'interior' ? 0.4 : -Infinity;
  const clamped = [...position];
  if (space.setting === 'interior') {
    clamped[0] = Math.max(-w / 2 + limit, Math.min(w / 2 - limit, clamped[0]));
    clamped[2] = Math.max(-d / 2 + limit, Math.min(d / 2 - limit, clamped[2]));
    clamped[1] = Math.min(h - 0.3, clamped[1]);
  }
  if (clamped.some((value, index) => Math.abs(value - position[index]) > 0.01)) warnings.push('Camera pulled inside the location bounds.');
  for (const part of space.parts) {
    if (part.kind === 'ground' || part.kind === 'door') continue;
    if (containsXZ(part, clamped, -0.05) && clamped[1] < partTop(part) + 0.05 && clamped[1] > part.position[1] - part.dimensions[1] / 2) {
      warnings.push(`Camera is inside ${part.name}.`);
    }
  }
  return clamped;
}

export function wideCamera(space, actors, { yawOffsetDeg = 0, fov = 42, framing = 2.6, height = 1.6 } = {}) {
  const warnings = [];
  const centre = actors.reduce((sum, actor) => sum.map((value, index) => value + actor.position[index] / actors.length), [0, 0, 0]);
  const top = Math.max(...actors.map(headHeight));
  const bottom = Math.min(...actors.map((actor) => actor.position[1]));
  const spread = Math.max(1, ...actors.flatMap((a) => actors.map((b) => Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]))));
  const reference = space.analysisCamera;
  const baseYaw = Math.atan2(reference.position[0] - reference.target[0], reference.position[2] - reference.target[2]);
  const yaw = baseYaw + yawOffsetDeg * Math.PI / 180;
  const extent = Math.max(top - bottom, spread * 0.6) * framing;
  const distance = Math.max(3, extent / (2 * Math.tan(fov * Math.PI / 360)));
  const target = [centre[0], (top + bottom) / 2, centre[2]];
  const position = clampInside(space, [target[0] + Math.sin(yaw) * distance, bottom + height, target[2] + Math.cos(yaw) * distance], warnings);
  return { position, target, fov, warnings };
}

export function overShoulderCamera(space, from, toward, { side = 1, fov = 40 } = {}) {
  const warnings = [];
  const dx = toward.position[0] - from.position[0], dz = toward.position[2] - from.position[2];
  const length = Math.hypot(dx, dz) || 1;
  const forward = [dx / length, dz / length];
  const right = [-forward[1], forward[0]];
  const shoulder = headHeight(from) - 0.2;
  const position = clampInside(space, [
    from.position[0] - forward[0] * 1.15 + right[0] * 0.55 * side,
    shoulder + 0.22,
    from.position[2] - forward[1] * 1.15 + right[1] * 0.55 * side,
  ], warnings);
  return { position, target: [toward.position[0], headHeight(toward) - 0.15, toward.position[2]], fov, warnings };
}
