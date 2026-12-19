import { landmark, location, waypoint } from './location.js';
import originalShots from './shots.json';
import { directorRecommendation, SHOT_SIZES } from './director.js';

export const TEST_SCRIPT = 'A man walks along the forest path, approaches a large rock, passes it, continues toward a tree, and stops beneath the tree.';

const add = (a, b) => a.map((value, index) => value + b[index]);
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const unit = (vector) => {
  const length = Math.hypot(...vector);
  return length ? vector.map((value) => value / length) : [0, 0, 0];
};
const dot = (a, b) => a.reduce((total, value, index) => total + value * b[index], 0);
const round = (value) => Math.round(value * 1000) / 1000;

function camerasFor(point, facing) {
  const oldIndex = ['approach-rock', 'pass-rock', 'toward-tree'].indexOf(point.id);
  if (oldIndex !== -1 && Math.abs(facing[0]) < 0.01 && facing[2] > 0) {
    const old = originalShots[oldIndex];
    const offset = subtract(point.position, old.character.position);
    return Object.fromEntries(Object.entries(old.cameras).map(([name, view]) => [name, {
      position: add(view.position, offset), target: add(view.target, offset), fov: view.fov
    }]));
  }
  const right = [facing[2], 0, -facing[0]];
  const fromLocal = (x, y, z) => add(point.position, [right[0] * x + facing[0] * z, y, right[2] * x + facing[2] * z]);
  const target = add(point.position, [0.65, 1.9, 0]);
  return {
    front: { position: fromLocal(-3, 2.7, 6), target, fov: 48 },
    side: { position: fromLocal(-7, 2.6, -2), target, fov: 48 },
    rear: { position: fromLocal(-1.5, 2.4, -6), target, fov: 48 }
  };
}

function frameCameras(cameras, point, shotSize) {
  if (!shotSize || shotSize === 'WIDE') return cameras;
  const { height, distance } = {
    FULL: { height: 0.98, distance: 3.2 },
    MEDIUM: { height: 1.48, distance: 1.65 },
    CLOSE_UP: { height: 1.79, distance: 0.68 }
  }[shotSize];
  const target = add(point.position, [0, height, 0]);
  return Object.fromEntries(Object.entries(cameras).map(([name, view]) => {
    const offset = subtract(view.position, point.position);
    const direction = unit([offset[0], 0, offset[2]]);
    const position = add(target, [direction[0] * distance, distance * 0.08, direction[2] * distance]);
    return [name, { position, target, fov: view.fov }];
  }));
}

export function buildPlan(script, beats, provider, characters = []) {
  if (!Array.isArray(beats) || !beats.length || beats.length > 4) throw new Error('Expected one to four shot beats.');
  const positions = new Map();
  const shots = beats.map((beat, index) => {
    const identity = characters.find((character) => character.id === beat.characterId);
    if (characters.length && !identity) throw new Error('Planner returned an unknown character ID.');
    const characterKey = beat.characterId ?? 'placeholder';
    const previous = positions.get(characterKey);
    const start = previous?.position ?? waypoint('entrance').position;
    const previousFacing = previous?.facing ?? [0, 0, 1];
    const point = waypoint(beat.waypointId);
    const object = landmark(beat.landmarkId);
    if (!point || !object?.major || !['walking', 'standing'].includes(beat.pose) || !['front', 'side', 'rear'].includes(beat.camera) || !beat.action?.trim()) {
      throw new Error('Planner returned a beat outside the location registry.');
    }
    if (beat.shotSize !== undefined && !SHOT_SIZES.includes(beat.shotSize)) throw new Error('Invalid director shot size.');
    const end = point.position;
    const travel = unit(subtract(end, start));
    const facing = travel.some(Boolean) ? travel : previousFacing;
    const moving = travel.some(Boolean);
    const endPose = moving ? beat.pose : 'standing';
    const startPose = moving ? previous?.pose ?? 'walking' : 'standing';
    const stride = index % 2 ? -0.5 : 0.5;
    const startStride = startPose === 'standing' ? 0 : previous?.stride ?? -stride;
    const shot = {
      id: index + 1, description: beat.action, characterId: beat.characterId, identity,
      ...directorRecommendation(beat),
      character: {
        startPosition: [...start], endPosition: [...end], position: [...end], facing: facing.map(round), movementDirection: travel.map(round),
        rotationY: Math.atan2(facing[0], facing[2]), pose: endPose,
        stride: endPose === 'standing' ? 0 : stride, startPose, startStride
      },
      waypointId: point.id, landmarkId: object.id,
      shotSize: beat.shotSize, defaultCamera: beat.camera, cameras: frameCameras(camerasFor(point, facing), point, beat.shotSize)
    };
    positions.set(characterKey, { position: end, facing, pose: endPose, stride: shot.character.stride });
    return shot;
  });
  return { provider, script, location, characters, shots };
}

export function shotFrame(shot, phase = 'start') {
  const start = phase === 'start';
  const character = {
    ...shot.character,
    position: start ? shot.character.startPosition : shot.character.endPosition,
    pose: start ? shot.character.startPose : shot.character.pose,
    stride: start ? shot.character.startStride : shot.character.stride
  };
  const offset = subtract(character.position, shot.character.endPosition);
  const cameras = Object.fromEntries(Object.entries(shot.cameras).map(([name, view]) => [name, {
    position: add(view.position, offset), target: add(view.target, offset), fov: view.fov
  }]));
  const object = landmark(shot.landmarkId);
  const relative = subtract(object.position, character.position);
  const along = dot(relative, character.facing);
  const distance = Math.hypot(relative[0], relative[2]);
  const underTree = object.id === 'destination-tree' && Math.hypot(...subtract(character.position, waypoint('under-tree').position)) < 0.15;
  const landmarkRelationship = underTree
    ? `The character is beneath the canopy of the ${object.name}, beside its trunk.`
    : `${object.name} is ${along > 0.6 ? 'ahead of' : along < -0.6 ? 'behind' : 'beside'} the character.`;
  return { ...shot, character, cameras, keyframePhase: phase, landmarkRelationship, landmarkDistance: round(distance) };
}
