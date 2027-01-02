import { describe, expect, it } from "vitest";
import { assetSchema, mergeScenes, sceneSchema } from "./model";
import { designBackground, lifeBackground, OTHER_PERIOD, PERIOD_RULE, periodOf, PERIODS, periodText } from "./period-guide.js";
import { locationPhotoPrompt } from "./place-views.js";
import { shotPrompt } from "./prompts.js";
import { compileSpace } from "./space.js";
import { designerContext } from "./space-designer.mjs";

const period = "buddha-time", { facts } = PERIODS[period];
const part = (id, kind, name, dimensions, extra = {}) => ({ id, kind, name, shape: "box", position: [0, dimensions[1] / 2, 0], dimensions, yawDeg: 0, parentId: null, ...extra });
const space = compileSpace({ setting: "exterior", bounds: [80, 20, 80], surfaceMaterials: [], appearanceSummary: "Warm earth.", parts: [
  part("ground", "ground", "Yard", [80, 0.2, 80]), part("house", "wall", "Timber house", [6, 6, 6]), part("fort", "wall", "City wall", [60, 6, 3]),
  part("table", "prop", "Produce table", [2, 0.8, 1]), part("jar", "prop", "Water jar", [0.4, 0.5, 0.4]), part("oak", "tree", "Oak", [4, 8, 4], { shape: "canopy-tree" }), part("sal", "tree", "Sal", [4, 8, 4], { shape: "canopy-tree" }), part("fig", "tree", "Banyan", [4, 8, 4], { shape: "canopy-tree" }),
  part("lamp", "prop", "Oil lamp", [0.2, 0.2, 0.2]), part("cot", "seat", "Low cot", [2, 0.4, 1]),
] }, "yard", "Yard");
const see = (...ids) => ids.map(id => ({ id, pixels: 5000, bbox: [0.2, 0.2, 0.6, 0.6], edges: [] }));
const text = (ids, extra = {}) => periodText({ period, space, seen: see(...ids), ...extra });
const shot = { id: "s", action: "Wait", type: "wide", focusId: "", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false };
const situated = situation => shotPrompt({ situation, shot, space, attachments: [], observation: { objects: see("ground"), actors: [], keyLight: "", spatialRelationships: [] } });
const prompt = (attachments, used = period, life = undefined, actors = []) => shotPrompt({ life, shot, space, period: used, attachments, observation: { objects: see("ground", "house", "table"), actors, keyLight: "", spatialRelationships: [] } });
const frame = { role: "blocking", label: "", description: "", filename: "frame.png", visual: "", instruction: "" };

describe("period background in image prompts", () => {
  it("gives only the facts for what is in view, at most three", () => {
    expect(text(["table"])).toContain(facts.food);
    expect(text(["table"])).not.toContain(facts.building);
    expect(text(["house"])).toContain(facts.building);
    expect(text(["fort"])).toContain(facts.fortification);
    expect(text(["jar"])).toContain(facts.vessel);
    expect(Object.values(facts).filter(fact => text(["house", "fort", "table", "jar"]).includes(fact))).toHaveLength(3);
    expect(text(["ground", "oak"])).toBe("");
    expect(text(["oak", "sal", "fig"])).toContain(facts.nature);
    expect(text(["lamp", "cot"])).toContain(facts.light);
    expect(text(["lamp", "cot"])).toContain(facts.furniture);
    expect(text(["ground"], { held: ["Gold coins"] })).toContain(facts.coin);
  });

  it("yields to references and never describes people", () => {
    expect(text(["house", "fort"], { settled: ["fortification", "building"] })).toBe("");
    expect(text(["house"])).toContain("the references and the action win");
    expect(Object.values(facts).join(" ")).not.toMatch(/\b(?:robe|turban|hair|cloth(?:es|ing)?|skin|monk)\b/i);
    expect(prompt([frame])).toContain(facts.building);
    for (const role of ["material", "master"]) {
      const sheet = prompt([frame, { ...frame, role, filename: "look.jpg" }]);
      expect(sheet).not.toContain(facts.building);
      expect(sheet).toContain(facts.food);
    }
  });

  it("stays out of stories from another time", () => {
    expect(prompt([frame], OTHER_PERIOD)).not.toContain("Period background");
  });

  it("helps the first photo of a place, and leaves the look of the second to the first", () => {
    const front = { path: "front.jpg", direction: "Front" };
    expect(locationPhotoPrompt({ space, references: [] }, "Front", see("house"), period)).toContain(facts.building);
    expect(locationPhotoPrompt({ space, references: [front] }, "Back", see("house"), period)).not.toContain("Period background");
  });
});

it("gives the designer the background of the story's period only", () => {
  const place = { id: "yard", name: "Yard", description: "" };
  const project = extra => ({ script: "Someone waits.", characters: [], props: [], locations: [place], scenes: [], ...extra });
  const note = designBackground(period).notes[0];
  expect(designerContext(project(), place)).toContain(note);
  expect(designerContext(project({ period: OTHER_PERIOD }), place)).not.toContain("periodBackground");
});

it("lets the asset extraction name the period, and keeps older projects in the Buddha's time", () => {
  expect(assetSchema({}).properties.period.enum).toEqual([...Object.keys(PERIODS), OTHER_PERIOD]);
  for (const id of [...Object.keys(PERIODS), OTHER_PERIOD]) expect(PERIOD_RULE).toContain(`"${id}"`);
  expect(periodOf({})).toBe(period);
  expect(periodOf({ period: OTHER_PERIOD })).toBe(OTHER_PERIOD);
});

describe("life of the place", () => {
  const monk = { name: "Monk", pose: "stand", view: "facing the camera", screen: "centre", inFrame: true, bodyParts: [], box: [0.4, 0.2, 0.6, 0.9] };
  const life = "About ten people bargain at the stalls.";

  it("lets only the described people in, and keeps them apart from the characters", () => {
    const text = prompt([frame], period, life, [monk]);
    expect(text).toContain(`Life of the place: ${life}`);
    expect(text).toContain("extra to Monk");
    expect(text).toContain(PERIODS[period].crowd);
    expect(text).toContain("Show each of these exactly once, as placed: Monk.");
    expect(text).not.toMatch(/Do not add extra people|with no additional/);
    expect(prompt([frame], OTHER_PERIOD, life, [monk])).not.toContain(PERIODS[period].crowd);
  });

  it("does not mention background people where nobody is", () => {
    const text = prompt([frame], period, "Nobody else is there. Mist creeps over the yard.", [monk]);
    expect(text).toContain("Nobody else is in the picture.");
    expect(text).not.toContain(PERIODS[period].crowd);
    expect(text).not.toContain("background people");
  });

  it("changes nothing for a scene without it", () => {
    const text = prompt([frame], period, undefined, [monk]);
    expect(prompt([frame], period, "  ", [monk])).toBe(text);
    expect(text).not.toContain("Life of the place");
    expect(text).toContain("Do not add extra people, objects, text, frames or watermarks.");
  });

  it("comes from the scene plan and has to be in English", () => {
    const scenes = life => mergeScenes({ scenes: [{ locationId: "yard", action: "Waits", lighting: "", life, actors: [], shots: [{ type: "wide", action: "Waits" }] }] },
      { characters: [], props: [], scenes: [], locations: [{ id: "yard", name: "Yard", versions: [{ id: "v", space, references: [] }] }] });
    expect(sceneSchema.properties.scenes.items.required).toContain("life");
    expect(scenes(` ${life} `)[0].life).toBe(life);
    expect(scenes("")[0]).not.toHaveProperty("life");
    expect(scenes(undefined)[0]).not.toHaveProperty("life");
  });

  it("gives the planner the background of the story's period", () => {
    expect(lifeBackground(period).notes).toBe(PERIODS[period].life);
    expect(lifeBackground(OTHER_PERIOD)).toBeUndefined();
  });
});

it("explains the place in a shot prompt only when its situation is known", () => {
  expect(situated("A wild, avoided forest.")).toContain("About this place: A wild, avoided forest.");
  expect(situated(" ")).toBe(situated(undefined));
});
