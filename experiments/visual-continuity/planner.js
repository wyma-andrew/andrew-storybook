import { landmark, location, waypoint } from './location.js';
import originalShots from './shots.json';
import { directorRecommendation } from './director.js';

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
      defaultCamera: beat.camera, cameras: camerasFor(point, facing)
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
