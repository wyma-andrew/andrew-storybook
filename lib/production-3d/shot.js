import { stageScene } from "./staging.js";
import { compileCamera } from "./cameras.js";

export function lightingForScene(space, scene) {
  const text = scene.lighting.toLowerCase();
  if (/night|moonlight/.test(text)) return { keyColor: 0x9eb9e2, keyIntensity: 0.65, ambientIntensity: 0.25 };
  if (/dusk|sunset|dawn|sunrise/.test(text)) return { keyColor: 0xffbc77, keyPosition: [space.bounds[0] / 2, 3, space.bounds[2] / 2], keyIntensity: 1.8, ambientIntensity: 0.85 };
  if (/overcast|diffuse|soft/.test(text)) return { keyIntensity: 0.8, ambientIntensity: 1.5, soft: true };
  return {};
}

// Geometry the frame cannot show correctly. Other warnings describe framing a person may accept.
const BROKEN_STAGING = / intersects | overlap\.$|: offered prop is out of reach\.$|; using (?:stand|sit-floor|sit-seat)\.$/;

/**
 * The scene as one shot shows it, with that shot's own positions. The same object when it has none.
 * @param {import('./model').Scene} scene @param {import('./model').Shot} shot
 * @returns {import('./model').Scene}
 */
export function sceneForShot(scene, shot) {
  if (!scene.actors.some(actor => shot.staging?.[actor.characterId])) return scene;
  return { ...scene, actors: scene.actors.map(actor => {
    const own = shot.staging[actor.characterId];
    if (!own) return actor;
    const { mark, travel, ...rest } = actor;
    const moved = own.partId !== actor.partId || own.placement !== actor.placement;
    return { ...rest, ...own, ...(mark && !moved ? { mark } : {}), ...(travel && (!moved || own.pose === 'walk') ? { travel } : {}) };
  }) };
}

/**
 * @param {import('./model').PropAsset[]} props
 * @param {ReturnType<typeof stageScene>} [shared] Pass it when resolving several shots of one scene. A shot with its own positions does not use it.
 */
export function resolveShot(space, planned, shot, characters, props = [], shared = undefined) {
  const scene = sceneForShot(planned, shot);
  const staging = scene === planned && shared ? shared : stageScene(space, scene, characters, props);
  const holder = staging.actors.find(actor => actor.held?.propId === shot.focusId);
  const actorOf = id => staging.actors[scene.actors.findIndex(actor => actor.characterId === id)];
  const named = shot.requiredIds && scene.actors.flatMap((actor, index) => shot.requiredIds.includes(actor.characterId) ? [staging.actors[index]] : []);
  const focus = actorOf(shot.focusId) ?? holder ?? named?.[0] ?? staging.actors[0];
  const shoulder = actorOf(shot.shoulderId) ?? named?.find(actor => actor !== focus) ?? staging.actors.find(actor => actor !== focus);
  const camera = compileCamera(space, staging.actors, focus, shoulder, shot, named);
  const unheld = focus && !holder && props.find(prop => prop.id && prop.id === shot.focusId);
  const warnings = [...staging.warnings, ...(unheld ? [`Focus prop "${unheld.name}" is not held in this scene; framing ${focus.name} instead.`] : []), ...camera.warnings];
  const omitted = shot.type === 'wide' ? scene.actors.flatMap((actor, index) => {
    const prop = (!named || named.includes(staging.actors[index])) && actor.held && !staging.actors[index].held && !staging.actors[index].unplaced && props.find(item => item.id && item.id === actor.held.propId);
    return prop ? [`${staging.actors[index].name}: the planned ${prop.name} is not in the 3D blocking frame. Change the holding or the prop.`] : [];
  }) : [];
  const first = actor => scene.actors.findIndex(item => item.characterId === actor.characterId);
  const repeated = [...new Set(scene.actors.map(first).filter((index, position) => index !== position))]
    .map(index => `${staging.actors[index].name}: planned more than once in this scene. Change this character under Staging to keep the first copy, or generate the scenes again.`);
  const absent = (shot.requiredIds ?? []).filter(id => !actorOf(id))
    .map(id => `${characters.find(item => item.id === id)?.name ?? 'Unknown character'}: required in this shot, but not placed in this scene. Generate the scenes again, or accept the shot without them.`);
  const review = [...absent, ...repeated, ...warnings.filter(text => BROKEN_STAGING.test(text)), ...(unheld ? [`${unheld.name}: this shot is about it, but nobody in the scene holds it. Change the holding or the focus.`] : []), ...omitted];
  const heldRequired = camera.heldRequired.map(index => ({ index, name: props.find(prop => prop.id === staging.actors[index].held.propId)?.name ?? 'held prop' }));
  return { actors: staging.actors, camera: { ...camera, heldRequired, review }, warnings };
}
