import { SHOT_TYPES } from "./camera-rules.js";
import { fitsPlacement, stageScene } from "./staging.js";
import { compileCamera } from "./cameras.js";
import { strangerWarning } from "./continuity.js";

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
    const { mark, travel, ...rest } = { ...actor, planned: undefined };
    const moved = own.partId !== actor.partId || own.placement !== actor.placement;
    return { ...rest, ...own, ...(mark && !moved ? { mark } : {}), ...(travel && (!moved || own.pose === 'walk') ? { travel } : {}) };
  }) };
}

/** Planned to stay and to be at another place, which the place kept does not fit. */
function stayConflicts(space, scene, actors) {
  return scene.actors.flatMap(({ planned }, index) => {
    if (!planned || fitsPlacement(space, { ...planned, pose: actors[index].pose }, actors[index].position)) return [];
    const place = space.parts.find(part => part.id === planned.partId)?.name ?? 'a part this location does not have';
    return [`${actors[index].name}: planned at ${place} (${planned.placement}), but also to stay, so the earlier position is kept. Choose the position under Staging.`];
  });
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
  const type = SHOT_TYPES.includes(shot.type) ? shot.type : 'wide';
  const named = shot.requiredIds && scene.actors.flatMap((actor, index) => shot.requiredIds.includes(actor.characterId) ? [staging.actors[index]] : []);
  const landmark = !actorOf(shot.focusId) && !holder && type !== 'wide' && space.parts.find(part => part.id === shot.focusId);
  const focus = landmark && named?.length === 0 && type !== 'over-shoulder' ? undefined : actorOf(shot.focusId) ?? holder ?? named?.[0] ?? staging.actors[0];
  const shoulder = actorOf(shot.shoulderId) ?? named?.find(actor => actor !== focus) ?? staging.actors.find(actor => actor !== focus);
  const nameOf = (id, kind = 'character') => characters.find(item => item.id === id)?.name ?? `Unknown ${kind} "${id}"`;
  const camera = compileCamera(space, staging.actors, focus, shoulder, type === shot.type ? shot : { ...shot, type }, named, { ids: scene.actors.map(actor => actor.characterId), nameOf });
  const holding = scene.actors.some(actor => actor.held?.propId && actor.held.propId === shot.focusId);
  const unheld = focus && !holder && !holding && props.find(prop => prop.id && prop.id === shot.focusId);
  const warnings = [...staging.warnings, ...(unheld ? [`Focus prop "${unheld.name}" is not held in this scene; framing ${focus.name} instead.`] : []), ...camera.warnings];
  const omitted = scene.actors.flatMap((actor, index) => {
    if (!actor.held || staging.actors[index].held || staging.actors[index].unplaced) return [];
    if (actor.held.propId !== shot.focusId && (type !== 'wide' || named && !named.includes(staging.actors[index]))) return [];
    const prop = props.find(item => item.id === actor.held.propId)?.name ?? `Unknown prop "${actor.held.propId}"`;
    return [`${staging.actors[index].name}: the planned ${prop} is not in the 3D blocking frame. Change the holding or the prop.`];
  });
  const first = actor => scene.actors.findIndex(item => item.characterId === actor.characterId);
  const repeated = [...new Set(scene.actors.map(first).filter((index, position) => index !== position))]
    .map(index => `${staging.actors[index].name}: planned more than once in this scene. Change this character under Staging to keep the first copy, or generate the scenes again.`);
  const strangers = [...new Set(scene.planned?.actors?.map(actor => actor.characterId))];
  const missing = id => Boolean(id) && !actorOf(id);
  const absent = (shot.requiredIds ?? []).filter(id => missing(id) && !strangers.includes(id))
    .map(id => `${nameOf(id)}: required in this shot, but not placed in this scene. Generate the scenes again, or accept the shot without them.`);
  const unshownStrangers = strangers.filter(id => id === shot.focusId || (type === 'over-shoulder' && id === shot.shoulderId) || (shot.requiredIds ? shot.requiredIds.includes(id) : type === 'wide')).map(strangerWarning);
  const reported = id => strangers.includes(id) || shot.requiredIds?.includes(id);
  const lost = missing(shot.focusId) && !holding && !reported(shot.focusId) && !props.some(prop => prop.id === shot.focusId) && !space.parts.some(part => part.id === shot.focusId);
  const subject = [
    ...(type !== shot.type ? [`Shot type "${shot.type}" is not available, so the shot is framed as a wide shot. Choose a shot type.`] : []),
    ...(lost ? [`${nameOf(shot.focusId, 'subject')}: this shot is about them, but they are not in this scene.`] : []),
    ...(type === 'over-shoulder' && missing(shot.shoulderId) && !reported(shot.shoulderId) && shot.shoulderId !== shot.focusId ? [`${nameOf(shot.shoulderId)}: planned in the foreground of this shot, but not in this scene.`] : []),
    ...(landmark && focus ? [`${landmark.name}: this shot is about it, but the frame is built around ${focus.name}.`] : []),
  ];
  const review = [...absent, ...(camera.conflicts ?? []), ...unshownStrangers, ...subject, ...stayConflicts(space, scene, staging.actors), ...repeated, ...warnings.filter(text => BROKEN_STAGING.test(text)), ...(unheld ? [`${unheld.name}: this shot is about it, but nobody in the scene holds it. Change the holding or the focus.`] : []), ...omitted];
  const heldRequired = camera.heldRequired.map(index => ({ index, name: props.find(prop => prop.id === staging.actors[index].held.propId)?.name ?? 'held prop' }));
  return { actors: staging.actors, camera: { ...camera, heldRequired, review }, warnings };
}
