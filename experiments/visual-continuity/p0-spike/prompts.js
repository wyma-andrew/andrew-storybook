// P0 throwaway spike: material sheet, character and shot prompts. No hardcoded era, place or role words.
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

const POSE_TEXT = { stand: 'standing', 'sit-seat': 'sitting on a seat', 'sit-floor': 'sitting cross-legged', kneel: 'kneeling', walk: 'walking', lie: 'lying down' };
const screenText = (actor) => `${actor.name} (${POSE_TEXT[actor.pose] ?? actor.pose}, ${actor.view}) in the ${actor.screen}`;

export function shotPrompt({ shot, space, observation, includeMaster }) {
  const visible = observation.actors.filter((actor) => actor.inFrame);
  const references = [
    'Image 1: 3D blocking frame — follow its camera angle, lens, framing, character positions, poses and the placement of every structure exactly. Its grey and coloured blocks are placeholders, not final materials.',
    ...visible.map((actor, index) => `Image ${index + 2}: identity reference for ${actor.name} — match face, body, costume and colours only; ignore its pose and background.`),
    `Image ${visible.length + 2}: Environment Material Reference sheet — use only for surface materials, colours and wear; it has no layout.`,
  ];
  if (includeMaster) references.push(`Image ${visible.length + 3}: location photograph — appearance and atmosphere only; do not copy its camera angle or composition.`);
  return `${STYLE}
${shot.action}
Composition: ${visible.map(screenText).join('; ')}. ${observation.actors.some((actor) => actor.occluded) ? 'Partly hidden characters stay partly hidden. ' : ''}
Setting: ${space.setting === 'interior' ? 'interior' : 'exterior'} location; keep every structure where the blocking frame shows it, rendered with the reference materials.
Lighting: ${space.lightingNote ?? observation.keyLight}
References:
${references.join('\n')}
Do not add extra people, text, frames or watermarks.`;
}
