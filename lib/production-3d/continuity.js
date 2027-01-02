import { placementAt, seatOf, stageScene } from './staging.js';
import { normalizeHandheld } from './pose-contacts.js';

const onSeat = (space, actor) => Boolean(seatOf(space, { pose: actor.pose, placement: actor.placement, anchorId: actor.partId }));

/**
 * Keeps each character where the previous scene in the same location left them, unless the plan moves them.
 * A plan that keeps them and also names another place is saved in `planned`, for `stayConflicts`.
 * @param {import('./model').Scene} scene
 * @param {Record<string, string | undefined>} movement
 * @param {Map<string, { pose: string, partId: string, placement: string, seated: boolean, mark: [number, number], plan: { partId: string, placement: string } }>} placed
 * @param {import('./model').Scene[]} earlier
 * @returns {import('./model').Actor[]}
 */
export function continueStaging(space, scene, movement, placed, characters, props, earlier = []) {
  const same = (a, b) => a.partId === b.partId && a.placement === b.placement;
  const stayed = new Set();
  const actors = scene.actors.map(actor => {
    const prior = placed.get(actor.characterId);
    const direction = movement[actor.characterId];
    const moves = actor.pose === 'walk' || (direction ? direction === 'move' : prior?.pose === 'walk');
    if ((!prior || moves) && (actor.pose === 'walk' || direction === 'move') && !onSeat(space, actor)) {
      return { ...actor, travel: prior ? { from: prior.mark } : {} };
    }
    if (!prior || moves) return actor;
    const kept = { ...actor, partId: prior.partId, placement: prior.placement, ...(same(actor, prior) || same(actor, prior.plan) ? {} : { planned: { partId: actor.partId, placement: actor.placement } }) };
    if (prior.seated ? !onSeat(space, kept) : onSeat(space, actor)) return actor;
    stayed.add(actor.characterId);
    return prior.seated ? kept : { ...kept, mark: prior.mark };
  });
  stageScene(space, { ...scene, actors }, characters, props).actors.forEach((staged, index) => {
    const { characterId, partId } = actors[index];
    const part = space.parts.find(item => item.id === partId);
    // A walk or an offer may rightly end beside the landmark. Whoever stays there next is beside it, not on it.
    const placement = part && !staged.unplaced && actors[index].placement === 'on' ? placementAt(part, staged.position) : actors[index].placement;
    placed.set(characterId, { pose: staged.pose, partId, placement, seated: onSeat(space, { ...actors[index], pose: staged.pose }), mark: [staged.position[0], staged.position[2]],
      plan: stayed.has(characterId) ? placed.get(characterId).plan : { partId, placement: actors[index].placement } });
  });
  return settleProps(space, { ...scene, actors }, characters, props, earlier);
}

/**
 * Saves where each resting prop lies, so it stays there whatever its owner does next. A prop already
 * resting in this location keeps its spot. One without a valid spot stays unsaved and is reported by the staging.
 * @param {import('./model').Scene} scene @param {import('./model').Scene[]} earlier
 * @returns {import('./model').Actor[]}
 */
export function settleProps(space, scene, characters, props, earlier) {
  const resting = actor => actor.held?.hold === 'rest';
  if (!scene.actors.some(actor => resting(actor) && !actor.held.spot)) return scene.actors;
  const spots = new Map();
  for (const item of earlier) for (const { held } of item.actors) {
    if (!held) continue;
    if (held.hold !== 'rest') spots.delete(held.propId);
    else if (held.spot) spots.set(held.propId, { spot: held.spot, place: item });
  }
  const actors = scene.actors.map(actor => {
    const last = resting(actor) && !actor.held.spot && spots.get(actor.held.propId);
    return last && last.place.locationId === scene.locationId && last.place.versionId === scene.versionId ? { ...actor, held: { ...actor.held, spot: last.spot } } : actor;
  });
  const staged = stageScene(space, { ...scene, actors }, characters, props).actors;
  return actors.map((actor, index) => resting(actor) && staged[index].held?.spot ? { ...actor, held: { ...actor.held, spot: staged[index].held.spot } } : actor);
}

const PLACEHOLDER = /^(?:none|n\/?a|same(?: as .*)?|unchanged|no change|default|unspecified)?[.\s-]*$/i;

export function validLighting(text) {
  return typeof text === 'string' && !PLACEHOLDER.test(text.trim());
}

const words = text => text.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ');
export const sameWording = (a, b) => words(a) === words(b);

/** @param {unknown[]} parts */
export function cleanUnshown(parts) {
  return [...new Set(parts.filter(part => typeof part === 'string').map(part => part.trim().replace(/[.;\s]+$/, '')))].filter(validLighting);
}

const letters = (text, pattern) => text?.match(pattern)?.length ?? 0;
const latinShare = text => {
  const latin = letters(text, /\p{Script=Latin}/gu), all = letters(text, /\p{L}/gu);
  return all ? latin / all : null;
};

export const foreignScript = text => /(?!\p{Script=Latin})\p{L}/u.test(text);

/** @param {import('./model').PropAsset[]} props */
export function needsHeldHand(actor, props) {
  if (actor.held?.hold === 'rest') return false;
  const grip = actor.held && normalizeHandheld(props.find(prop => prop.id === actor.held.propId)?.handheld)?.grip;
  return Boolean(grip) && (actor.freeHands === 'both' || (actor.freeHands === 'one' && grip === 'two-hands'));
}

function handConflict(actor, characters, props, checked = true) {
  const name = characters.find(item => item.id === actor.characterId)?.name ?? 'Unknown character';
  const prop = props.find(item => item.id === actor.held.propId)?.name ?? 'Handheld prop';
  const hands = actor.freeHands === 'both' ? 'both hands' : 'a hand';
  return checked ? `${name}: the action needs ${hands} free while holding the ${prop}. Change the holding or the action.`
    : `${name}: this action is not checked against the held ${prop}, and the scene was planned with ${hands} free. Change the holding, or check by eye that the action works with the prop in hand.`;
}

/**
 * Hand conflicts this shot shows, or may show. `freeHands` covers the whole scene, so a declared shot counts
 * only with a gesture in `unshown`. An undeclared one, such as after its action is reworded, stays unchecked:
 * nothing recorded says the new action fits the prop.
 * @param {Pick<import('./model').Production, 'characters' | 'props'>} production
 * @param {import('./model').Scene} scene @param {import('./model').Shot} shot
 * @returns {string[]}
 */
export function handConflicts({ characters, props }, scene, shot) {
  if (shot.unshown?.length === 0) return [];
  const { actors } = scene;
  const focus = actors.find(actor => actor.characterId === shot.focusId) ?? actors.find(actor => actor.held?.propId === shot.focusId) ?? actors[0];
  const shoulder = actors.find(actor => actor.characterId === shot.shoulderId) ?? actors.find(actor => actor !== focus);
  const framed = shot.type === 'close-up' ? [focus] : shot.type === 'over-shoulder' ? [focus, shoulder] : actors;
  return actors.filter(actor => (framed.includes(actor) || shot.requiredIds?.includes(actor.characterId)) && needsHeldHand(actor, props)).map(actor => handConflict(actor, characters, props, Boolean(shot.unshown)));
}

export const strangerWarning = id => `Unknown character "${id}": planned in this scene, but not a character of this project, so not shown.`;

/**
 * Reports what the plan asks for but the scene cannot show. Never changes the plan.
 * @param {Pick<import('./model').Production, 'scenes' | 'characters' | 'props'> & { script?: string }} production
 */
export function planWarnings({ scenes, characters, props, script }, scene, shot) {
  const warnings = [];
  const nameOf = id => characters.find(item => item.id === id)?.name ?? 'Unknown character';
  const propName = id => props.find(item => item.id === id)?.name ?? 'Handheld prop';
  const last = new Map();
  for (const item of scenes) {
    const current = item === scene;
    for (const [propId, state] of last) {
      const holder = item.actors.find(actor => actor.held?.propId === propId);
      const present = item.actors.some(actor => actor.characterId === state.holder || actor.characterId === state.offeredTo);
      if (state.restingIn && current) {
        if (!holder && !present && state.restingIn === item.locationId) warnings.push(`${propName(propId)}: left resting here by ${nameOf(state.holder)}, who is not in this scene, so it is not shown.`);
        if (holder?.held.hold === 'rest' && state.restingIn !== item.locationId) warnings.push(`${propName(propId)}: was left resting in another location and is not carried here first.`);
      }
      if (holder && !state.restingIn && holder.characterId !== state.holder && holder.characterId !== state.offeredTo && current)
        warnings.push(`${propName(propId)}: passes from ${nameOf(state.holder)} to ${nameOf(holder.characterId)} without an offer between them.`);
      if (!holder && present) {
        if (current) warnings.push(`${propName(propId)}: last held by ${nameOf(state.holder)} and no longer held, so it is not shown. If it was put down, set its hold to rest.`);
        last.delete(propId);
      }
    }
    for (const actor of item.actors) {
      if (!actor.held) continue;
      const recipient = actor.held.hold === 'offer' && item.actors.some(other => other.characterId === actor.facingId) ? actor.facingId : undefined;
      last.set(actor.held.propId, { holder: actor.characterId, offeredTo: recipient, restingIn: actor.held.hold === 'rest' ? item.locationId : undefined });
      if (current && needsHeldHand(actor, props)) warnings.push(handConflict(actor, characters, props));
    }
    if (current) break;
  }
  if (shot.unshown) warnings.push(...shot.unshown.map(part => `Not shown in the blocking frame: ${part}.`));
  else if (scene.actors.length) warnings.push('Action not checked: this plan does not say which parts of the action the blocking frame cannot show.');
  warnings.push(...(scene.planned?.actors ?? []).map(actor => strangerWarning(actor.characterId)));
  if (scene.planned?.lighting) warnings.push(`Scene lighting: the plan says "${scene.planned.lighting}" but does not mark a change, so the earlier lighting is kept.`);
  const narrative = latinShare(script), spoken = latinShare(scene.dialogue);
  if (narrative !== null && spoken !== null && (narrative > 0.5) !== (spoken > 0.5)) warnings.push('Dialogue is not in the language of the narrative; restore the original wording.');
  if (foreignScript(shot.action)) warnings.push('Shot action is not in English; rewrite it before using the Flow prompt.');
  if (foreignScript(scene.lighting)) warnings.push('Scene lighting is not in English; rewrite it before using the Flow prompt.');
  if (scene.life && foreignScript(scene.life)) warnings.push('Life of the place is not in English; rewrite it before using the Flow prompt.');
  return warnings;
}
