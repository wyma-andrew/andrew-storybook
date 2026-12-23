// P0 throwaway spike: resolve semantic staging into world placements with contact checks and warnings.
import { containsXZ, partTop, supportTop } from './space.js';

export const POSES = ['stand', 'sit-seat', 'sit-floor', 'kneel', 'walk', 'lie'];
const SUPPORTED_IN_P0 = ['stand', 'sit-seat', 'sit-floor', 'kneel'];

function findPart(space, ref) {
  if (!ref) return null;
  if (ref.partId) return space.parts.find((part) => part.id === ref.partId) ?? null;
  const candidates = space.parts.filter((part) => part.kind === ref.kind);
  if (ref.pick === 'largest') return candidates.sort((a, b) => b.dimensions[0] * b.dimensions[2] - a.dimensions[0] * a.dimensions[2])[0] ?? null;
  return candidates.sort((a, b) => Math.hypot(a.position[0], a.position[2]) - Math.hypot(b.position[0], b.position[2]))[0] ?? null;
}

export function resolveStaging(space, staging) {
  const placed = [];
  const warnings = [];
  for (const item of staging) {
    let pose = item.pose;
    if (!SUPPORTED_IN_P0.includes(pose)) { warnings.push(`${item.name}: pose "${pose}" not supported yet; using stand.`); pose = 'stand'; }
    const anchor = findPart(space, item.anchor);
    if (item.anchor && !anchor) warnings.push(`${item.name}: no ${item.anchor.kind ?? item.anchor.partId} found; placed on the ground.`);
    if (pose === 'sit-seat' && (!anchor || anchor.kind !== 'seat')) { warnings.push(`${item.name}: sit-seat without a seat; using sit-floor.`); pose = 'sit-floor'; }
    let position;
    if (item.near) {
      const origin = item.near.name ? placed.find((actor) => actor.name === item.near.name)?.position : findPart(space, item.near)?.position;
      if (!origin) throw Error(`${item.name}: nothing to stand near.`);
      const camera = space.analysisCamera.position;
      const length = Math.hypot(camera[0] - origin[0], camera[2] - origin[2]) || 1;
      const direction = [(camera[0] - origin[0]) / length, (camera[2] - origin[2]) / length];
      position = [origin[0] + direction[0] * item.near.towardCamera, 0, origin[2] + direction[1] * item.near.towardCamera];
      const blocker = item.near.clearOf ? findPart(space, item.near.clearOf) : null;
      for (let step = 0; blocker && containsXZ(blocker, position, -0.35) && step < 80; step++) {
        position[0] += direction[0] * 0.1;
        position[2] += direction[1] * 0.1;
      }
    } else if (anchor) {
      position = [...anchor.position];
      if (item.anchorOffset) { position[0] += item.anchorOffset[0]; position[2] += item.anchorOffset[1]; }
    } else {
      position = [item.position?.[0] ?? 0, 0, item.position?.[1] ?? 0];
    }
    const top = pose === 'sit-seat' ? partTop(anchor) : supportTop(space, position, ['stand']);
    position[1] = Number.isFinite(top) ? top : 0;
    if (!Number.isFinite(top)) warnings.push(`${item.name}: no surface under the character; placed at y = 0.`);
    placed.push({ name: item.name, color: item.color, pose, position, rotationY: 0, facing: item.facing, anchorId: anchor?.id ?? null });
  }
  for (const actor of placed) {
    const target = actor.facing?.name ? placed.find((other) => other.name === actor.facing.name)?.position
      : actor.facing?.partId ? space.parts.find((part) => part.id === actor.facing.partId)?.position
      : actor.facing?.toward ? actor.facing.toward : null;
    if (target) actor.rotationY = Math.atan2(target[0] - actor.position[0], target[2] - actor.position[2]);
    else if (Number.isFinite(actor.facing?.yawDeg)) actor.rotationY = actor.facing.yawDeg * Math.PI / 180;
    else if (actor.pose === 'sit-seat' && Number.isFinite(space.parts.find((part) => part.id === actor.anchorId)?.frontDeg)) {
      actor.rotationY = space.parts.find((part) => part.id === actor.anchorId).frontDeg * Math.PI / 180;
    }
    if (actor.pose === 'sit-seat') {
      const forward = [Math.sin(actor.rotationY), Math.cos(actor.rotationY)];
      const footrest = space.parts.find((part) => part.parentId === actor.anchorId && part.usable === 'stand' &&
        (part.position[0] - actor.position[0]) * forward[0] + (part.position[2] - actor.position[2]) * forward[1] > 0.2);
      if (footrest) {
        const along = (footrest.position[0] - actor.position[0]) * forward[0] + (footrest.position[2] - actor.position[2]) * forward[1];
        actor.feetForward = Math.min(0.75, Math.max(0.35, along));
        actor.feetDrop = Math.min(0.6, Math.max(0.05, actor.position[1] - partTop(footrest)));
        actor.footrestId = footrest.id;
      } else {
        actor.feetForward = 0.46;
        const foot = [actor.position[0] + forward[0] * 0.5, 0, actor.position[2] + forward[1] * 0.5];
        const below = supportTop(space, foot, ['stand', 'sit']);
        actor.feetDrop = Math.min(0.55, Math.max(0.12, actor.position[1] - (Number.isFinite(below) && below < actor.position[1] - 0.05 ? below : actor.position[1] - 0.45)));
        if (actor.position[1] - below > 0.6) warnings.push(`${actor.name}: feet do not reach a surface.`);
      }
    }
  }
  for (const [index, actor] of placed.entries()) {
    for (const other of placed.slice(index + 1)) {
      if (Math.hypot(actor.position[0] - other.position[0], actor.position[2] - other.position[2]) < 0.6) warnings.push(`${actor.name} and ${other.name} overlap.`);
    }
    const blocking = space.parts.find((part) => part.usable === 'blocked' && part.parentId !== actor.anchorId &&
      containsXZ(part, actor.position, 0.05) && part.position[1] - part.dimensions[1] / 2 < actor.position[1] + 1);
    if (blocking) warnings.push(`${actor.name} intersects ${blocking.name}.`);
  }
  return { actors: placed, warnings };
}
