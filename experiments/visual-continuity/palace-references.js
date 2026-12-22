import { palaceLightingPrompt } from './lighting.js';
import { palaceKeyObjects } from './palace.js';
import { characterReferencePrompt } from './characters.js';
import { locationReferencePrompt } from './location-prompt.js';
import { characterReferenceFilename, environmentMaterialReferenceFilename, keyObjectReferenceFilename } from './reference-filenames.js';

export const palaceCharacters = [
  {
    id: 'bf8b7f37-1a01-4a67-8701-000000000001',
    name: 'King',
    age: '45 years',
    facialFeatures: 'Distinguished oval face, broad brow, deep-set dark brown eyes, straight nose, neatly trimmed short black beard with slight gray at the temples',
    bodyProportions: 'Average-height adult South Asian man, naturally proportioned medium build, upright shoulders',
    hairstyle: 'Black wavy hair swept back and held in a simple period-appropriate topknot',
    skinTone: 'Warm medium-brown South Asian skin',
    clothing: 'Ancient Indian Buddha-era royal attire: muted deep-red handwoven wrapped lower garment and matching draped upper cloth with narrow restrained gold-toned woven borders, simple handcrafted gold armlets and small earrings, bare feet'
  },
  {
    id: 'bf8b7f37-1a01-4a67-8701-000000000002',
    name: 'Minister',
    age: '38 years',
    facialFeatures: 'Narrow oval face, attentive dark brown eyes, prominent cheekbones, slightly aquiline nose, clean-shaven jaw',
    bodyProportions: 'Average-height adult South Asian man, naturally proportioned lean build, comparable physical scale to the King',
    hairstyle: 'Short neatly combed black hair gathered discreetly at the back',
    skinTone: 'Warm medium-brown South Asian skin',
    clothing: 'Ancient Indian Buddha-era court official attire: muted indigo-blue handwoven wrapped lower garment and matching modest draped upper cloth with a plain woven edge, simple cloth waist sash, bare feet'
  }
];

export const palaceAppearance = {
  name: 'Palace',
  setting: 'Ancient Indian Buddha-era palace hall',
  style: 'Ultra photorealistic live-action historical drama still, authentic ancient South Asian craftsmanship, natural textures, believable soft indoor daylight and restrained warm cinematic color grading.',
  description: 'A restrained, historically grounded ancient Indian royal hall with warm beige dressed stone flooring, warm ochre lime-plastered walls, sandstone pillars, dark honey-brown carved hardwood throne surfaces and warm stone platform and stair surfaces. Five close-up samples: worn beige stone floor, ochre plaster, sandstone pillar texture, carved hardwood grain, warm platform stone finish. The sixth sample shows soft daylight and gentle shadow on a local plaster or stone surface. Cohesive earthy ochre, beige and brown palette; subtle handmade textures; no modern materials.'
};

export const palaceMaterialFilename = environmentMaterialReferenceFilename(palaceAppearance.name);

export function palaceBlockingFilename(index, enhanced = false) {
  return `Palace-Dialogue-Shot-${String(index + 1).padStart(2, '0')}-Blocking${enhanced ? "-Enhanced" : ""}.png`;
}

/** @param {any[]} characters @param {ReturnType<typeof import("./palace-environment.js").createPalaceLocation> | null} [locationSpec] */
export function palaceReferenceAssets(characters, locationSpec = null) {
  const appearance = locationSpec && locationSpec.id !== 'palace-hall' ? {
    ...palaceAppearance, name: locationSpec.name, setting: locationSpec.name,
    description: 'Match the approved Master Location surface samples: floor stone, walls, pillars, throne wood, platform stone and local daylight. Preserve the material palette and visible craftsmanship without copying room composition.'
  } : palaceAppearance;
  return [
    ...characters.map((character) => ({
      id: character.id, name: character.name, kind: 'Character',
      filename: characterReferenceFilename(character, characters), prompt: characterReferencePrompt(character)
    })),
    { id: 'location', name: locationSpec && locationSpec.id !== 'palace-hall' ? locationSpec.name : 'Palace hall', kind: 'Environment Material Reference', filename: locationSpec?.assets.materialReference.filename ?? palaceMaterialFilename, prompt: locationReferencePrompt(appearance) },
    ...palaceKeyObjects.map((object) => ({
      id: object.id, name: object.name, kind: 'Key Object',
      filename: locationSpec?.assets.keyObjects.find((asset) => asset.id === object.id)?.filename ?? keyObjectReferenceFilename(palaceAppearance.name, object.name),
      prompt: `Create one photorealistic isolated whole-object reference of the ${object.name} for an ancient Indian Buddha-era palace. ${object.description} Use a clear three-quarter view, plain neutral background and even lighting. If a Master Location design image is available, use its object design only. Show only the object, without people, room composition, text or labels.`
    }))
  ];
}

function characterPlacement(actor) {
  const color = actor.name === 'King' ? 'red' : 'blue';
  const place = actor.elevated ? 'on the raised throne' : 'on the lower floor';
  return `the ${color} ${actor.pose} placeholder ${place}, ${actor.screenPosition}${actor.foreground ? ' foreground' : ''}, ${actor.view}${actor.cropped ? ', cropped as shown' : ''}`;
}

/** @param {number} index @param {any[]} characters @param {any} observation @param {any} camera @param {Record<string, boolean>} [referenceModes] @param {boolean} [environmentReferenceAttached] @param {Record<string, boolean>} [keyObjectApprovals] @param {boolean} [enhanced] @param {ReturnType<typeof import("./palace-environment.js").createPalaceLocation> | null} [locationSpec] @param {string} [blockingFilename] */
export function palaceShotPrompt(index, characters, observation, camera, referenceModes = {}, environmentReferenceAttached = true, keyObjectApprovals = {}, enhanced = false, locationSpec = null, blockingFilename = palaceBlockingFilename(index, enhanced)) {
  const visibleCharacters = characters.flatMap((character, roleIndex) => {
    const actor = observation.actors.find((item) => item.name === ['King', 'Minister'][roleIndex]);
    return actor ? [{ character, actor }] : [];
  });
  const attachments = [
    { role: 'blocking', filename: blockingFilename, label: '3D Blocking',
      instruction: 'Controls camera, composition, perspective, relative scale, poses, placement, room geometry, lighting and shadows.' },
    ...visibleCharacters.filter(({ character }) => referenceModes[character.id] !== false).map(({ character }) => ({
      role: character.id, filename: characterReferenceFilename(character, characters), label: character.name + ' character reference',
      instruction: 'Identity and clothing only.'
    }))
  ];
  if (environmentReferenceAttached) attachments.push({
    role: 'location', filename: locationSpec?.assets.materialReference.filename ?? palaceMaterialFilename, label: (locationSpec && locationSpec.id !== 'palace-hall' ? locationSpec.name : 'Palace') + ' Environment Material Reference',
    instruction: 'Surface materials, textures and colors only. Do not copy the sheet layout or lighting.'
  });
  for (const object of palaceKeyObjects) {
    const visible = observation.objects.find((item) => item.id === object.id);
    if (!visible || keyObjectApprovals[object.id] !== true) continue;
    attachments.push({
      role: object.id, filename: locationSpec?.assets.keyObjects.find((asset) => asset.id === object.id)?.filename ?? keyObjectReferenceFilename(palaceAppearance.name, object.name), label: object.name + ' key object reference',
      instruction: `Design and appearance only for ${object.placeholderDescription}, ${visible.screenPosition}${visible.cropped ? ', cropped as shown' : ''}. Preserve its position, dimensions and visible silhouette from Reference Image 1.`
    });
  }
  const numbered = attachments.map((item, index) => ({ ...item, number: index + 1 }));
  const identities = visibleCharacters.map(({ character, actor }) => {
    const reference = numbered.find((item) => item.role === character.id);
    return `- ${character.name}: ${characterPlacement(actor)}. ${character.age}, ${character.skinTone}; ${character.facialFeatures}; ${character.hairstyle}; ${character.clothing}.${reference ? ` Match identity and wardrobe from Reference Image ${reference.number}.` : ''}`;
  });
  const prompt = [
    `Generate a single photorealistic 16:9 historical Buddhist-era ${locationSpec && locationSpec.id !== "palace-hall" ? locationSpec.name : "palace"} still, Shot ${String(index + 1).padStart(2, '0')}.`,
    'REFERENCES IN ORDER\n' + numbered.map((item) => `Reference Image ${item.number} — ${item.filename}. ${item.instruction}`).join('\n'),
    'CHARACTERS\n' + identities.join('\n'),
    'Preserve the blocking frame’s visible crop, eyelines and spatial relationships. Keep the visible characters in their assigned positions without swapping identities, copying studio poses, duplicating actors or adding people. Retain the throne, platform, steps, walls and pillars.',
    palaceLightingPrompt(camera, locationSpec?.lighting),
    'Realistic human anatomy, period-appropriate woven clothing and handcrafted surfaces. One continuous cinematic image without labels or watermarks.'
  ].join('\n\n');
  return { attachments: numbered, prompt };
}
