import { describe, expect, it } from "vitest";
import * as THREE from "three";
import benchmark from "../fixtures/shot-benchmark.json";
import { actorBounds, buildActor, projectBounds } from "./geometry.js";
import { drawnScenery, meshesOf, seenPixels } from "./camera-search.js";
import { resolveShot } from "./shot.js";
import { visibleObject } from "./visibility.js";

/**
 * Representative shots of saved director plans, for judging camera and staging changes without a whole story.
 * `camera` holds wishes written by hand from the shot's action. "Shot benchmark" in history/3d-continuity-poc.md.
 */
const { spaces, cases } = benchmark;
const resolve = ({ spaceId, scene, shot, characters, props }, extra = {}) => resolveShot(spaces[spaceId], scene, { ...shot, ...extra }, characters, props);
const round = ({ position, target, fov }) => [...position, ...target, fov].map(value => Number(value.toFixed(2)));

function lens({ position, target, fov }) {
  const camera = new THREE.PerspectiveCamera(fov, 16 / 9, 0.05, 200);
  camera.position.set(...position); camera.lookAt(...target); camera.updateMatrixWorld();
  return camera;
}

function sizes({ actors, camera: spec }) {
  const camera = lens(spec);
  return Object.fromEntries(actors.map(actor => {
    const { visible, height } = projectBounds(actorBounds(buildActor(actor)).body, camera);
    return [actor.name, visible ? Number(height.toFixed(2)) : 0];
  }));
}

/** The required people the drawn frame does not show. */
function lost({ actors, camera: spec }, parts) {
  const camera = lens(spec), roots = actors.map(actor => { const root = buildActor(actor); root.updateMatrixWorld(true); return root; });
  return spec.required.filter(index => !visibleObject(seenPixels(meshesOf(roots[index], () => true), [...drawnScenery(parts), ...roots.filter((_, other) => other !== index)], camera)));
}

describe.each(cases)("$name ($from)", { timeout: 20_000 }, item => {
  it("keeps its automatic frame without wishes", () => {
    const { camera } = resolve(item);
    expect({ frame: round(camera), notes: camera.warnings }).toMatchSnapshot();
    expect(round(resolve(item, { camera: {} }).camera)).toEqual(round(camera));
  });

  it("follows the wishes, or says which it cannot", () => {
    const before = resolve(item), after = resolve(item, { camera: item.camera });
    expect(after.actors).toEqual(before.actors);
    expect(round(after.camera)).not.toEqual(round(before.camera));
    expect(after.camera.hidden).toEqual(lost(after, spaces[item.spaceId].parts));
    expect({ directed: after.camera.directed, conflicts: after.camera.conflicts, missing: after.camera.hidden, before: sizes(before), after: sizes(after) }).toMatchSnapshot();
  });
});
