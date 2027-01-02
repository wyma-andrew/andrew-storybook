import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { backdropCopies, buildBackdrop, drawnParts, insideBackdrop, layBackdrop } from "./backdrop.js";
import { compileDesign, openSides } from "./space-designer.mjs";
import { locationPhotoPrompt, placeCamera } from "./place-views.js";
import { shotPrompt } from "./prompts.js";
import { semanticColorsForShot } from "./semantic-colors";
import { containsXZ } from "./space.js";

const camera = { position: [0, 2, 20], target: [0, 2, 0], fov: 46 };
const part = (id, kind, name, position, dimensions, extra = {}) => ({ id, kind, name, shape: "box", position, dimensions, yawDeg: 0, parentId: null, ...extra });
const ground = part("ground", "ground", "Land", [0, -0.1, 0], [900, 0.2, 900]);
const river = part("river", "ground", "River", [0, 0.01, -90], [900, 0.02, 40], { usable: "blocked" });
const road = part("road", "ground", "Road", [0, 0.01, 0], [8, 0.02, 500]);
const around = { west: -200, east: 200, north: -200, south: 200 };
const fill = (name, kind, shape, dimensions, arrangement, spacing = 6, area = around) => ({ name, kind, shape, dimensions, color: "#AA8855", materialIndex: null, arrangement, spacing, area });
const design = (backdrop, extra = {}) => compileDesign({ setting: "exterior", bounds: [900, 90, 900], parts: [ground, river, road], camera, backdrop, ...extra }, "place", "Place");

const PLACES = {
  city: [fill("Mud-brick house", "wall", "box", [9, 6, 8], "rows"), fill("Timber house", "wall", "box", [8, 7, 7], "rows")],
  village: [fill("Thatched hut", "wall", "box", [5, 4, 5], "scattered", 14), fill("Palm tree", "tree", "canopy-tree", [5, 9, 5], "scattered", 20)],
  forest: [fill("Sal tree", "tree", "canopy-tree", [9, 14, 9], "scattered", 4), fill("Bamboo clump", "tree", "stalk-cluster", [3, 8, 3], "scattered", 12)],
  camp: [fill("Tent", "prop", "box", [4, 3, 4], "rows", 4)],
  hillside: [fill("Rock", "prop", "mass", [3, 2, 3], "scattered", 15)],
};

describe.each(Object.entries(PLACES))("a %s continues past its parts", (_, backdrop) => {
  const space = design(backdrop), copies = backdropCopies(space);
  it("on every side, but never in the middle, on a route or in water", () => {
    expect(copies.length).toBeGreaterThan(40);
    expect(copies.length).toBeLessThanOrEqual(1000);
    for (const sign of [[1, 0], [-1, 0], [0, 1], [0, -1]]) expect(copies.some(({ position: [x, , z] }) => x * sign[0] + z * sign[1] > 120)).toBe(true);
    for (const { position: [x, , z] } of copies) {
      expect(Math.hypot(x, z)).toBeGreaterThan(40);
      for (const free of [river, road]) expect(containsXZ(free, [x, 0, z])).toBe(false);
    }
  });
  it("stands on the ground and apart", () => {
    for (const { position, dimensions } of copies) expect(position[1] - dimensions[1] / 2).toBeCloseTo(0, 1);
    let nearest = Infinity;
    for (const [index, a] of copies.entries()) for (const b of copies.slice(index + 1)) nearest = Math.min(nearest, Math.hypot(a.position[0] - b.position[0], a.position[2] - b.position[2]));
    expect(nearest).toBeGreaterThan(1.9);
  });
  it("is the same every time and is drawn with few meshes", () => {
    expect(design(backdrop).backdrop).toEqual(space.backdrop);
    const groups = buildBackdrop(space);
    expect(groups.map(group => group.name)).toEqual(space.backdrop.map(item => item.id));
    groups.forEach((group, index) => {
      expect(group.children.length).toBeGreaterThan(0);
      for (const mesh of group.children) expect(mesh.count).toBe(space.backdrop[index].copies.length);
    });
  });
  it("stays out of the parts people use, and keeps cameras out", () => {
    expect(space.parts.some(item => item.id.startsWith("backdrop"))).toBe(false);
    expect(drawnParts(space)).toHaveLength(space.parts.length + backdrop.length);
    const [x, , z] = copies[0].position;
    expect(insideBackdrop(space, new THREE.Vector3(x, 1, z))).toBe(true);
    expect(insideBackdrop(space, new THREE.Vector3(0, 1.6, 10))).toBe(false);
  });
});

it("adds nothing to an interior, to a closed place or from a broken entry", () => {
  expect(design(PLACES.city, { setting: "interior" }).backdrop).toBeUndefined();
  expect(design([]).backdrop).toBeUndefined();
  expect(design(undefined).backdrop).toBeUndefined();
  expect(layBackdrop([{ name: "House" }, null, fill("House", "wall", "box", [9, 6, 8], "rows", 6, { west: 5, east: -5, north: 0, south: 9 })], design([]))).toEqual([]);
});

it("counts as something that closes the view", () => {
  expect(openSides(design([]))).toHaveLength(8);
  expect(openSides(design(PLACES.city)).length).toBeLessThan(3);
});

it("leaves the view between a far camera and its target free", () => {
  const far = { position: [0, 30, 150], target: [0, 0, 0], fov: 50 }, space = design(PLACES.forest, { reverseCamera: far, parts: [ground] });
  for (const { position: [x, , z] } of backdropCopies(space)) if (z > 0 && z < 150) expect(Math.abs(x)).toBeGreaterThan(4);
});

it("mixes the kinds that share an area, sparse ones too", () => {
  for (const backdrop of [PLACES.city, [...PLACES.city, fill("Mango tree", "tree", "canopy-tree", [8, 9, 8], "scattered", 24)], PLACES.forest]) {
    const counts = design(backdrop).backdrop.map(item => item.copies.length);
    expect(counts).toHaveLength(backdrop.length);
    expect(Math.min(...counts)).toBeGreaterThan(15);
  }
});

it("is named in the prompts and colored like the parts", () => {
  const space = design(PLACES.city), [houses] = space.backdrop, seen = [{ id: houses.id, pixels: 9000, region: "centre" }];
  expect(locationPhotoPrompt({ space, references: [] }, "Front", seen)).toContain("In this view: Mud-brick house.");
  const prompt = shotPrompt({ shot: { type: "wide", action: "Dawn breaks.", fov: 0 }, space, observation: { actors: [], objects: seen, spatialRelationships: [], keyLight: "" }, attachments: [] });
  expect(prompt).toMatch(/Background: the place continues.*Mud-brick house/);
  const colors = semanticColorsForShot({ characters: [], props: [], locations: [] }, { space }, { actors: [] });
  expect(colors.parts[houses.id].id).toBe("architecture:wall");
});

it("keeps the streets when loose buildings share their area", () => {
  const [rows] = PLACES.city, loose = fill("Thatched hut", "wall", "box", [8, 4, 8], "scattered", 6);
  const alone = design([rows]).backdrop[0].copies.length, [kept] = design([loose, rows]).backdrop.filter(item => item.name === rows.name);
  expect(kept.copies.length).toBe(alone);
});

it("can tell a road from the ground below it in the high view", () => {
  const space = design(PLACES.city);
  for (const name of ["Above"]) {
    const { position, target, near } = placeCamera(space, name), distance = Math.hypot(...position.map((value, axis) => value - target[axis])) * 1.5;
    expect(distance ** 2 / (near * 2 ** 24), name).toBeLessThan(0.002);
  }
});
