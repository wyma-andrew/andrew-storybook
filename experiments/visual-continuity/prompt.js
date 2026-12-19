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

export function flowPrompt(shot, observation, { characterReferenceAttached = true, environmentReferenceAttached = false, startReferenceAttached = false, characters = [], cameraPreset = shot.defaultCamera } = {}) {
  const attachments = referenceAttachments(shot, characters, cameraPreset, { characterReferenceAttached, environmentReferenceAttached, startReferenceAttached });
  const { framing, majorLandmarks } = observation;
  const state = keyframeState(shot, observation);
  const standing = state.pose === 'standing';
  const name = shot.identity?.name ?? 'the character';
  const descriptions = {
    blocking: 'Primary reference: strictly preserve composition, character position and scale, pose, facing, camera framing, path layout and story-critical landmarks. Translate the primitive geometry into realistic materials and anatomy.',
    character: `Preserve ${name}'s identity and wardrobe from this image. Use Reference Image 1 for pose and framing.`,
    location: 'Use only for landmark appearance, materials, vegetation, lighting and atmosphere. The blocking image determines composition and spatial placement.',
    start: 'Approved realistic start frame: preserve character identity, wardrobe, landmark appearance, lighting and atmosphere across the transition. The End Frame 3D blocking image (Reference Image 1) controls the ending pose, position, direction, framing and spatial layout.'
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
    `FRAMING\n${framing.fullBody ? 'Full-body composition' : 'Match the visible character crop'}; character occupies approximately ${framing.characterHeightPercent}% of frame height. Match Reference Image 1's camera angle, perspective, framing and negative space.`,
    `SPATIAL CONTINUITY\nPreserve the path and relative positions of major landmarks. ${visible.length ? `Visible: ${visible.map(describe).join('; ')}. ` : ''}${hidden.length ? `Keep ${hidden.map((item) => `${item.name} (${item.status})`).join('; ')} unseen as in the blocking image. ` : ''}Allow natural variations in ordinary trees, foliage, grass, vegetation and surface textures.`,
    'STYLE\nPhotorealistic live-action historical Buddhist storytelling, natural skin and woven fabric, soft believable daylight, realistic stone and foliage, restrained cinematic grading. Preserve the visible pose and direction. No extra people, mirrored framing, text or watermarks.'
  ].filter(Boolean).join('\n\n');
}
