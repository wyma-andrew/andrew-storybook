import { describe, expect, it } from "vitest";
import { locationSheetPrompt } from "./design-sheet.js";
import { locationPhotoPrompt, placeCamera } from "./place-views.js";
import { buildSource, needsBuild } from "./prop-associations";
import { compileDesign, designerContext, openSides, spaceDesignerSchema } from "./space-designer.mjs";

const part = (id, kind, name, position, dimensions, extra = {}) => ({ id, kind, name, shape: "box", position, dimensions, yawDeg: 0, parentId: null, ...extra });
const ground = part("ground", "ground", "Yard", [0, -0.1, 0], [840, 0.2, 840]);
const walls = [part("n", "wall", "North wall", [0, 2, -50], [120, 4, 1]), part("s", "wall", "South wall", [0, 2, 50], [120, 4, 1]), part("e", "wall", "East wall", [60, 2, 0], [100, 4, 1], { yawDeg: 90 }), part("w", "wall", "West wall", [-60, 2, 0], [1, 4, 100])];
const camera = { position: [0, 2, 20], target: [0, 2, 0], fov: 46 };
const raw = (parts) => ({ setting: "exterior", bounds: [840, 90, 840], parts, camera, appearanceSummary: "Warm earth walls.", surfaceMaterials: ["Packed earth", "Mud brick"] });

it("asks for a full design and drops what only a photo can answer", () => {
  expect(spaceDesignerSchema.required).toEqual(Object.keys(spaceDesignerSchema.properties));
  expect(spaceDesignerSchema.properties).toHaveProperty("reverseCamera");
  for (const key of ["referenceAnchors", "referenceAspect", "architectureReview"]) expect(spaceDesignerSchema.properties).not.toHaveProperty(key);
  expect(JSON.stringify(spaceDesignerSchema)).not.toMatch(/\b(?:screen|in the image|first image|reference image)\b/i);
});

it("keeps a ground and bounds larger than the limit by shortening them", () => {
  const space = compileDesign({ ...raw([{ ...ground, dimensions: [1400, 0.2, 1400] }, ...walls]), bounds: [1400, 90, 1400] }, "yard", "Yard");
  expect(space.incomplete).toBeUndefined();
  expect(space.warnings).toEqual([]);
  expect(space.parts[0]).toMatchObject({ id: "ground", dimensions: [1000, 0.2, 1000] });
  expect(space.bounds).toEqual([1000, 90, 1000]);
});

describe("open sides", () => {
  it("names the side where nothing stands", () => {
    for (const [missing, side] of [["n", "north"], ["s", "south"], ["e", "east"], ["w", "west"]]) {
      const space = compileDesign(raw([ground, ...walls.filter(({ id }) => id !== missing)]), "yard", "Yard");
      expect(openSides(space), missing).toContain(side);
      expect(space.warnings.join()).toContain(side);
    }
  });
  it("does not count low things", () => {
    expect(openSides(compileDesign(raw([ground, ...walls.slice(1), part("mat", "prop", "Mat", [0, 0.1, -5], [40, 0.2, 2])]), "yard", "Yard"))).toContain("north");
  });
});

it("looks at a place from both ends, with or without a second camera", () => {
  const space = compileDesign(raw([ground, ...walls]), "yard", "Yard");
  const heading = (view) => { const { position, target } = placeCamera(space, view); return [target[0] - position[0], target[2] - position[2]].map(Math.sign).map(value => value + 0); };
  expect(["Front", "Back"].map(heading)).toEqual([[0, -1], [0, 1]]);
  const reverseCamera = { position: [1, 3, -30], target: [0, 2, 0], fov: 50 };
  expect(placeCamera(compileDesign({ ...raw([ground, ...walls]), reverseCamera }, "yard", "Yard"), "Back")).toEqual(reverseCamera);
});

it("makes photo and sheet prompts from the designed 3D", () => {
  const space = compileDesign(raw([ground, ...walls]), "yard", "Yard");
  const seen = [{ id: "n", pixels: 9000 }, { id: "e", pixels: 2 }];
  const front = { path: "front.jpg", direction: "Front" };
  const first = locationPhotoPrompt({ space, references: [] }, "Front", []);
  expect(first).toContain("Yard-3D-Front.png");
  expect(first).not.toContain("other attached photo");
  expect(first).not.toContain("About this place");
  expect(locationPhotoPrompt({ space, references: [] }, "Front", [], undefined, "Long abandoned.")).toContain("About this place: Long abandoned.");
  const back = locationPhotoPrompt({ space, references: [front] }, "Back", seen);
  expect(back).toContain("Yard-3D-Back.png");
  expect(back).toContain("Yard-Front.jpg");
  expect(back).toContain("North wall");
  expect(back).not.toContain("East wall");
  expect(locationSheetPrompt({ space, references: [front] })).toContain("Yard-Front.jpg");
});

it("builds from the script unless the location has analyzed photos", () => {
  const front = { path: "a.jpg", direction: "Front" }, space = compileDesign(raw([ground, ...walls]), "yard", "Yard");
  const location = { id: "yard", name: "Yard", description: "", references: [], versions: [] };
  expect([needsBuild(location), buildSource(location)]).toEqual([true, "design"]);
  const analyzed = { ...location, references: [front], versions: [{ id: "v", space, references: [front] }] };
  expect([needsBuild(analyzed), buildSource(analyzed)]).toEqual([false, "analyze"]);
  expect(needsBuild({ ...analyzed, references: [front, { path: "b.jpg", direction: "Left" }] })).toBe(true);
  const designed = { ...analyzed, versions: [...analyzed.versions, { id: "d", space, designed: true, references: [] }] };
  expect([needsBuild(designed), buildSource(designed)]).toEqual([false, "design"]);
});

it("tells the designer the story, the place and its scenes", () => {
  const production = { script: "A monk crosses the yard.", characters: [{ id: "m", name: "Monk" }], props: [{ name: "Bowl", description: "Clay" }, { name: "Old cart", description: "", source: "location" }],
    locations: [{ id: "yard", name: "Yard", description: "Walled" }, { id: "road", name: "Road", description: "" }],
    scenes: [{ locationId: "yard", action: "Crossing", lighting: "", actors: [{ characterId: "m" }], shots: [{ action: "Walks" }] }] };
  const text = designerContext(production, production.locations[0]);
  for (const words of ["A monk crosses the yard.", "Walled", "Road", "Bowl", "Crossing", "Monk"]) expect(text).toContain(words);
  expect(text).not.toContain("Old cart");
});
