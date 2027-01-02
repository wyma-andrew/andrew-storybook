import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildActor } from "./geometry.js";
import { buildDisplayPart } from "./display-part.js";
import { quickenRays } from "./quick-rays.js";

const shapes = {
  tree: () => buildDisplayPart({ id: "tree", name: "old tree", kind: "tree", shape: "canopy-tree", position: [0, 4, 0], dimensions: [5, 8, 5], yawDeg: 30 }, []),
  jar: () => buildDisplayPart({ id: "jar", name: "water jar", kind: "prop", shape: "cylinder", position: [0, 0.5, 0], dimensions: [0.6, 1, 0.6], yawDeg: 0 }, []),
  person: () => buildActor({ name: "Ama", color: 0xffffff, pose: "sit-cross-legged", position: [0, 0, 0], rotationY: 0.7 }),
};

describe.each(Object.entries(shapes))("rays at a %s", (_, build) => {
  it("meet it where three.js says", () => {
    const plain = build(), quick = quickenRays(build());
    for (const root of [plain, quick]) root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(plain), size = box.getSize(new THREE.Vector3());
    let met = 0;
    for (let index = 0; index < 600; index++) {
      const turn = index * 2.399963, from = new THREE.Vector3(Math.sin(turn) * 12, (index % 17) - 2, Math.cos(turn) * 12);
      const toward = box.min.clone().add(new THREE.Vector3(size.x * (index * 7 % 31) / 30, size.y * (index * 11 % 29) / 28, size.z * (index * 13 % 23) / 22));
      const ray = new THREE.Raycaster(from, toward.sub(from).normalize(), index % 3, index % 5 ? Infinity : 12);
      const distances = [plain, quick].map(root => ray.intersectObject(root, true).map(hit => hit.distance));
      expect(distances[1].length).toBe(distances[0].length);
      distances[0].forEach((distance, at) => expect(distances[1][at]).toBeCloseTo(distance, 9));
      met += distances[0].length;
    }
    expect(met).toBeGreaterThan(200);
  });
});
