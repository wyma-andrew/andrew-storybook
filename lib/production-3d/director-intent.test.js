import { describe, expect, it } from "vitest";
import { planWarnings } from "./continuity.js";
import { diagnoseScene } from "./diagnose";
import { explainCause } from "./diagnosis-report";
import { mergeScenes } from "./model";
import { mustFix, checks } from "./review-issues";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";

const space = compileSpace({ setting: "exterior", bounds: [40, 6, 40], appearanceSummary: "Grey stone yard. Cool morning light.", parts: [
  { id: "field", name: "Field", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
  { id: "well", name: "Well", kind: "prop", shape: "box", usable: "blocked", position: [-6, 0.5, 0], dimensions: [1, 1, 1], yawDeg: 0, frontDeg: 0 },
  { id: "cart", name: "Cart", kind: "prop", shape: "box", usable: "blocked", position: [6, 0.5, 0], dimensions: [1, 1, 1], yawDeg: 0, frontDeg: 0 },
  { id: "bench", name: "Bench", kind: "seat", shape: "box", usable: "sit", position: [0, 0.25, 8], dimensions: [1.8, 0.5, 1], yawDeg: 0, frontDeg: 0 },
] }, "yard", "Yard");
const characters = [{ id: "a", name: "Courier" }, { id: "b", name: "Keeper" }, { id: "c", name: "Guard" }];
const props = [
  { id: "jug", name: "Jug", description: "", handheld: { shape: "vessel", size: 0.3, grip: "two-hands", color: "" } },
  { id: "banner", name: "Banner", description: "" },
];
const production = { characters, props, locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", references: [], space }] }], scenes: [] };
const actor = (characterId, partId, placement = "in-front", extra = {}) => ({ characterId, partId, placement, pose: "stand", facingId: "", movement: "stay", ...extra });
const shot = (extra = {}) => ({ action: "Waits", type: "wide", focusId: "", shoulderId: "", requiredIds: [], unshown: [], ...extra });
const scene = (actors, shots = [shot()], extra = {}) => ({ locationId: "yard", action: "Waits", dialogue: "", lighting: "Cool light", lightingChanges: false, actors, shots, ...extra });
const plan = (...scenes) => mergeScenes({ scenes }, production);
const resolve = (item, index = 0) => resolveShot(space, item, item.shots[index], characters, props);
const review = (item, index) => resolve(item, index).camera.review;
const cards = (item, index) => mustFix({ failed: false, missing: [], reasons: review(item, index) });
const notes = (item, scenes = [item]) => checks([...planWarnings({ ...production, scenes }, item, item.shots[0]), ...resolve(item).warnings], cards(item));
const observe = async (project, sceneId, shotIds) => {
  const item = project.scenes.find(entry => entry.id === sceneId);
  return shotIds.map(shotId => ({ shotId, failed: false, missing: [], notes: [], reasons: resolveShot(space, item, item.shots.find(entry => entry.id === shotId), characters, project.props).camera.review }));
};
const diagnose = item => diagnoseScene({ production: { ...production, scenes: [item] }, sceneId: item.id, observe });

describe("a character planned to stay and to be somewhere else", () => {
  const moved = (placement = "in-front", partId = "cart", extra = {}) => plan(scene([actor("a", "well")]), scene([actor("a", partId, placement, extra)]))[1];

  it("keeps the place, keeps the plan and needs review", async () => {
    const item = moved();
    expect(item.actors[0]).toMatchObject({ partId: "well", planned: { partId: "cart", placement: "in-front" } });
    expect(resolve(item).actors[0].position[0]).toBeCloseTo(-6, 1);
    expect(cards(item)).toMatchObject([{ title: "Courier", expected: "At Cart (in-front), as planned" }]);
    const [found] = await diagnose(item);
    expect(found).toMatchObject({ code: "stay-conflict", cause: "planning", certainty: "confirmed", route: "report", characterIds: ["a"] });
    expect(explainCause(found).next).toMatch(/Staging/);
  });

  it("reports another side of the same landmark", () => {
    expect(cards(moved("behind", "well"))).toHaveLength(1);
  });

  it("says nothing when the place kept also fits the new wording", () => {
    expect(review(moved("on", "field"))).toEqual([]);
    expect(review(moved("in-front", "well"))).toEqual([]);
  });

  it("reads a seat as the seat itself, whatever side is named", () => {
    const [, second] = plan(scene([actor("a", "bench", "on", { pose: "sit-cross-legged" })]), scene([actor("a", "bench", "in-front", { pose: "sit-seat" })]));
    expect(resolve(second).actors[0].pose).toBe("sit-seat");
    expect(review(second)).toEqual([]);
  });

  it("reports a place the location does not have", () => {
    expect(cards(moved("on", "nowhere"))).toHaveLength(1);
  });

  it("reports it in every later scene that repeats it, and not when the plan returns to the real place", () => {
    const [, second, third, fourth] = plan(scene([actor("a", "well")]), scene([actor("a", "cart")]), scene([actor("a", "cart")]), scene([actor("a", "well")]));
    expect([second, third, fourth].map(item => review(item).length)).toEqual([1, 1, 0]);
  });

  it("does not report a place that only the staging reworded", () => {
    const [, second] = plan(scene([actor("a", "well"), actor("b", "well")]), scene([actor("a", "well"), actor("b", "well")]));
    expect(second.actors.filter(item => item.planned)).toEqual([]);
  });

  it("does not apply to a shot with its own position", () => {
    const item = moved();
    item.shots[0].staging = { a: { partId: "cart", placement: "in-front", pose: "stand" } };
    expect(review(item)).toEqual([]);
  });

  it("follows a planned move without a report", () => {
    const item = moved("in-front", "cart", { movement: "move" });
    expect(item.actors[0]).not.toHaveProperty("planned");
    expect(review(item)).toEqual([]);
  });
});

describe("a character the project does not have", () => {
  const stranger = (extra = {}) => plan(scene([actor("a", "well"), actor("stranger", "cart", "left", { pose: "kneel" })], [shot(extra)]))[0];

  it("keeps the planned actor apart from the staged ones", () => {
    const item = stranger();
    expect(item.actors.map(entry => entry.characterId)).toEqual(["a"]);
    expect(item.planned.actors).toMatchObject([{ characterId: "stranger", partId: "cart", placement: "left", pose: "kneel" }]);
  });

  it("needs review where the shot needs them", async () => {
    for (const extra of [{ requiredIds: ["a", "stranger"] }, { requiredIds: undefined }, { type: "medium", focusId: "stranger", requiredIds: ["a"] }]) {
      const found = cards(stranger(extra));
      expect(found).toHaveLength(1);
      expect(found[0].title).toBe('Unknown character "stranger"');
    }
    expect((await diagnose(stranger({ requiredIds: undefined })))[0]).toMatchObject({ code: "unknown-character", cause: "planning", route: "report" });
  });

  it("is a note where the shot can do without them", () => {
    const item = stranger({ type: "close-up", focusId: "a", requiredIds: ["a"] });
    expect(review(item)).toEqual([]);
    expect(notes(item).map(entry => entry.title)).toContain('Unknown character "stranger"');
  });
});

describe("a held prop the frame cannot draw", () => {
  const holding = (propId, extra = {}, hold = "carry") => plan(scene([actor("a", "well", "in-front", { held: { propId, hold } })], [shot({ requiredIds: ["a"], ...extra })]))[0];

  it("stays in the plan and is reported", async () => {
    const item = holding("banner");
    expect(item.actors[0].held).toEqual({ propId: "banner", hold: "carry" });
    expect(cards(item)).toMatchObject([{ title: "Courier · Banner" }]);
    expect((await diagnose(item))[0]).toMatchObject({ code: "prop-omitted", cause: "planning", route: "report" });
  });

  it("says that somebody holds it when the shot is about it", () => {
    expect(cards(holding("banner", { type: "close-up", focusId: "banner" }))).toMatchObject([{ title: "Courier · Banner" }]);
  });

  it("names a prop the project does not have", () => {
    const item = holding("relic");
    expect(item.actors[0].held).toEqual({ propId: "relic", hold: "carry" });
    expect(cards(item)).toMatchObject([{ title: 'Courier · Unknown prop "relic"' }]);
    expect(notes(holding("relic", { type: "medium", focusId: "a" })).map(entry => entry.actual).join()).toMatch(/not a prop of this project/i);
  });

  it("appears once the prop gets its handheld settings", () => {
    const described = props.map(prop => prop.id === "banner" ? { ...prop, handheld: { shape: "flat", size: 0.4, grip: "two-hands", color: "" } } : prop);
    const item = holding("banner");
    const { actors, camera } = resolveShot(space, item, item.shots[0], characters, described);
    expect(actors[0].held).toMatchObject({ propId: "banner" });
    expect(camera.review).toEqual([]);
  });

  it("holds nothing when the plan names no prop", () => {
    expect(holding("").actors[0]).not.toHaveProperty("held");
  });
});

describe("what a shot is about", () => {
  const cast = () => [actor("a", "well"), actor("b", "field", "on")];
  const about = (extra, actors = cast()) => plan(scene(actors, [shot(extra)]))[0];

  it("reports a subject that is not in the scene", async () => {
    const item = about({ type: "medium", focusId: "c", requiredIds: ["a"] });
    expect(cards(item)).toMatchObject([{ title: "Guard" }]);
    expect((await diagnose(item))[0]).toMatchObject({ code: "focus-absent", cause: "planning", route: "report" });
    expect(cards(about({ focusId: "nothing", requiredIds: ["a", "b"] }))).toHaveLength(1);
    expect(cards(about({ type: "medium", focusId: "c", requiredIds: ["c"] }))).toHaveLength(1);
  });

  it("reports a foreground character who is not in the scene", () => {
    expect(cards(about({ type: "over-shoulder", focusId: "a", shoulderId: "c", requiredIds: ["a"] }))).toMatchObject([{ title: "Guard" }]);
    expect(cards(about({ type: "medium", focusId: "a", shoulderId: "c", requiredIds: ["a"] }))).toEqual([]);
  });

  it("frames a landmark when nobody has to be seen", () => {
    const item = about({ type: "close-up", focusId: "cart" });
    const { camera } = resolve(item);
    expect(camera.review).toEqual([]);
    expect(camera.target[0]).toBeCloseTo(6, 0);
  });

  it("reports a landmark that gives way to the people who must be seen", () => {
    expect(cards(about({ type: "medium", focusId: "cart", requiredIds: ["a"] }))).toMatchObject([{ title: "Cart" }]);
    expect(cards(about({ type: "wide", focusId: "cart", requiredIds: ["a"] }))).toEqual([]);
  });

  it("keeps an unknown shot type and says how it is framed", async () => {
    const item = about({ type: "crane", focusId: "a", requiredIds: ["a", "b"] });
    expect(item.shots[0].type).toBe("crane");
    expect(cards(item)).toMatchObject([{ title: "Camera", expected: "Shot type: crane" }]);
    const wide = about({ type: "wide", focusId: "a", requiredIds: ["a", "b"] });
    expect(resolve(item).camera.position).toEqual(resolve(wide).camera.position);
    expect((await diagnose(item))[0]).toMatchObject({ code: "shot-type-unknown", cause: "unsupported", route: "report" });
  });

  it("notes a facing target that is not in the scene", () => {
    const facing = facingId => notes(about({}, [actor("a", "well", "in-front", { facingId })])).map(entry => entry.expected);
    expect(facing("c")).toContain("Faces the planned target");
    for (const id of ["", "cart"]) expect(facing(id)).not.toContain("Faces the planned target");
  });
});

describe("what the plan says in words", () => {
  it("keeps every part the frame cannot show, in full", () => {
    const parts = [...Array.from({ length: 12 }, (_, index) => `Courier lifts finger ${index + 1}`), `Courier ${"slowly ".repeat(60)}bows`];
    expect(plan(scene([actor("a", "well")], [shot({ unshown: parts })]))[0].shots[0].unshown).toEqual(parts);
  });

  it("notes light that is described anew but not as a change", () => {
    const [first, second] = plan(scene([actor("a", "well")]), scene([actor("a", "well")], undefined, { lighting: "Deep night, one torch" }));
    expect(second).toMatchObject({ lighting: "Cool light", planned: { lighting: "Deep night, one torch" } });
    expect(notes(second, [first, second]).map(entry => entry.expected)).toContain("Deep night, one torch");
    expect(first).not.toHaveProperty("planned");
  });
});

it("adds nothing to a plan that can be realized", () => {
  const [item] = plan(scene([actor("a", "well", "in-front", { held: { propId: "jug", hold: "carry" } }), actor("b", "field", "on", { facingId: "a" })], [shot({ focusId: "a", requiredIds: ["a", "b"] })]));
  expect(JSON.stringify(item)).not.toContain('"planned"');
  expect(review(item)).toEqual([]);
});
