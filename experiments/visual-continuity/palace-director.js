import { palaceScene, palaceDialogueCoverage } from './palace.js';
import { FRAME_STRATEGIES, SHOT_SIZES, VISUAL_TYPES, validDirectorRecommendation } from './director.js';

const ministerMarks = { near: [1, 0, 0], center: [1.35, 0, 0], far: [1.75, 0, 0] };
const angles = ['two-shot', 'king-ots', 'minister-ots'];
export const BIMBISARA_DIALOGUE_LOCATION_ID = 'bimbisara-royal-audience-chamber-candidate';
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
  const dialogue = spec.id !== 'palace-hall' ? audienceChamberBlocking(spec) : { actors: palaceScene.actors, ministerMarks };
  return {
    id: spec.id, version: spec.version, name: spec.name, roomDimensions: spec.roomDimensions,
    elements: spec.elements.map(({ id, name, position, dimensions, visibilityId }) => ({ id, name, position, dimensions, visibilityId })),
    actors: dialogue.actors.map(({ name, position, pose, rotationY }) => ({ name, position, pose, rotationY })),
    ministerMarks: dialogue.ministerMarks, allowedSizes
  };
}

export function palaceDirectorInstructions(script, context, previousShots = []) {
  return `Direct exactly three consecutive Palace dialogue shots for the supplied narrative. The approved location is immutable. Use only the provided location objects, character roles and marks. ${context.roles ? `King and Minister are role slots: King is ${context.roles.King}; Minister is ${context.roles.Minister}. Use the characters' real names in shot names and actions. ` : ''}Start with a two-shot to establish the spatial relationship; choose one King OTS toward the Minister and one reverse Minister OTS toward the King in narrative order. All cameras stay on the same side of the conversation axis. Choose WIDE or FULL for the two-shot, MEDIUM or CLOSE_UP for OTS. The app resolves safe camera coordinates, orientation, eyelines and pose geometry. King remains physically seated on the throne facing Minister; Minister stands on a listed ground mark facing King. For each shot select Minister's start and end marks; the first start must be center and each next start must equal the preceding end. Keep dialogue mostly static unless the narrative justifies repositioning. START_ONLY and END_ONLY provide a single keyframe; START_END provides both and requires AI_VIDEO plus an actual mark change. MICRO_MOTION requires the same start/end mark, AI_VIDEO can depict a change. Recommend minimum necessary production cost. Explain the narrative/framing reason briefly. Return the specified structured shot choices only; never return any geometry, asset approvals or location edits. Previous plan is optional context for regeneration; make an independently appropriate plan without changing the location or the script. Narrative: ${JSON.stringify(script)}. Location context: ${JSON.stringify(context)}. Previous plan: ${JSON.stringify(previousShots)}.`;
}

function containsXZ(element, [x, , z], margin = 0) {
  return Math.abs(x - element.position[0]) <= element.dimensions[0] / 2 - margin &&
    Math.abs(z - element.position[2]) <= element.dimensions[2] / 2 - margin;
}

function audienceChamberBlocking(spec) {
  const get = (id) => spec.elements.find((element) => element.id === id);
  const floor = get('floor'), platform = get('dais-platform'), seat = get('throne-seat'), base = get('throne-base'), back = get('throne-back');
  const side = Math.sign(seat?.position[0] ?? 0);
  const facing = side > 0 ? Math.PI : 0;
  if (!floor || !platform || !seat || !base || !back || !side ||
    Math.sign(platform.position[0]) !== side ||
    [floor, platform].some(element => element.rotation.some(value => Math.abs(value) > 0.001)) ||
    [base, seat, back].some((element) => Math.abs(element.rotation[1] - facing) > 0.001 ||
      Math.abs(element.rotation[0]) > 0.001 || Math.abs(element.rotation[2]) > 0.001)) {
    throw Error('Approved chamber requires a side-mounted inward-facing throne.');
  }
  const floorTop = floor.position[1] + floor.dimensions[1] / 2;
  const platformTop = platform.position[1] + platform.dimensions[1] / 2;
  const seatTop = seat.position[1] + seat.dimensions[1] / 2;
  const kingPosition = [seat.position[0], seatTop - 0.45, seat.position[2]];
  const center = platform.position[0] - side * platform.dimensions[0] / 2 - side * 1.35;
  const marks = { near: [center + side * 0.45, floorTop, seat.position[2]], center: [center, floorTop, seat.position[2]], far: [center - side * 0.45, floorTop, seat.position[2]] };
  const seatGap = kingPosition[1] - platformTop;
  if (!containsXZ(platform, base.position, 0) ||
    base.dimensions[0] / 2 + Math.abs(base.position[0] - platform.position[0]) > platform.dimensions[0] / 2 + 0.01 ||
    base.dimensions[2] / 2 + Math.abs(base.position[2] - platform.position[2]) > platform.dimensions[2] / 2 + 0.01 ||
    seat.dimensions[0] + back.dimensions[0] > base.dimensions[0] + 0.01 ||
    seat.dimensions[2] > base.dimensions[2] + 0.01 || back.dimensions[2] > base.dimensions[2] + 0.01 ||
    !containsXZ(base, seat.position) || !containsXZ(base, back.position) ||
    !containsXZ(seat, kingPosition, 0.1) || !containsXZ(platform, kingPosition, 0.1) ||
    Math.abs(base.position[1] - base.dimensions[1] / 2 - platformTop) > 0.01 ||
    Math.abs(seat.position[1] - seat.dimensions[1] / 2 - (base.position[1] + base.dimensions[1] / 2)) > 0.01 ||
    Math.abs(back.position[1] - back.dimensions[1] / 2 - (base.position[1] + base.dimensions[1] / 2)) > 0.01 ||
    Math.abs(seat.position[0] + side * seat.dimensions[0] / 2 - (back.position[0] - side * back.dimensions[0] / 2)) > 0.01 ||
    Math.abs(back.position[2] - seat.position[2]) > 0.01 || seatGap < -0.03 || seatGap > 0.20 ||
    Object.values(marks).some((mark) => !containsXZ(floor, mark, 0.4) ||
      spec.elements.some((element) => element !== floor && containsXZ(element, mark, -0.35) && element.position[1] + element.dimensions[1] / 2 > floorTop + 0.05))) {
    throw Error('Audience chamber seating or standing marks do not fit the approved geometry.');
  }
  const actors = [
    { ...palaceScene.actors[0], position: kingPosition, rotationY: -side * Math.PI / 2 },
    { ...palaceScene.actors[1], position: marks.center, rotationY: side * Math.PI / 2 }
  ];
  return { floor, actors, ministerMarks: marks, seatedFootClearance: seatGap };
}

export function bimbisaraPlacementInspection(spec) {
  const { seatedFootClearance, ministerMarks } = audienceChamberBlocking(spec);
  return { seatedFootClearance, ministerMarks };
}

function resolveAudienceChamberFrame(beat, mark, spec) {
  const { floor, actors: defaults, ministerMarks: marks } = audienceChamberBlocking(spec);
  const king = defaults[0];
  const minister = { ...defaults[1], position: marks[mark] };
  const [kx, ky, kz] = king.position;
  const [mx, my, mz] = minister.position;
  const distance = Math.abs(kx - mx);
  const side = Math.sign(kx - mx);
  const centerX = (kx + mx) / 2;
  const camera = beat.angle === 'two-shot'
    ? { position: [centerX, (ky + my) / 2 + 1.85, kz + Math.max(3.8, distance * 1.55)], target: [centerX, 1.1, kz], fov: beat.shotSize === 'FULL' ? 38 : 46 }
    : beat.angle === 'king-ots'
      ? { position: [kx + side * 0.86, ky + 1.37, kz + 0.87], target: [mx, my + 1.34, mz - 0.45], fov: beat.shotSize === 'CLOSE_UP' ? 32 : 42 }
      : { position: [mx - side * 0.86, my + 1.75, mz + 0.87], target: [kx, ky + 1.05, kz - 0.35], fov: beat.shotSize === 'CLOSE_UP' ? 32 : 42 };
  if (camera.position[2] <= kz || !containsXZ(floor, camera.position, 0.1) ||
    camera.position[1] <= floor.position[1] + floor.dimensions[1] / 2 || camera.position[1] >= spec.roomDimensions[1] ||
    spec.elements.some((element) => containsXZ(element, camera.position, -0.02) &&
      Math.abs(camera.position[1] - element.position[1]) <= element.dimensions[1] / 2 + 0.02)) {
    throw Error('Audience chamber camera intersects the approved location.');
  }
  return { actors: [king, minister], camera };
}

export function createAudienceChamberDialogueScene(spec) {
  const view = resolveAudienceChamberFrame({ angle: 'two-shot', shotSize: 'WIDE' }, 'center', spec);
  return { location: spec.name, objects: [], actors: view.actors, shot: { name: 'Dialogue blocking', camera: view.camera } };
}

export const createBimbisaraDialogueScene = createAudienceChamberDialogueScene;

function resolveFrame(beat, mark, spec) {
  if (spec.id !== 'palace-hall') return resolveAudienceChamberFrame(beat, mark, spec);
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
