import { withAssetContext } from '../../lib/prompt-copy.ts';

export const FOREST_APPEARANCE = {
  name: 'Forest',
  setting: 'Historical South Asian Buddhist-era forest',
  style: 'Ultra photorealistic live-action historical drama still, authentic ancient South Asian woodland, natural textures, realistic soft daylight and shadows, restrained cinematic color grading.',
  description: 'A quiet, open woodland with mature South Asian broadleaf trees, irregular natural undergrowth, layered green foliage, dark brown bark, muted olive-green grasses and scattered moss. Warm beige and brown compacted earth, leaf litter, rough gray stone, organic bark and moss textures. Soft warm daylight filtered through foliage, grounded shadows, subtle atmospheric depth and a restrained natural color palette. Maintain believable native species, density, seasonal appearance and historical and regional authenticity; this forest contains no buildings or modern structures.'
};

export function locationReferencePrompt(location = FOREST_APPEARANCE) {
  const preset = 'Environment Material Reference: generate one reusable photorealistic 3×2 sheet of six equally sized close-up environment material and appearance samples, arranged in three columns and two rows. All six samples must belong to the same location, historical setting, region, season, lighting conditions and color palette. Select five distinct representative materials or environmental details from the location description, such as native vegetation, ground, stone, wood, architectural materials or surface textures where relevant. Use the sixth sample for natural lighting, color palette and atmosphere through a close-up of illuminated local surfaces. Adapt every sample to the actual location; do not introduce unrelated materials, architecture or biomes.';
  const facts = [
    `LOCATION: ${location.setting}`,
    `ENVIRONMENT APPEARANCE:\n${location.description}`,
    'COMPOSITION CONSTRAINTS:\n- Every panel must be a close-up material or appearance sample with no recognizable spatial layout, characters, prominent paths, story landmarks, horizons, strong vanishing points or wide establishing views. No dominant focal point, text, labels or watermarks.'
  ].join('\n\n');
  return withAssetContext(facts, preset, location.style);
}
