import { expect, it } from 'vitest';
import { DIRECTOR_SKILLS } from './director-skills/index.ts';
import { STORY } from './director-skills/story.ts';
import { CAMERA } from './director-skills/camera.ts';
import { BLOCKING } from './director-skills/blocking.ts';
import { EMOTION } from './director-skills/emotion.ts';
import { SPACE } from './director-skills/space.ts';
import { LIGHT } from './director-skills/light.ts';
import { handConflicts } from './continuity.js';
import { CAMERA_RULE, mergeScenes, planContext } from './model.ts';
import { shotPrompt } from './prompts.js';
import { resolveShot } from './shot.js';
import { compileSpace } from './space.js';

const skills = { STORY, CAMERA, BLOCKING, EMOTION, SPACE, LIGHT };
const partsOf = skill => skill.match(/^[A-Z ]+\. Craft: ([^\n]+)\nHere: ([^\n]+)$/)?.slice(1) ?? [];

const box = (id, kind, position, dimensions) => ({ id, name: id, kind, shape: 'box', position, dimensions, yawDeg: 0 });
const space = compileSpace({ setting: 'exterior', bounds: [40, 6, 40], appearanceSummary: 'Plain yard.', parts: [
  box('ground', 'ground', [0, -0.05, 0], [40, 0.1, 40]),
  box('table', 'prop', [0, 0.4, 0], [1.6, 0.8, 1]),
  box('crate', 'prop', [8, 0.5, 3], [1, 1, 1]),
  box('step', 'platform', [-8, 0.1, 0], [3, 0.2, 3]),
] }, 'yard', 'Yard');
const characters = ['a', 'b', 'c'].map(id => ({ id, name: `Person ${id}` }));
const props = [{ id: 'bowl', name: 'Bowl', description: '', handheld: { shape: 'vessel', size: 0.25, grip: 'two-hands', color: '' } }];
const actor = (characterId, partId, placement, facingId = '', extra = {}) => ({ characterId, partId, placement, pose: 'stand', facingId, ...extra });
const shot = (extra = {}) => ({ id: 's', action: 'Waits.', unshown: [], type: 'wide', focusId: '', shoulderId: '', yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: 2, ...extra });
const scene = (actors, extra = {}) => ({ id: 'scene', locationId: 'yard', versionId: 'v1', action: '', dialogue: '', lighting: 'Morning sun.', actors, shots: [], ...extra });
const resolve = (actors, extra) => resolveShot(space, scene(actors), shot(extra), characters, props);
const apart = ([one, two]) => Math.hypot(one.position[0] - two.position[0], one.position[2] - two.position[2]);
const pair = [actor('a', 'crate', 'left', 'b'), actor('b', 'crate', 'left', 'a')];
const production = () => ({ version: 2, script: '', extractedScript: '', characterImages: {}, characters, props, scenes: [], locations: [{ id: 'yard', name: 'Yard', description: '', references: [], versions: [{ id: 'v1', space, references: [] }] }] });

it('holds six skills once each, as advice and system facts', () => {
  for (const [name, skill] of Object.entries(skills)) {
    expect(DIRECTOR_SKILLS.split(skill), name).toHaveLength(2);
    const [craft, here] = partsOf(skill);
    expect(craft, name).toBeTruthy();
    expect(here, name).toBeTruthy();
    expect(craft, name).not.toMatch(/\d|\b(must|always|never|at least|at most|required?|rule)\b/i);
  }
  expect(DIRECTOR_SKILLS).toMatch(/not rules to satisfy/);
  expect(DIRECTOR_SKILLS.length).toBeLessThan(7500);
});

it('does not ask for camera wishes in unshown, which would report a hand conflict in a shot without the gesture', () => {
  const carrying = scene([actor('a', 'crate', 'left', '', { held: { propId: 'bowl', hold: 'carry' }, freeHands: 'both' })]);
  expect(handConflicts({ characters, props }, carrying, shot({ focusId: 'a' }))).toEqual([]);
  expect(handConflicts({ characters, props }, carrying, shot({ focusId: 'a', unshown: ['Camera: seen from below'] }))).toHaveLength(1);
  expect(DIRECTOR_SKILLS).not.toMatch(/Camera:/);
  expect(CAMERA_RULE).toMatch(/Do not repeat camera wishes in action or unshown/);
});

it('describes the frames each type gives', () => {
  const reference = space.analysisCamera.position;
  expect(resolve([], { requiredIds: [] }).camera.position).toEqual(reference);
  const all = resolve(pair, {}), none = resolve(pair, { requiredIds: [] }), one = resolve(pair, { requiredIds: ['a'] });
  expect(none.camera.position).not.toEqual(reference);
  expect(none.camera.position).toEqual(all.camera.position);
  expect(one.camera.position).not.toEqual(all.camera.position);
  expect([all, none, one].map(({ camera }) => camera.required.length)).toEqual([2, 0, 1]);
  expect(resolve(pair, { requiredIds: [], focusId: 'table' }).camera.target).not.toEqual(none.camera.target);
  expect(resolve(pair, { type: 'medium', focusId: 'a', requiredIds: ['a', 'b'] }).camera.required).toHaveLength(2);
  expect(CAMERA).toMatch(/not a reason to split a scene or leave out anyone who belongs in it/);
});

it('frames a held prop, starts near the front of a person and looks past a shoulder', () => {
  const alone = (facingId, extra) => resolve([actor('a', 'ground', 'on', facingId, { held: { propId: 'bowl', hold: 'carry' } })], { requiredIds: [], focusId: 'a', ...extra });
  const insert = alone('table', { type: 'close-up', focusId: 'bowl' }), held = insert.actors[0].held;
  expect(held).toBeTruthy();
  expect(insert.camera.fov).toBeGreaterThan(0);
  expect(insert.camera.target[1]).toBeLessThan(alone('table', { type: 'close-up' }).camera.target[1]);
  for (const type of ['medium', 'close-up']) for (const facingId of ['table', 'crate', 'step']) {
    const { actors: [person], camera } = resolve([actor('a', 'crate', 'left', facingId)], { type, focusId: 'a', requiredIds: ['a'] });
    const side = Math.atan2(camera.position[0] - person.position[0], camera.position[2] - person.position[2]);
    expect(Math.cos(side - person.rotationY), `${type} ${facingId}`).toBeGreaterThan(0.25);
  }
  expect(resolve(pair, { type: 'over-shoulder', focusId: 'a', shoulderId: 'b', requiredIds: ['a'] }).camera.required).toHaveLength(2);
  expect(resolve(pair, { type: 'over-shoulder', focusId: 'a', shoulderId: 'c', requiredIds: ['a'] }).camera.review).toEqual([expect.stringContaining('planned in the foreground')]);
  expect(resolve(pair, { type: 'medium', focusId: 'step', requiredIds: [] }).camera.position).toEqual(space.analysisCamera.position);
});

it('tells an empty requiredIds from one an older plan does not have', () => {
  const insert = extra => resolve(pair, { type: 'close-up', focusId: 'table', ...extra }).camera;
  const empty = insert({ requiredIds: [] }), omitted = insert({});
  expect(empty.review).toEqual([]);
  expect(empty.subjects).toEqual([]);
  expect(omitted.review).toEqual([expect.stringContaining('the frame is built around Person a')]);
  expect(insert({ requiredIds: ['b'] }).review).toEqual([expect.stringContaining('the frame is built around Person b')]);
});

it('offers the same part and placement as a way to stand near, not a guarantee', () => {
  expect(apart(resolve(pair, {}).actors)).toBeLessThan(1.5);
  expect(apart(resolve([pair[0], actor('b', 'crate', 'right', 'a')], {}).actors)).toBeGreaterThan(1.5);
  expect(apart(resolve([actor('a', 'ground', 'on', 'b'), actor('b', 'ground', 'on', 'a')], {}).actors)).toBeGreaterThan(1.5);
  expect(BLOCKING).toMatch(/usually/);
  expect(BLOCKING).toMatch(/not a guarantee/);
});

it('describes offered and resting props', () => {
  const offered = resolve([actor('a', 'crate', 'left', 'b', { held: { propId: 'bowl', hold: 'offer' } }), actor('b', 'table', 'left', 'a')], {});
  expect(apart(offered.actors)).toBeLessThanOrEqual(1.45);
  const { held } = resolve([actor('a', 'table', 'in-front', 'table', { held: { propId: 'bowl', hold: 'rest' } })], {}).actors[0];
  expect(['ground', 'platform', 'seat']).toContain(space.parts.find(part => part.id === held.supportId).kind);
});

it('says which of the written words reach the image prompt', () => {
  const observation = { actors: [], objects: [], surfaces: [], spatialRelationships: [], keyLight: '' };
  const { action, dialogue, lighting } = { action: 'SCENE ACTION', dialogue: 'SPOKEN LINE', lighting: 'LAMP LIGHT' };
  const planned = scene([], { action, dialogue, lighting });
  const text = shotPrompt({ shot: shot({ action: 'SHOT ACTION', unshown: ['UNSHOWN PART'] }), space: { ...space, lightingNote: planned.lighting }, observation, attachments: [] });
  for (const word of ['SHOT ACTION', 'UNSHOWN PART', 'LAMP LIGHT']) expect(text).toContain(word);
  for (const word of [action, dialogue]) expect(text).not.toContain(word);
});

it('keeps positions of those who stay and light until the director changes it', () => {
  const plan = (lighting, lightingChanges, actors) => ({ locationId: 'yard', action: '', dialogue: '', lighting, lightingChanges, actors, shots: [shot({ requiredIds: [] })] });
  const merged = mergeScenes({ scenes: [
    plan('Morning sun.', false, [actor('a', 'crate', 'left', '', { movement: 'move' })]),
    plan('A darker room of light.', false, [actor('a', 'crate', 'left', '', { movement: 'stay' })]),
    plan('One flame in the dark.', true, []),
  ] }, production());
  expect(merged.map(item => item.lighting)).toEqual(['Morning sun.', 'Morning sun.', 'One flame in the dark.']);
  const [first, second] = merged.map(item => resolveShot(space, item, item.shots[0], characters, props).actors[0]?.position);
  expect(second).toEqual(first);
  expect(LIGHT).toMatch(/When you decide/);
});

it('tells the director only the names and kinds of parts', () => {
  expect(Object.keys(planContext(production()).locations[0].parts[0])).toEqual(['id', 'name', 'kind', 'usable']);
});
