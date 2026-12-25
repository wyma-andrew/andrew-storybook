import { naturalCategory, naturalRole } from './natural-geometry.js';
import { cameraLabel, placement, visibleObject } from './visibility.js';

const STRUCTURES = ['wall', 'pillar', 'platform', 'door', 'roof', 'ceiling', 'beam', 'railing'];
const NATURAL_SURFACE = { rock: 'rocks', terrain: 'hills' };
const NATURE = {
  trunk: 'trees', flare: 'trees', limb: 'trees', root: 'trees', canopy: 'trees', 'canopy-tree': 'trees', 'aerial-roots': 'trees',
  bush: 'shrubs', grass: 'grasses', rock: 'rocks', terrain: 'hills',
};

// Only a wall or platform can be a cliff or rock ledge; a "ridge beam" is still a beam.
const isNaturalSurface = part => ['wall', 'platform'].includes(part.kind) && naturalCategory(part.name) !== null;
const isStructure = part => STRUCTURES.includes(part.kind) && !isNaturalSurface(part);

function natureOf(part, parts) {
  if (isStructure(part)) return null;
  const role = naturalRole(part, parts);
  return role ? NATURE[role] : part.kind === 'tree' ? 'vegetation' : isNaturalSurface(part) ? NATURAL_SURFACE[naturalCategory(part.name)] ?? 'vegetation' : null;
}

/** True when an exterior location is mostly natural scenery, even if it holds a few built structures. */
export function isNaturalLocation(space) {
  if (space.setting === 'interior') return false;
  const natural = space.parts.filter(part => natureOf(part, space.parts)).length;
  return natural > space.parts.filter(isStructure).length;
}

/**
 * What this shot shows, from the recorded parts and the measured visibility.
 * @param {import('./model').Space} space
 * @param {{ objects: { id: string }[] }} observation
 */
export function shotEnvironment(space, observation) {
  const visible = observation.objects.filter(visibleObject).flatMap(object => {
    const part = space.parts.find(item => item.id === object.id);
    return part ? [{ object, part }] : [];
  });
  const structures = visible.filter(({ part }) => isStructure(part));
  const nature = [...new Set(visible.flatMap(({ part }) => natureOf(part, space.parts) ?? []))];
  const outward = !structures.length && nature.length > 0;
  return {
    natural: space.setting !== 'interior' && (isNaturalLocation(space) || outward),
    nature,
    structures: structures.map(({ object, part }) => `${cameraLabel(part.name)} (${placement(object)})`),
    structureKinds: [...new Set(structures.map(({ part }) => part.kind))],
  };
}

export function settingText(space, { natural, nature, structures, structureKinds }) {
  if (natural) {
    return `natural outdoor environment${nature.length ? ` with ${nature.join(', ')}` : ''}. ${structures.length
      ? `The only built structures in view are: ${structures.join('; ')}. Keep them where the 3D blocking frame shows them and add no others.`
      : 'This view contains no built structures; do not add any.'}`;
  }
  const place = space.setting === 'interior' ? 'interior' : 'exterior';
  return `${place} location${nature.length ? `, with ${nature.join(', ')} in view` : ''}; ${structureKinds.length
    ? `keep every visible structure (${structureKinds.join(', ')}) where the 3D blocking frame shows it and add no others.`
    : 'keep the visible surfaces as the 3D blocking frame shows them and add no structures.'}`;
}

export function materialInstruction({ natural, nature, structures }) {
  const surfaces = natural
    ? `natural surfaces such as ground, bark, foliage and rock${structures.length ? ', and of the listed built structures' : ''}`
    : `architectural surfaces${nature.length ? ' and the visible natural surroundings' : ''}`;
  return `Covers ${surfaces}: material, color, texture and wear. It does not control layout and adds no objects. Apply it only to surfaces visible in the 3D blocking frame.`;
}
