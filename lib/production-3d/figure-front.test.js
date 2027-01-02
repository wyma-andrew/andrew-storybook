import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { seenPixels, meshesOf } from "./camera-search.js";
import { isHead } from "./camera-frame.js";
import { actorBounds, buildActor } from "./geometry.js";
import { shotPrompt } from "./prompts.js";
import { actorView } from "./visibility.js";

const POSES = ["stand", "walk", "kneel", "sit-seat", "sit-floor", "sit-cross-legged"];
const isEye = mesh => mesh.name === "eyes";
const figure = (pose, rotationY = 0) => {
  const root = buildActor({ name: "Ama", position: [0, 0, 0], rotationY, color: 0x335cff, pose });
  root.updateMatrixWorld(true);
  return root;
};

/** Pixels of the eyes from a camera at head height, by the angle from the way the figure faces. */
function eyesSeen(root, degrees) {
  const { center } = actorBounds(root), camera = new THREE.PerspectiveCamera(30, 16 / 9, 0.05, 200), angle = degrees * Math.PI / 180;
  camera.position.set(center.x + Math.sin(angle) * 1.2, center.y, center.z + Math.cos(angle) * 1.2);
  camera.lookAt(center);
  camera.updateMatrixWorld();
  return seenPixels(meshesOf(root, isEye), meshesOf(root, mesh => !isEye(mesh)), camera).pixels;
}

describe("the front of a figure", () => {
  it.each(POSES)("shows dark eyes from the front only (%s)", pose => {
    const root = figure(pose), eyes = meshesOf(root, isEye);
    expect(eyes).toHaveLength(2);
    for (const eye of eyes) expect(Math.max(...eye.material.color.toArray())).toBeLessThan(0.05);
    for (const angle of [0, 30, -45, 60]) expect(eyesSeen(root, angle), String(angle)).toBeGreaterThan(30);
    for (const angle of [117, -117, 150, 180]) expect(eyesSeen(root, angle), String(angle)).toBe(0);
  });

  it.each([...POSES, "lie"])("belongs to the head and changes no measured bounds (%s)", pose => {
    const root = figure(pose), before = actorBounds(root), eyes = meshesOf(root, isEye);
    const head = new THREE.Box3().setFromPoints(before.head);
    for (const eye of eyes) {
      expect(isHead(eye)).toBe(true);
      expect(head.containsBox(new THREE.Box3().setFromObject(eye, true))).toBe(true);
      eye.removeFromParent();
    }
    expect(actorBounds(root)).toEqual(before);
  });
});

describe("the face in the prompt", () => {
  const compose = (view, { pose = "stand", gaze = "", ...extra } = {}) => {
    const actor = { name: "Ama", pose, view, ...(gaze ? { gaze } : {}), inFrame: true, region: "centre", edges: [], bodyParts: [{ name: "head", pixels: 80, edges: [], region: "centre", ...extra }] };
    const space = { name: "Yard", setting: "exterior", parts: [], lighting: {} };
    const prompt = shotPrompt({ shot: { action: "Wait." }, space, observation: { actors: [actor], objects: [], keyLight: "" }, attachments: [] });
    return { prompt, line: prompt.match(/^Composition: (.*)$/m)[1] };
  };
  const head = { pixels: 80 };

  it.each([[1, "face toward the camera"], [0.7, "face toward the camera side, not seen from behind"], [0.2, "one side of the face toward the camera"], [-0.3, "face turned away from the camera"], [-0.9, "face not visible"]])("follows the measured view (%f)", (dot, text) => {
    const view = actorView(dot, head, "screen-left");
    expect(compose(view).line).toContain(`${view}, ${text})`);
  });

  it("says nothing about a face that is out of view", () => {
    expect(compose(actorView(1, undefined)).line).not.toMatch(/face/);
  });

  it.each([1, 0.7, 0.2, -0.3, -0.9])("says where the face of someone lying down points, not where the body does (%f)", dot => {
    const { line, prompt } = compose(actorView(dot, head, "screen-left"), { pose: "lie", gaze: "looking at Bo" });
    expect(line).toContain("Ama (lying down, face toward the ground) at");
    expect(prompt).not.toMatch(/looking at Bo|eye marks/);
    expect(compose(actorView(dot, undefined), { pose: "lie" }).line).toContain("Ama (lying down, head out of view) at");
  });

  it("says that the eye marks are not a feature to copy, when they can be seen", () => {
    expect(compose(actorView(1, head)).prompt).toContain("dark eye marks");
    expect(compose(actorView(-1, head)).prompt).not.toContain("eye marks");
  });
});
