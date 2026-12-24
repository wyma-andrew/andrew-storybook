import { stageScene } from "./staging.js";
import { compileCamera } from "./cameras.js";

export function lightingForScene(space, scene) {
  const text = scene.lighting.toLowerCase();
  if (/night|moonlight/.test(text)) return { keyColor: 0x9eb9e2, keyIntensity: 0.65, ambientIntensity: 0.25 };
  if (/dusk|sunset|dawn|sunrise/.test(text)) return { keyColor: 0xffbc77, keyPosition: [space.bounds[0] / 2, 3, space.bounds[2] / 2], keyIntensity: 1.8, ambientIntensity: 0.85 };
  if (/overcast|diffuse|soft/.test(text)) return { keyIntensity: 0.8, ambientIntensity: 1.5, soft: true };
  return {};
}

/** @param {import('./model').PropAsset[]} props */
export function resolveShot(space, scene, shot, characters, props = []) {
  const staging = stageScene(space, scene, characters, props);
  const holder = staging.actors.find(actor => actor.held?.propId === shot.focusId);
  const focus = staging.actors[scene.actors.findIndex(actor => actor.characterId === shot.focusId)] ?? holder ?? staging.actors[0];
  const shoulder = staging.actors[scene.actors.findIndex(actor => actor.characterId === shot.shoulderId)] ?? staging.actors.find(actor => actor !== focus);
  const camera = compileCamera(space, staging.actors, focus, shoulder, shot);
  const unheld = focus && !holder && props.find(prop => prop.id && prop.id === shot.focusId);
  return { actors: staging.actors, camera, warnings: [...staging.warnings, ...(unheld ? [`Focus prop "${unheld.name}" is not held in this scene; framing ${focus.name} instead.`] : []), ...camera.warnings] };
}
