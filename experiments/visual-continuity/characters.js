import { withAssetContext } from '../../lib/prompt-copy.ts';
import { CHARACTER_FRONT_REFERENCE_PRESET } from '../../lib/constants/system-prompts.ts';
import { SACRED_HISTORICAL_CHARACTER_STYLE } from '../../lib/constants/visual-styles.ts';

export function characterIdentity(character) {
  return `${character.name}${character.knownIdentity ? ` (${character.knownIdentity})` : ''}, apparent age: ${character.age}; facial features: ${character.facialFeatures}; body proportions: ${character.bodyProportions}; hairstyle: ${character.hairstyle}; skin tone: ${character.skinTone}; clothing: ${character.clothing}.`;
}

export function characterReferencePrompt(character) {
  const identity = [
    `CHARACTER: ${character.name}`,
    character.knownIdentity ? `KNOWN IDENTITY: ${character.knownIdentity}` : null,
    `IDENTITY LOCK:\n- Apparent age: ${character.age}\n- Facial features: ${character.facialFeatures}\n- Build and proportions: ${character.bodyProportions}\n- Hairstyle: ${character.hairstyle}\n- Skin tone: ${character.skinTone}`,
    `WARDROBE LOCK:\n- ${character.clothing}`,
    'VARIABLE:\n- Expression, pose and gaze direction may vary between shots; retain the locked identity and clothing.'
  ].filter(Boolean).join('\n\n');
  return withAssetContext(identity, CHARACTER_FRONT_REFERENCE_PRESET, SACRED_HISTORICAL_CHARACTER_STYLE.trim());
}
