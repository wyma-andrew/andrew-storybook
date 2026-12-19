import { characterIdentity } from './characters.js';
import { referenceAttachments } from './reference-filenames.js';

export function keyframeState(shot, observation) {
  const { position, pose } = shot.character;
  return {
    phase: shot.keyframePhase ?? 'end',
    position,
    pose,
    expression: 'neutral',
    facing: observation.cameraRelativeFacing,
    movementDirection: pose === 'standing' ? 'stationary' : observation.cameraRelativeMovement,
    landmarkRelationship: shot.landmarkRelationship
  };
}

export function flowPrompt(shot, observation, { characterReferenceAttached = true, environmentReferenceAttached = false, environmentReferenceFilename, startReferenceAttached = false, characters = [], cameraPreset = shot.defaultCamera } = {}) {
  const attachments = referenceAttachments(shot, characters, cameraPreset, { characterReferenceAttached, environmentReferenceAttached, environmentReferenceFilename, startReferenceAttached });
  const { framing, majorLandmarks } = observation;
  const state = keyframeState(shot, observation);
  const standing = state.pose === 'standing';
  const name = shot.identity?.name ?? 'the character';
  const shotSizes = { WIDE: 'Wide shot', FULL: 'Full shot', MEDIUM: 'Medium shot', CLOSE_UP: 'Close-up' };
  const shotSize = shotSizes[shot.shotSize] ?? (framing.fullBody ? (framing.characterHeightPercent <= 50 ? 'Wide full-body shot' : 'Full-body shot') : 'Match the visible character crop');
  const descriptions = {
    blocking: 'Primary spatial reference: preserve camera angle, composition, shot size, perspective and scene depth, character placement, relative scale, pose and orientation, path direction and layout, and story-critical landmark positions. Translate primitive geometry into realistic materials and anatomy.',
    character: `Preserve ${name}'s identity, facial features, hairstyle, body characteristics and wardrobe from this image. Reference Image 1 controls pose, placement, apparent scale and framing.`,
    location: 'Use this Environment Material Reference sheet across shots in the same location for environmental materials, vegetation, textures, color palette, lighting and atmosphere only. Reference Image 1 exclusively controls spatial layout, camera composition, perspective, framing, character placement, relative scale, path direction and landmark positions. Never derive spatial composition from the material sheet. The final shot must be a single continuous cinematic image; never reproduce the material sheet’s grid, panels, borders or sample arrangement.',
    start: 'Approved realistic start frame: preserve character identity, wardrobe, landmark appearance, lighting and atmosphere across the transition. The End Frame 3D blocking image (Reference Image 1) controls the ending pose, position, direction, perspective, scale, framing and spatial layout.'
  };
  const visible = majorLandmarks.filter((item) => item.status === 'visible');
  const hidden = majorLandmarks.filter((item) => item.status !== 'visible');
  const describe = (item) => `${item.name} (${item.screenX < 33 ? 'frame left' : item.screenX > 67 ? 'frame right' : 'center'})`;
  const relationship = visible.some((item) => item.id === shot.landmarkId) ? state.landmarkRelationship : '';
  return [
    `Generate a photorealistic cinematic historical Buddhist 16:9 still for Shot ${shot.id}, ${state.phase} frame.`,
    `ATTACH REFERENCES IN THIS ORDER\n${attachments.map((item) => `Reference Image ${item.number} — ${item.filename} (${item.label}). ${descriptions[item.role]}`).join('\n')}`,
    !characterReferenceAttached && `CHARACTER IDENTITY\n${shot.identity ? characterIdentity(shot.identity) : 'A single adult man in simple saffron-colored historical clothing.'}`,
    `KEYFRAME\n${name} is ${standing ? 'standing still with feet grounded' : 'in the frozen walking stride shown in the blocking image'} in the historical forest. ${state.facing}. ${standing ? 'Stationary.' : `Walking direction: ${state.movementDirection}.`} Neutral expression, gaze follows the visible head direction. ${relationship}`.trim(),
    `FRAMING\n${shotSize}; ${framing.fullBody ? 'keep the full body visible' : 'preserve the visible crop or occlusion shown in the blocking image'}. ${framing.characterHeightPercent > 0 ? `The visible character occupies approximately ${framing.characterHeightPercent}% of the entire frame height in the selected blocking frame; use this as an approximate composition target.` : 'Keep the character unseen as shown in the blocking frame.'} Preserve Reference Image 1's intended shot size, camera distance, angle, perspective, horizon and negative space. Avoid zooming in, reframing or enlarging the main character to emphasize the subject.`,
    `SPATIAL CONTINUITY\nPreserve the path and relative positions of major landmarks. ${visible.length ? `Visible: ${visible.map(describe).join('; ')}. ` : ''}${hidden.length ? `Keep ${hidden.map((item) => `${item.name} (${item.status})`).join('; ')} unseen as in the blocking image. ` : ''}Maintain consistent location appearance, materials, vegetation density and lighting across the sequence. Allow natural variations in ordinary foliage, grass, surface textures, fabric folds and minor pose details while preserving the story-critical spatial relationships. Prioritize cinematic quality and narrative continuity over pixel-perfect reproduction.`,
    'RELATIVE SCALE AND PERSPECTIVE\nMaintain physically plausible proportions among characters, trees, buildings, doorways, landmarks and other objects wherever present. Their apparent sizes must follow physical dimensions, distance from the camera, scene depth and the perspective of Reference Image 1. Characters at similar camera distances should retain proportionate heights consistent with their actual physiques; distant subjects should appear smaller than comparable foreground subjects. Preserve natural object proportions and depth. Never enlarge the main character independently of the scene just because they are the focal subject.',
    'STYLE\nPhotorealistic live-action historical Buddhist storytelling, natural skin and woven fabric, soft believable daylight, realistic stone and foliage, restrained cinematic grading. Preserve the visible pose and direction. No extra people, mirrored framing, text or watermarks.'
  ].filter(Boolean).join('\n\n');
}
