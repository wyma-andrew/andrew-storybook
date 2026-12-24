import { resolveStaging } from "./staging.js";
import { compileCamera } from "./cameras.js";

export function lightingForScene(space, scene) {
  const text = scene.lighting.toLowerCase();
  if (/night|moonlight/.test(text)) return { keyColor: 0x9eb9e2, keyIntensity: 0.65, ambientIntensity: 0.25 };
  if (/dusk|sunset|dawn|sunrise/.test(text)) return { keyColor: 0xffbc77, keyPosition: [space.bounds[0] / 2, 3, space.bounds[2] / 2], keyIntensity: 1.8, ambientIntensity: 0.85 };
  if (/overcast|diffuse|soft/.test(text)) return { keyIntensity: 0.8, ambientIntensity: 1.5, soft: true };
  return {};
}

const COLORS = [0xa63440, 0x3d6a9c, 0x867b36, 0x60826b, 0x845b92, 0xcb8a45];

/** @param {import('./model').PropAsset[]} props */
export function resolveShot(space, scene, shot, characters, props = []) {
  const assigned = scene.actors.map((actor, index) => {
    const character = characters.find((item) => item.id === actor.characterId);
    const part = space.parts.find((item) => item.id === actor.partId);
    const facingName = characters.find((item) => item.id === actor.facingId)?.name;
    const offset = actor.placement === "on" ? [0, 0] :
      actor.placement === "left" ? [-(part?.dimensions[0] ?? 0) / 2 - 0.8, 0] :
      actor.placement === "right" ? [(part?.dimensions[0] ?? 0) / 2 + 0.8, 0] :
      [0, ((part?.dimensions[2] ?? 0) / 2 + 0.8) * (actor.placement === "behind" ? -1 : 1)];
    if (part?.usable === "stand" && actor.placement === "on") {
      const sameAnchor = scene.actors.filter(other => other.partId === actor.partId && other.placement === "on");
      offset[0] += (sameAnchor.indexOf(actor) - (sameAnchor.length - 1) / 2) * 0.8;
    }
    const angle = (part?.frontDeg ?? part?.yawDeg ?? 0) * Math.PI / 180;
    const anchorOffset = [offset[0] * Math.cos(angle) + offset[1] * Math.sin(angle), -offset[0] * Math.sin(angle) + offset[1] * Math.cos(angle)];
    return { name: character?.name ?? actor.characterId, color: COLORS[index % COLORS.length], pose: actor.pose, placement: actor.placement,
      anchor: { partId: actor.partId }, anchorOffset, position: [index * 0.8, 0], facing: facingName ? { name: facingName } : { partId: actor.facingId }, ...(actor.held ? { held: { ...props.find(prop => prop.id === actor.held.propId)?.handheld, ...actor.held } } : {}) };
  });
  const staging = resolveStaging(space, assigned);
  const focus = staging.actors[scene.actors.findIndex(actor => actor.characterId === shot.focusId)] ?? staging.actors[0];
  const shoulder = staging.actors[scene.actors.findIndex(actor => actor.characterId === shot.shoulderId)] ?? staging.actors.find(actor => actor !== focus);
  const camera = compileCamera(space, staging.actors, focus, shoulder, shot);
  return { actors: staging.actors, camera, warnings: [...staging.warnings, ...camera.warnings] };
}
