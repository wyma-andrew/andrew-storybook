import { seatOf, stageScene } from './staging.js';
import { normalizeHandheld } from './pose-contacts.js';

const onSeat = (space, actor) => Boolean(seatOf(space, { pose: actor.pose, placement: actor.placement, anchorId: actor.partId }));

/**
 * Keeps each character where the previous scene in the same location left them, unless the plan moves them.
 * @param {import('./model').Scene} scene
 * @param {Record<string, string | undefined>} movement
 * @param {Map<string, { pose: string, partId: string, placement: string, seated: boolean, mark: [number, number] }>} placed
 * @returns {import('./model').Actor[]}
 */
export function continueStaging(space, scene, movement, placed, characters, props) {
  const actors = scene.actors.map(actor => {
    const prior = placed.get(actor.characterId);
    const direction = movement[actor.characterId];
    const moves = actor.pose === 'walk' || (direction ? direction === 'move' : prior?.pose === 'walk');
    if (!prior || moves) return actor;
    const kept = { ...actor, partId: prior.partId, placement: prior.placement };
    if (prior.seated) return onSeat(space, kept) ? kept : actor;
    return onSeat(space, actor) ? actor : { ...kept, mark: prior.mark };
  });
  stageScene(space, { ...scene, actors }, characters, props).actors.forEach((staged, index) => {
    const { characterId, partId, placement } = actors[index];
    placed.set(characterId, { pose: staged.pose, partId, placement, seated: onSeat(space, { ...actors[index], pose: staged.pose }), mark: [staged.position[0], staged.position[2]] });
  });
  return actors;
}

const PLACEHOLDER = /^(?:none|n\/?a|same(?: as .*)?|unchanged|no change|default|unspecified)?[.\s-]*$/i;

export function validLighting(text) {
  return typeof text === 'string' && !PLACEHOLDER.test(text.trim());
}

const foreignScript = text => /(?!\p{Script=Latin})\p{L}/u.test(text);

/**
 * Reports what the plan asks for but the scene cannot show. Never changes the plan.
 * @param {Pick<import('./model').Production, 'scenes' | 'characters' | 'props'>} production
 */
export function planWarnings({ scenes, characters, props }, scene, shot) {
  const warnings = [];
  const nameOf = id => characters.find(item => item.id === id)?.name ?? 'Unknown character';
  const propName = id => props.find(item => item.id === id)?.name ?? 'Handheld prop';
  const last = new Map();
  for (const item of scenes) {
    const current = item === scene;
    for (const [propId, state] of last) {
      const holder = item.actors.find(actor => actor.held?.propId === propId);
      const present = item.actors.some(actor => actor.characterId === state.holder || actor.characterId === state.offeredTo);
      if (holder && holder.characterId !== state.holder && holder.characterId !== state.offeredTo && current)
        warnings.push(`${propName(propId)}: passes from ${nameOf(state.holder)} to ${nameOf(holder.characterId)} without an offer between them.`);
      if (!holder && present) {
        if (current) warnings.push(`${propName(propId)}: last held by ${nameOf(state.holder)} and no longer held; a prop that is put down or handed on is not shown.`);
        last.delete(propId);
      }
    }
    for (const actor of item.actors) {
      if (!actor.held) continue;
      const recipient = actor.held.hold === 'offer' && item.actors.some(other => other.characterId === actor.facingId) ? actor.facingId : undefined;
      last.set(actor.held.propId, { holder: actor.characterId, offeredTo: recipient });
      const grip = normalizeHandheld(props.find(prop => prop.id === actor.held?.propId)?.handheld)?.grip;
      if (current && grip && (actor.freeHands === 'both' || (actor.freeHands === 'one' && grip === 'two-hands')))
        warnings.push(`${nameOf(actor.characterId)}: the action needs ${actor.freeHands === 'both' ? 'both hands' : 'a hand'} free while holding the ${propName(actor.held.propId)}. Change the holding or the action.`);
    }
    if (current) break;
  }
  if (foreignScript(shot.action)) warnings.push('Shot action is not in English; rewrite it before using the Flow prompt.');
  if (foreignScript(scene.lighting)) warnings.push('Scene lighting is not in English; rewrite it before using the Flow prompt.');
  return warnings;
}
