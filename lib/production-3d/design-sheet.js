import { isNaturalLocation } from './environment.js';
import { naturalSurface } from './natural-geometry.js';
import { materialSheetPrompt, referenceFileName } from './prompts.js';
import { cameraLabel } from './visibility.js';

const PLACE_WORD = 'left|right|front|rear|back|middle|centre|center|near|far|hidden|first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|\\d+';
const LEADING = new RegExp(`^(?:(?:${PLACE_WORD})\\s+)+(?=\\S)`, 'i');
const TRAILING = new RegExp(`(?:\\s+(?:${PLACE_WORD}))+$`, 'i');

const ELEMENTS = [
  ['pillar', 'one whole post or pillar, from its foot to its top'],
  ['beam', 'a short joined section showing each type of beam and rafter'],
  ['roof', 'one section of the roof with its edge'],
  ['ceiling', 'one section of the ceiling or roof underside'],
  ['wall', 'one section of each type of wall'],
  ['door', 'one whole door or gate'],
  ['railing', 'one section of the railing'],
  ['platform', 'one corner of the raised floor with its edge, and its step if it has one'],
  ['ground', 'one flat sample of the floor'],
  ['seat', 'one whole seat'],
];

/** Built places get a sheet of isolated building elements. Natural ones keep the material swatches. */
export const usesDesignSheet = space => !isNaturalLocation(space);

const elementName = part => cameraLabel(part.name).replace(TRAILING, '').replace(LEADING, '');
export const partMaterial = (space, part) => space.surfaceMaterials?.[part.materialIndex]?.trim().replace(/\.$/, '') ?? '';

/** @param {{ name: string, material: string }[]} surfaces */
export function surfaceText(surfaces, most = 4) {
  const names = new Map();
  for (const { name, material } of surfaces) names.set(material, (names.get(material) ?? new Map()).set(name.toLowerCase(), name));
  return [...names].map(([material, group]) => `${[...group.values()].slice(0, most).join(', ')}${material ? `: ${material}` : ''}`).join('; ');
}

/** @param {import('./model').Space} space @param {import('./model').Space['parts'][number]} part */
export const partSurface = (space, part) => ({ name: elementName(part), material: partMaterial(space, part) });

/** The prompt for the one appearance sheet of a location. @param {Pick<import('./model').Version, 'space' | 'references'>} version */
export function locationSheetPrompt({ space, references }) {
  if (!usesDesignSheet(space)) return materialSheetPrompt(space);
  const elements = ELEMENTS.flatMap(([kind, view]) => {
    const parts = space.parts.filter(part => part.kind === kind && !naturalSurface(part));
    return parts.length ? [`${view}. ${surfaceText(parts.map(part => partSurface(space, part)))}`] : [];
  });
  const photo = references[0] ? `${referenceFileName(`${space.name}-${references[0].direction || 'master'}`)}.jpg` : '';
  return `Architecture design sheet, 16:9, photorealistic: ${elements.length} separate isolated building elements in a tidy grid of up to 3 columns, on a plain neutral grey background, even diffuse light.
All elements belong to one place. ${space.appearanceSummary}
${photo ? `Use the attached location photo (${photo}) only as the source of each element's exact shape, proportions, joinery, carving, material, color and wear. Ignore its camera angle, composition and lighting.\n` : ''}Elements:
${elements.map((text, index) => `${index + 1}. ${text}.`).join('\n')}
Show each element once, complete, from the front at a slight three-quarter angle, not touching the others. Add no carving, ornament or element that is not ${photo ? 'in the photo or ' : ''}listed here.
No complete building, room, landscape, horizon, sky, trees, people, labels, numbers or text.`;
}
