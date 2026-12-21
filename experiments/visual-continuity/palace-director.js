import { palaceScene, palaceDialogueCoverage } from './palace.js';
import { FRAME_STRATEGIES, SHOT_SIZES, VISUAL_TYPES, validDirectorRecommendation } from './director.js';

const ministerMarks = { near: [1, 0, 0], center: [1.35, 0, 0], far: [1.75, 0, 0] };
const angles = ['two-shot', 'king-ots', 'minister-ots'];
const allowedSizes = { 'two-shot': ['WIDE', 'FULL'], 'king-ots': ['MEDIUM', 'CLOSE_UP'], 'minister-ots': ['MEDIUM', 'CLOSE_UP'] };
const choice = (values) => ({ type: 'string', enum: values });
const text = { type: 'string' };

export const palaceDirectorSchema = {
  type: 'object', additionalProperties: false, required: ['shots'],
  properties: { shots: { type: 'array', minItems: 3, maxItems: 3, items: {
    type: 'object', additionalProperties: false,
    required: ['name', 'action', 'angle', 'shotSize', 'kingPlacement', 'kingPose', 'kingFacing', 'ministerStart', 'ministerEnd', 'ministerPose', 'ministerFacing', 'frameStrategy', 'visualType', 'directorReason'],
    properties: {
      name: text, action: text, angle: choice(angles), shotSize: choice(SHOT_SIZES),
      kingPlacement: choice(['throne']), kingPose: choice(['seated']), kingFacing: choice(['minister']),
      ministerStart: choice(Object.keys(ministerMarks)), ministerEnd: choice(Object.keys(ministerMarks)),
      ministerPose: choice(['standing']), ministerFacing: choice(['king']),
      frameStrategy: choice(FRAME_STRATEGIES), visualType: choice(VISUAL_TYPES), directorReason: text
    }
  } } }
};

export function palaceDirectorContext(spec) {
  return {
    id: spec.id, version: spec.version, name: spec.name, roomDimensions: spec.roomDimensions,
    elements: spec.elements.map(({ id, name, position, dimensions, visibilityId }) => ({ id, name, position, dimensions, visibilityId })),
    actors: palaceScene.actors.map(({ name, position, pose, rotationY }) => ({ name, position, pose, rotationY })),
    ministerMarks, allowedSizes
  };
}

export function palaceDirectorInstructions(script, context, previousShots = []) {
  return `Direct exactly three consecutive Palace dialogue shots for the supplied narrative. The approved location is immutable. Use only the provided location objects, character roles and marks. Start with a two-shot to establish the spatial relationship; choose one King OTS toward the Minister and one reverse Minister OTS toward the King in narrative order. All cameras stay on the same side of the conversation axis. Choose WIDE or FULL for the two-shot, MEDIUM or CLOSE_UP for OTS. The app resolves safe camera coordinates, orientation, eyelines and pose geometry. King remains physically seated on the throne facing Minister; Minister stands on a listed ground mark facing King. For each shot select Minister's start and end marks; the first start must be center and each next start must equal the preceding end. Keep dialogue mostly static unless the narrative justifies repositioning. START_ONLY and END_ONLY provide a single keyframe; START_END provides both and requires AI_VIDEO plus an actual mark change. MICRO_MOTION requires the same start/end mark, AI_VIDEO can depict a change. Recommend minimum necessary production cost. Explain the narrative/framing reason briefly. Return the specified structured shot choices only; never return any geometry, asset approvals or location edits. Previous plan is optional context for regeneration; make an independently appropriate plan without changing the location or the script. Narrative: ${JSON.stringify(script)}. Location context: ${JSON.stringify(context)}. Previous plan: ${JSON.stringify(previousShots)}.`;
}

function containsXZ(element, [x, , z], margin = 0) {
  return Math.abs(x - element.position[0]) <= element.dimensions[0] / 2 - margin &&
    Math.abs(z - element.position[2]) <= element.dimensions[2] / 2 - margin;
}

function resolveFrame(beat, mark, spec) {
  const floor = spec.elements.find((element) => element.name === 'Floor');
  const platform = spec.elements.find((element) => element.name === 'Platform');
  const seat = spec.elements.find((element) => element.name === 'Throne seat');
  const position = ministerMarks[mark];
  const king = palaceScene.actors[0];
  if (!floor || !platform || !seat || !position ||
    Math.abs(floor.position[1] + floor.dimensions[1] / 2 - position[1]) > 0.01 ||
    !containsXZ(floor, position, 0.4) || containsXZ(platform, position, -0.4) ||
    !containsXZ(seat, king.position, 0.1) ||
    Math.abs(platform.position[1] + platform.dimensions[1] / 2 - king.position[1]) > 0.01 ||
    Math.abs(seat.position[1] + seat.dimensions[1] / 2 - (king.position[1] + 0.45)) > 0.03) {
    throw Error('Palace actor placement does not match approved contact geometry.');
  }
  const actors = [king, { ...palaceScene.actors[1], position: [...position] }];
  const preset = beat.angle === 'two-shot' ? palaceScene.shot.camera : palaceDialogueCoverage[beat.angle === 'king-ots' ? 0 : 1].camera;
  const camera = { ...preset, position: [...preset.position], target: [...preset.target] };
  const delta = position[0] - ministerMarks.center[0];
  if (beat.angle === 'king-ots') camera.target[0] += delta;
  if (beat.angle === 'minister-ots') camera.position[0] += delta;
  if (beat.shotSize === 'FULL') camera.fov = 35;
  if (beat.shotSize === 'CLOSE_UP') camera.fov *= 0.82;
  if (!camera.position.every(Number.isFinite) || !camera.target.every(Number.isFinite) ||
    camera.position[2] <= 0 || camera.position[1] <= 0.4 || camera.position[1] >= spec.roomDimensions[1] ||
    !containsXZ(floor, camera.position, 0.1) || camera.fov < 25 || camera.fov > 65 ||
    spec.elements.some((element) => containsXZ(element, camera.position) &&
      Math.abs(camera.position[1] - element.position[1]) <= element.dimensions[1] / 2)) {
    throw Error('Palace camera violates the approved location bounds.');
  }
  return { actors, camera };
}

export function resolvePalaceDirectorShots(shots, spec) {
  if (!Array.isArray(shots) || shots.length !== 3 || shots[0]?.angle !== 'two-shot' ||
    new Set(shots.map((shot) => shot?.angle)).size !== 3) throw Error('Expected three dialogue coverage shots.');
  let previousMark = 'center';
  return shots.map((beat, index) => {
    if (!beat || typeof beat.name !== 'string' || !beat.name.trim() || beat.name.length > 100 ||
      typeof beat.action !== 'string' || !beat.action.trim() || beat.action.length > 1000 ||
      !angles.includes(beat.angle) || !allowedSizes[beat.angle].includes(beat.shotSize) ||
      beat.kingPlacement !== 'throne' || beat.kingPose !== 'seated' || beat.kingFacing !== 'minister' ||
      beat.ministerPose !== 'standing' || beat.ministerFacing !== 'king' ||
      !Object.hasOwn(ministerMarks, beat.ministerStart) || !Object.hasOwn(ministerMarks, beat.ministerEnd) ||
      beat.ministerStart !== previousMark || !validDirectorRecommendation(beat) ||
      (beat.ministerStart !== beat.ministerEnd && beat.visualType !== 'AI_VIDEO') ||
      (beat.frameStrategy === 'START_END' && beat.ministerStart === beat.ministerEnd)) throw Error(`Invalid Palace director shot ${index + 1}.`);
    previousMark = beat.ministerEnd;
    return { ...beat, start: resolveFrame(beat, beat.ministerStart, spec), end: resolveFrame(beat, beat.ministerEnd, spec) };
  });
}
