import { isBuilding } from './built-geometry.js';
import { isBareObject } from './display-part.js';
import { isForsaken, lifeText, periodText, SETTLED, situationText } from './period-guide.js';
import { cameraLabel, placement, visibleObject } from './visibility.js';
import { visibleSurfaces } from './spatial-relationships.js';
import { HELD_SHAPES } from './pose-contacts.js';
import { locationLighting } from './space.js';
import { materialInstruction, settingText, shotEnvironment } from './environment.js';

const STYLE = 'Photorealistic cinematic film still, natural colour, 16:9.';

export function materialSheetPrompt(space) {
  const samples = space.surfaceMaterials.map((sample, index) => `${index + 1}. ${sample}`).join('\n');
  return `Environment Material Reference sheet, 3 columns x 2 rows of six flat, square, evenly lit close-up surface swatches on a neutral grey background, each swatch labelled with a small number only.
Swatches:
${samples}
Appearance: ${space.appearanceSummary}
Show only surface texture, colour and wear. No room, landscape, perspective, horizon, furniture, architecture layout, people or text beyond the numbers. Neutral diffuse light.`;
}

export function characterPrompt(character) {
  return `Character reference sheet on a plain light grey background: full-body front view and three-quarter view of the same person, neutral standing pose, arms relaxed, even studio light.
${character.reference}
No background scene, no props, no text.`;
}


export function referenceFileName(value, max = 110) {
  return value.replace(/[^\p{L}\p{M}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '').slice(0, max).replace(/-+$/g, '') || 'reference';
}

/** @returns {Array<{ id: string, name: string, kind: string, parentId: string | null }>} */
export function keyObjectRoots(space) {
  const objects = space.parts.filter(part => part.kind === 'prop' || part.kind === 'seat');
  const ids = new Set(objects.map(part => part.id));
  return objects.filter(part => !ids.has(part.parentId));
}

/** @returns {Array<{ id: string, name: string, kind: string, parentId: string | null, shape: string, dimensions: number[], color: number, materialIndex: number | null, note: string }>} */
export function keyObjectParts(space, rootId) {
  const ids = new Set([rootId]);
  let added = true;
  while (added) {
    added = false;
    for (const part of space.parts) {
      if (ids.has(part.parentId) && !ids.has(part.id)) {
        ids.add(part.id);
        added = true;
      }
    }
  }
  return space.parts.filter(part => ids.has(part.id));
}

/**
 * How this location version describes a matched object, or '' when the analysis recorded nothing about it.
 * @param {import('./model').Version} version @param {string[]} rootIds
 */
export function objectDesign(version, rootIds) {
  if (!rootIds.length) return '';
  const group = version.designGroups?.find(item => rootIds.every(id => item.rootIds.includes(id)));
  if (group?.description?.trim()) return group.description.trim();
  const parts = keyObjectParts(version.space, rootIds[0]);
  return parts.some(part => part.note?.trim()) ? parts.map(part => [part.name, part.note].filter(Boolean).join(' — ')).join('; ') : '';
}

/** @param {import('./model').Version} version @param {string[]} rootIds @param {import('./model').PropAsset} prop */
export function keyObjectPrompt(version, rootIds, prop) {
  const parts = keyObjectParts(version.space, rootIds[0]);
  if (!parts.length) return '';
  const design = parts.map(part => [part.name, part.note].filter(Boolean).join(' — ')).join('; ');
  const recorded = objectDesign(version, rootIds) || prop.description;
  const summary = recorded === design ? '' : ` ${recorded.replace(/\.\s*$/, '')}.`;
  const master = version.references?.[0];
  return `Create one photorealistic isolated whole-object reference of ${prop.name}.${summary} ${master ? `Use the attached approved Master Location (${referenceFileName(`${version.space.name}-${master.direction}`)}.jpg) as the source of exact object design, materials, colors and craftsmanship. Extract only this design. ` : ''}Preserve the component design: ${design}. ${rootIds.length > 1 ? 'Show a single representative instance of this shared design. ' : ''}Preserve proportions and scale. Clear three-quarter view, plain neutral background, even lighting. No people, room composition, labels or text.`;
}

const POSE_TEXT = { stand: 'standing', 'sit-seat': 'sitting on a seat', 'sit-floor': 'sitting cross-legged', 'sit-cross-legged': 'sitting cross-legged with both legs folded on the support', kneel: 'kneeling', walk: 'walking', lie: 'lying down' };
const HOLD_TEXT = { carry: 'carrying', offer: 'holding out' };
// Which way the face points, as `actorView` measured it. Whether something covers it is said elsewhere.
const FACES = [
  ['facing', 'face toward the camera'],
  ['three-quarter', 'face toward the camera side, not seen from behind'],
  ['in profile', 'one side of the face toward the camera'],
  ['rear', 'face turned away from the camera'],
  ['back', 'face not visible'],
];
const faceText = ({ view = '' }) => FACES.find(([start]) => view.startsWith(start))?.[1];
const liesDown = actor => actor.pose === 'lie';
// The view is measured from the body. `buildActor` lays a figure on its front, so its face points at the ground from every side.
const viewText = actor => liesDown(actor) && faceText(actor) ? 'face toward the ground' : [actor.view, faceText(actor)].filter(Boolean).join(', ');
const gripText = held => held.grip === 'one-hand' ? 'the right hand' : 'both hands';
const heldName = (held, props) => cameraLabel(props.find(prop => prop.id === held.propId)?.name ?? 'handheld object');
const visibleHeld = actor => actor.held && visibleObject(actor.held) ? actor.held : null;
const atRest = held => held.hold === 'rest';
const supportName = (space, held) => cameraLabel(space.parts.find(part => part.id === held.supportId)?.name ?? 'surface');
const screenText = (actor, props = [], gaze = '') => {
  const held = visibleHeld(actor);
  const action = held && !atRest(held) ? `, ${HOLD_TEXT[held.hold]} the ${heldName(held, props)} in ${gripText(held)}` : '';
  const head = actor.bodyParts.find(part => part.name === 'head');
  const crop = head?.cropped ? `; head ${placement(head)}. Keep the face as visible in the 3D blocking frame` : '';
  return `${actor.name} (${POSE_TEXT[actor.pose] ?? actor.pose}${action}, ${viewText(actor)}${gaze && !liesDown(actor) ? `, ${gaze}` : ''}) at ${placement(actor)}${crop}`;
};

/**
 * Names every reference of a location before the shot's visibility is known, so the same image has the
 * same filename in every shot. Images that belong to one location carry its name.
 */
function referenceNames(version, characters, props, objects) {
  const used = new Set();
  const unique = value => {
    const base = referenceFileName(value, 106);
    let name = base;
    for (let count = 2; used.has(name.toLowerCase()); count++) name = `${base}-${count}`;
    used.add(name.toLowerCase());
    return `${name}.jpg`;
  };
  const place = version.space.name;
  return {
    characters: new Map(characters.map(item => [item.id, unique(item.name)])),
    props: new Map(props.map(item => [item.id, unique(item.name)])),
    material: unique(`${place}-${version.material?.design ? 'design-sheet' : 'materials'}`),
    master: unique(`${place}-${version.references[0]?.direction || 'master'}`),
    located: new Map(objects.map(item => [item.id, unique(`${place}-${item.name}`)])),
  };
}

function brief(text, max = 140) {
  const first = String(text ?? '').replace(/^[A-Z ]+LOCK:\s*/, '').trim().split(/(?<=[^\s.]{2})\.\s/)[0].replace(/\.$/, '');
  if (first.length <= max) return first;
  const cut = first.slice(0, max + 1);
  const end = Math.max(cut.lastIndexOf(', '), cut.lastIndexOf('; '));
  return cut.slice(0, end > 0 ? end : cut.lastIndexOf(' ') > 0 ? cut.lastIndexOf(' ') : max);
}
// Kept whole: a shortened description can state a different look.
const characterVisual = character => ['age', 'hairstyle', 'clothing']
  .map(key => String(character[key] ?? '').replace(/^[A-Z ]+LOCK:\s*/, '').replace(/\s+/g, ' ').trim().replace(/\.$/, '')).filter(Boolean).join('; ');

const shown = actor => actor.inFrame && !actor.missing;

/** Characters the shot needs that the 3D blocking frame does not show. The shot is not ready while any remain. */
export function missingCharacters(observation) {
  return observation.actors.filter(actor => actor.missing).map(actor => actor.name);
}

/** What the staging or the frame gets wrong for this shot. The shot is not ready while any remain. */
export function reviewReasons(observation) {
  return [...observation.actors.flatMap(actor => actor.unplaced ?? []), ...(observation.review ?? [])];
}

/** A frame that could not be drawn has no observation, so nothing about the shot was checked. */
export function needsReview(observation) {
  return !observation || missingCharacters(observation).length + reviewReasons(observation).length > 0;
}

/** @param {{ located: boolean, review: boolean | undefined, final: boolean, accepted?: boolean }} shot `review` is undefined until its frame was checked. */
export function shotStatus({ located, review, final, accepted = false }) {
  if (review && accepted) return 'Accepted by user';
  if (review) return 'Needs review';
  if (!located) return 'Awaiting location';
  if (review === undefined) return 'Checking view';
  return final ? 'Final ready' : '3D ready';
}

/** Characters the prompt describes without an uploaded identity image. */
export function unreferencedCharacters(scene, observation, characterImages) {
  return observation.actors.filter((actor, index) => (shown(actor) || actor.missing) && !characterImages[scene.actors[index]?.characterId]?.path).map(actor => actor.name);
}

/**
 * @param {{ version: import('./model').Version, scene: import('./model').Scene, shot: import('./model').Shot, characters: import('./model').Production['characters'], characterImages: import('./model').Production['characterImages'], props?: import('./model').PropAsset[], observation: ReturnType<typeof import('./render.js').renderShot>['observation'], blockingFilename: string }} input
 * @returns {import('./model').FlowAttachment[]}
 */
export function shotAttachments({ version, scene, shot, characters, characterImages, props = [], observation, blockingFilename }) {
  /** @type {import('./model').FlowAttachment[]} */
  const entries = [{
    role: 'blocking', label: '3D blocking frame', description: 'Composition', filename: blockingFilename,
    visual: 'simplified 3D render of plain figures and shapes',
    instruction: 'Controls camera, composition, scale, object placement, poses, crop and spatial relationships. Its geometry represents the semantic elements described above.'
  }];
  const associations = version.propAssociations ?? {};
  const mappedRoots = new Set(Object.values(associations).flat());
  const references = [
    ...Object.entries(associations).map(([id, rootIds]) => ({ id, rootIds, label: props.find(prop => prop.id === id)?.name })),
    ...Object.keys(version.keyObjects ?? {}).filter(id => !mappedRoots.has(id) && !associations[id])
      .map(id => ({ id, rootIds: [id], label: undefined })),
  ];
  const names = referenceNames(version, characters, props, references.filter(item => version.keyObjects?.[item.id])
    .map(({ id }) => ({ id, name: (props.find(prop => prop.id === id) ?? version.space.parts.find(part => part.id === id))?.name ?? 'object' })));
  observation.actors.forEach((actor, index) => {
    const characterId = scene.actors[index]?.characterId;
    const character = characters.find(item => item.id === characterId);
    const image = characterImages[characterId];
    if ((shown(actor) || actor.missing) && image?.path && character) entries.push({
      role: 'character', label: character.name, description: 'Character identity', image,
      filename: names.characters.get(character.id), visual: characterVisual(character),
      instruction: actor.missing ? `This is ${actor.name}, who is required in this shot but not visible in the 3D blocking frame.`
        : `This is ${screenText(actor, props)}. Follow the blocking pose and visible anatomy.`
    });
  });
  if (version.material?.path) entries.push({
    role: 'material', label: version.material.design ? 'Design sheet' : 'Material sheet', description: version.material.design ? 'Building design only' : 'Materials only', image: version.material,
    filename: names.material, visual: version.material.design ? 'grid of isolated building elements' : 'grid of flat surface swatches',
    instruction: materialInstruction(shotEnvironment(version.space, observation), version.material.design)
  });
  const held = observation.actors.flatMap(actor => visibleHeld(actor) ? [{ ...actor.held, holder: actor.name }] : []);
  for (const { propId } of held) {
    if (!references.some(item => item.id === propId)) references.push({ id: propId, rootIds: [], label: undefined });
  }
  for (const { id, rootIds, label } of references) {
    const handheld = held.filter(item => item.propId === id);
    const located = version.keyObjects?.[id], shared = props.find(prop => prop.id === id)?.reference;
    const asset = (handheld.length ? [shared, located] : [located, shared]).find(item => item?.approved && item.image?.path);
    if (!asset) continue;
    const parts = rootIds.flatMap(rootId => keyObjectParts(version.space, rootId));
    const root = parts.find(part => part.id === rootIds[0]);
    const visible = observation.objects.flatMap(object => {
      const part = parts.find(part => part.id === object.id);
      return part && visibleObject(object) ? [`${cameraLabel(part.name)} (${placement(object)})`] : [];
    });
    if (!handheld.length && (!root || !visible.length)) continue;
    const name = label ?? props.find(prop => prop.id === id)?.name ?? root?.name ?? 'Handheld object';
    const description = props.find(prop => prop.id === id)?.description ?? root?.note;
    // An image shared by all locations is described by its prop; one made for this version, by the version.
    const design = located?.image?.path === asset.image.path ? objectDesign(version, rootIds) : '';
    const grips = handheld.map(item => atRest(item) ? `Match the approved ${cameraLabel(name)} design for the ${HELD_SHAPES[item.shape].label} placeholder resting on the ${supportName(version.space, item)} (${placement(item)}). Preserve its position, scale, orientation and visible crop from the 3D blocking frame. It is the same single object in every shot; render it once, only there and in nobody's hands.` : `Match the approved ${cameraLabel(name)} design for the ${HELD_SHAPES[item.shape].label} placeholder in ${item.holder}'s ${item.grip === 'one-hand' ? 'right hand' : 'hands'} (${placement(item)}). Preserve its scale, orientation, hand contact and visible crop from the 3D blocking frame. It is the same single object in every shot; render it once and only in ${item.grip === 'one-hand' ? 'that hand' : 'the hands'}.`);
    entries.push({
      role: 'key-object', label: name, description: 'Object design only', image: asset.image,
      filename: asset === shared ? names.props.get(id) : names.located.get(id),
      visual: brief(design || description),
      instruction: !visible.length ? grips.join(' ') : `${grips.length ? grips.join(' ') + ' ' : ''}Match the approved ${cameraLabel(name)} design for the existing placeholders: ${visible.join('; ')}. Preserve each mapped instance's identity, position, scale, orientation and visible crop from the 3D blocking frame. Render each existing visible instance once; do not add copies or reveal hidden components.`
    });
  }
  if (shot.master && version.references[0]?.path) entries.push({
    role: 'master', label: 'Master location', description: 'Appearance only', image: version.references[0],
    filename: names.master, visual: 'photo of the location',
    instruction: version.material?.path
      ? `Use only for atmosphere. Follow the ${version.material.design ? 'design sheet for building elements' : 'material sheet for surfaces'} and the 3D blocking frame for layout and camera.`
      : 'Use only for location appearance and atmosphere. Do not copy its camera angle or composition.'
  });
  return entries;
}

function characterOwnership(observation) {
  const names = observation.actors.filter(actor => actor.inFrame).map(actor => actor.name);
  if (!names.length) return '';
  const eyes = observation.actors.some(actor => actor.inFrame && !liesDown(actor) && /^(?:facing|three-quarter|in profile)/.test(actor.view));
  return `Character geometry: in the 3D blocking frame, every body, head and limb shape of ${names.join(', ')} is only a stand-in for that human, including parts that are cropped, partly hidden or large in the foreground. Replace each stand-in completely with its one person, in the same place. Never leave the shape in the image, repeat it next to the person, or turn it into a pillar, pedestal, post, wall, tree, rock or any other object or structure.${eyes ? ' The dark eye marks on a stand-in only show which way its face points; they are not a feature to copy.' : ''}\n`;
}

function semanticMapping(space, observation, colorLegend = '', props = [], life = '') {
  const body = observation.actors.filter(actor => actor.inFrame).flatMap(actor => {
    const visible = actor.bodyParts.filter(part => part.pixels >= 3);
    const anatomy = visible.map(part => part.name).join(', ');
    const feet = visible.find(part => part.name === 'feet');
    return [
      ...(anatomy ? [`${actor.name}: visible ${anatomy} at ${placement(actor)} belong to this one human character${actor.cropped ? '. Where the frame cuts the body, show only that part of the person' : ''}.`] : []),
      ...(feet ? [`The ${colorLegend ? 'marker-colored' : 'skin-colored'} blocks at the ends of ${actor.name}'s legs (${placement(feet)}) represent human feet. Render anatomically correct feet or footwear matching the character reference; keep their contact and crop.`] : [])
    ];
  });
  const handheld = observation.actors.flatMap(actor => {
    const held = visibleHeld(actor);
    return !held ? [] : atRest(held) ? [`Resting object: the ${heldName(held, props)} that belongs with ${actor.name} rests on the ${supportName(space, held)} (${placement(held)}). The ${HELD_SHAPES[held.shape].label} placeholder there represents this one object. Render it as a real object standing or lying on that surface, once, at the scale shown. Nobody holds or touches it.`] : [`Handheld object: ${actor.name} is ${HOLD_TEXT[held.hold]} the ${heldName(held, props)} (${placement(held)}) with ${gripText(held)}. The ${HELD_SHAPES[held.shape].label} placeholder in ${held.grip === 'one-hand' ? 'that hand' : 'the hands'} represents this one object. Render it as a real object held by ${gripText(held)}, once, at the scale shown.`];
  });
  const visibleObjects = observation.objects.flatMap(object => {
    const part = space.parts.find(part => part.id === object.id);
    return part && visibleObject(object) ? [{ ...object, part }] : [];
  });
  const objects = visibleObjects.filter(({ part }) => part.kind === 'prop' || part.kind === 'seat')
    .map(object => `${cameraLabel(object.part.name)} (${placement(object)})`);
  const columns = visibleObjects.some(({ part }) => part.kind === 'pillar') ? 'Visible pillars and their bases are structural supports, separate from every character. Do not add more.' : '';
  const buildings = visibleObjects.filter(({ part }) => isBuilding(part, space.parts)).map(object => `${cameraLabel(object.part.name)} (${placement(object)})`);
  const whole = buildings.length ? [`Whole buildings: ${buildings.join('; ')}. Each of these simple shapes stands for one complete building or fortification. Render it as what its name says, with real walls, roof edge, doors and windows, at the same position, size and outline, also in the distance. Dark patches mark doors and windows. Never leave it as a blank block, slab or pillar.`] : [];
  const bare = visibleObjects.filter(({ part }) => isBareObject(part, space.parts)).map(object => `${cameraLabel(object.part.name)} (${placement(object)})`);
  const undrawn = bare.length ? [`Undetailed objects: ${bare.join('; ')}. The frame shows each of these only as a bare block or cylinder. It gives the place and the overall size, not the form. Render the real object that the name says, with its natural form and details, inside that outline. Never leave a plain block or cylinder.`] : [];
  const beyond = observation.objects.filter(visibleObject).flatMap(object => (space.backdrop ?? []).filter(item => item.id === object.id)).map(item => cameraLabel(item.name));
  const background = beyond.length ? [`Background: the place continues in the distance with repeated simple shapes, each standing for one of these: ${[...new Set(beyond)].join('; ')}. Render them as the real things, each a little different, and keep their rows, gaps, heights and skyline as in the frame.`] : [];
  return [...body, ...handheld, ...whole, ...undrawn, ...background, ...(objects.length ? [`Environmental placeholders: ${objects.join('; ')}. Preserve each named object in place as its stated type, ${life ? 'without copies of it' : `with no additional ${handheld.length ? 'environmental ' : ''}objects`}.`] : []), ...(columns ? [columns] : [])].join('\n');
}

const ROLE_TEXT = { blocking: 'spatial composition', character: 'identity and wardrobe', material: 'surface appearance', 'key-object': 'object design', master: 'location appearance' };

function referenceText(item, colorLegend) {
  const visual = item.role === 'blocking' && colorLegend ? `${item.visual} in the marker colors above` : item.visual;
  const role = item.image?.design ? 'building element design and surface appearance' : ROLE_TEXT[item.role];
  return `- ${item.filename}${visual ? ` (${visual})` : ''} — ${role} only. ${item.instruction}`;
}

/** A plan that lists nothing unshown describes no putting down or picking up. */
function restingMoment(shot, visible, props) {
  const names = shot.unshown?.length === 0 ? [] : visible.map(visibleHeld).filter(held => held && atRest(held)).map(held => heldName(held, props));
  return names.length ? `\nMoment shown: with the ${names.join(' and the ')} already at rest, exactly where the 3D blocking frame shows it. If the action puts it down, the frame is the moment just after, not the start: that is finished and the hands have let go. If the action picks it up, that has not started yet.` : '';
}

/** What may be in the picture besides the listed people and objects. */
function ending(visible, life) {
  const held = visible.filter(visibleHeld), keep = held.length ? `Keep every handheld ${held.some(actor => atRest(actor.held)) ? 'and resting ' : ''}object listed above. ` : '';
  if (life?.trim()) return `${keep}${visible.length ? `Show each of these exactly once, as placed: ${visible.map(actor => actor.name).join(', ')}. ` : ''}${isForsaken(life) ? 'Nobody else is in the picture. Add only the animals and atmosphere' : 'Add only the people, animals, loads and atmosphere'} that "Life of the place" names. Add or change no building, landmark or listed object. No text, frames or watermarks.`;
  return held.length ? `${keep}Do not add any other people, objects, text, frames or watermarks.` : 'Do not add extra people, objects, text, frames or watermarks.';
}

/** @param {{shot: import('./model').Shot, space: import('./model').Space & { lightingNote?: string }, observation: ReturnType<typeof import('./render.js').renderShot>['observation'], attachments: import('./model').FlowAttachment[], colorLegend?: string, props?: import('./model').PropAsset[], conflicts?: string[], accepted?: boolean, period?: string, life?: string, situation?: string}} input `accepted` when a person takes the shot with all its problems. */
export function shotPrompt({ shot, space, observation, attachments, colorLegend = '', props = [], conflicts = [], accepted = false, period, life: living = '', situation }) {
  const visible = observation.actors.filter(shown);
  const life = lifeText(living, observation.actors.filter(actor => shown(actor) || actor.missing).map(actor => actor.name), period);
  const background = periodText({ period, space, seen: observation.objects, held: visible.map(visibleHeld).filter(Boolean).map(held => heldName(held, props)),
    settled: attachments.some(item => item.role === 'master') ? SETTLED.photo : attachments.some(item => item.role === 'material') ? SETTLED.sheet : [] });
  const missing = observation.actors.filter(actor => actor.missing);
  const review = [...reviewReasons(observation), ...conflicts];
  const surfaces = visibleSurfaces(space, observation);
  const environment = shotEnvironment(space, observation);
  const physical = observation.spatialRelationships ?? [];
  return `${missing.length && !accepted ? `REVIEW REQUIRED, do not generate yet: ${missing.map(actor => actor.name).join(', ')} must be visible in this shot, but the 3D blocking frame does not show them. Change the camera first.\n` : ''}${review.length && !accepted ? `REVIEW REQUIRED, do not generate yet: ${review.join(' ')}\n` : ''}${STYLE}
${shot.action}${shot.unshown?.length ? `\nThe 3D blocking frame does not show these parts of the action: ${shot.unshown.join('; ')}. For them, it gives only the starting pose, position and framing.` : ''}${restingMoment(shot, visible, props)}${life ? '\n' + life : ''}
Composition: ${[...visible.map(actor => screenText(actor, props, actor.gaze)), ...missing.map(actor => `${actor.name} (${POSE_TEXT[actor.pose] ?? actor.pose}), required but not visible in the 3D blocking frame`)].join('; ')}. ${observation.actors.some(actor => actor.occluded) ? 'Partly hidden characters stay partly hidden. ' : ''}${observation.directed?.length ? `\nCamera, chosen on purpose and shown in the 3D blocking frame: ${observation.directed.join('; ')}. Keep this view, size and crop.` : ''}
Setting: ${settingText(space, environment)}${situation?.trim() ? '\n' + situationText(situation) : ''}
Place and objects: the 3D blocking frame and the references decide how they look, over any wording in the action.${background ? '\n' + background : ''}
Lighting: ${space.lightingNote || [locationLighting(space), observation.keyLight].filter(Boolean).join('. ')}
Semantic mapping:
${characterOwnership(observation)}${semanticMapping(space, observation, colorLegend, props, life)}${colorLegend ? '\n' + colorLegend : ''}
${physical.length ? `Physical relationships and support:\n${physical.join('\n')}\n` : ''}Visible surfaces and occlusions (3D blocking frame):
${surfaces.length ? surfaces.join('\n') + '\n' : ''}Preserve the visible portions, overlaps and edge crops. Keep concealed faces and hidden components out of view. ${environment.structureKinds.includes('platform') ? 'Do not add stair treads or expose hidden contact points.' : 'Do not expose hidden contact points.'}
References. Identify each one by its filename, look and role, never by attachment order:
${attachments.map(item => referenceText(item, colorLegend)).join('\n')}
${ending(visible, living)}`;
}
