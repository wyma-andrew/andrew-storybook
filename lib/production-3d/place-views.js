import { drawnParts } from './backdrop.js';
import { periodText, SETTLED, situationText } from './period-guide.js';
import { referenceFileName } from './prompts.js';
import { cameraLabel, visibleObject } from './visibility.js';

/** The frames that become photos of a place. */
export const PHOTO_VIEWS = ['Front', 'Back'];

/** From high up, a near limit of a few centimetres leaves too little depth precision to draw a road lying on the ground. */
const HIGH_NEAR = 2;

/** `view` is one of the photo views, or Above. @param {import('./model').Space} space @param {string} view */
export function placeCamera(space, view) {
  const { position, target, fov } = space.analysisCamera;
  if (view === 'Front') return space.analysisCamera;
  if (view === 'Back' && space.reverseCamera) return space.reverseCamera;
  const [dx, dz] = [target[0] - position[0], target[2] - position[2]], length = Math.hypot(dx, dz) || 1;
  const ahead = [dx / length, dz / length], reach = Math.min(length, 20);
  const middle = [position[0] + ahead[0] * reach, position[2] + ahead[1] * reach];
  if (view === 'Above') return { position: [middle[0] - ahead[0] * 45, 50, middle[1] - ahead[1] * 45], target: [middle[0], 0, middle[1]], fov: 50, near: HIGH_NEAR };
  const height = Math.min(position[1], 2.2);
  return { position: [middle[0], height, middle[1]], target: [middle[0] - ahead[0] * 20, height, middle[1] - ahead[1] * 20], fov: Math.max(fov, 50) };
}

export const placeFrameName = (space, view) => `${referenceFileName(`${space.name}-3D-${view}`)}.png`;

/**
 * Turns one 3D view of a designed place into its photo. The photo gives materials and style. It never changes the 3D.
 * @param {Pick<import('./model').Version, 'space' | 'references'>} version @param {string} view @param {any[]} seen Objects of the drawn frame @param {string} [period] @param {string} [situation]
 */
export function locationPhotoPrompt({ space, references }, view, seen = [], period, situation) {
  const names = new Map();
  for (const object of seen) {
    const part = drawnParts(space).find(item => item.id === object.id);
    if (!part || part.kind === 'opening' || !visibleObject(object)) continue;
    const name = cameraLabel(part.name);
    names.set(name.toLowerCase(), name);
  }
  const other = references.find(ref => ref.direction !== view);
  const background = periodText({ period, space, seen, settled: other ? SETTLED.photo : [] });
  return [
    `Photorealistic empty location, 16:9, cinematic natural color. ${space.appearanceSummary}`,
    ...(situation?.trim() ? [situationText(situation)] : []),
    `Use the attached 3D blocking frame (${placeFrameName(space, view)}) as the exact layout: same camera angle, horizon, and the same position, size, outline and number of every building, object and open space.`,
    'Its shapes are simplified stand-ins. Render each one as the real thing its name says, with real construction, roof, joinery, texture and wear. Dark patches mark doors and windows. Leave no plain block, slab, cylinder or low-polygon surface.',
    ...(names.size ? [`In this view: ${[...names.values()].join('; ')}.`] : []),
    ...(space.surfaceMaterials.length ? [`Materials: ${space.surfaceMaterials.map(item => item.trim().replace(/\.$/, '')).join('; ')}.`] : []),
    ...(other ? [`The other attached photo (${referenceFileName(`${space.name}-${other.direction}`)}.jpg) shows the opposite side of the same place. Take only materials, building style, colors and light quality from it, never its layout or camera.`] : []),
    ...(background ? [background] : []),
    'Keep paths and open ground clear. Add no building or large object that is not in the frame. No people, animals, text or labels.',
  ].join('\n');
}
