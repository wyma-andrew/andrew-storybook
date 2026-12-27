import fs from "node:fs";
import { describe, expect, it } from "vitest";
import type { Production, Scene } from "./model";
import { compileSpace } from "./space.js";
import { resolveShot } from "./shot.js";
import { handConflicts } from "./continuity.js";
import { checks, issueCode, mustFix } from "./review-issues";
import { compileCamera, VIEWS } from "./cameras.js";
import { stageScene } from "./staging.js";
import { acceptCandidate, allowedFields, applyPatch, continuityProblems, findings, intentProblems, judge, patchProblems, REPAIRABLE, repairable, repairScene, type Frame, type Observe } from "./repair";
import type { Change, Patch } from "./repair-contract";

type PartSpec = [id: string, kind: string, position: number[], dimensions: number[], extra?: object];
const place = (setting: string, parts: PartSpec[]) => compileSpace({ setting, bounds: [30, 8, 30], parts: parts.map(([id, kind, position, dimensions, extra]) => ({ id: id.toLowerCase().replace(" ", "-"), name: id, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra })) }, "place", "Place");
const PLACES = {
  yard: place("exterior", [["Yard", "ground", [0, -0.05, 0], [30, 0.1, 30]], ["Step", "platform", [0, 0.1, 0], [1.6, 0.2, 0.8]], ["Crate", "prop", [0, 0.6, 0], [1.5, 0.8, 0.7]], ["Bench", "seat", [6, 0.25, 0], [1.8, 0.5, 0.6], { usable: "sit", frontDeg: 0 }]]),
  hall: place("interior", [["Floor", "ground", [0, -0.05, 0], [20, 0.1, 20]], ["Back wall", "wall", [0, 3, -10], [20, 6, 0.2]], ["Step", "platform", [0, 0.1, -4], [1.6, 0.2, 0.8]], ["Crate", "prop", [0, 0.6, -4], [1.5, 0.8, 0.7]], ["Bench", "seat", [6, 0.25, -4], [1.8, 0.5, 0.6], { usable: "sit", frontDeg: 0 }]]),
  grove: place("exterior", [["Clearing", "ground", [0, -0.05, 0], [30, 0.1, 30]], ["Step", "platform", [3, 0.1, 2], [1.6, 0.2, 0.8], { yawDeg: 30 }], ["Crate", "prop", [3, 0.6, 2], [1.5, 0.8, 0.7], { yawDeg: 30 }], ["Bench", "seat", [-6, 0.25, 0], [1.8, 0.5, 0.6], { usable: "sit", frontDeg: 90 }], ["Trunk", "tree", [-3, 2, -6], [0.8, 4, 0.8], { shape: "cylinder" }]]),
};
const characters = [{ id: "a", name: "Courier" }, { id: "b", name: "Keeper" }] as unknown as Production["characters"];
const props = [{ id: "jug", name: "Jug", description: "", handheld: { shape: "vessel", size: 0.3, grip: "two-hands", color: "" } }] as Production["props"];
const actor = (characterId: string, extra = {}) => ({ characterId, partId: "step", pose: "stand", facingId: "", placement: "on", ...extra });
const shot = (id: string, extra = {}) => ({ id, action: "Waits.", unshown: [], type: "wide", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false, ...extra });
const scene = (id: string, actors: object[], extra = {}) => ({ id, locationId: "place", versionId: "v1", action: "Waits.", dialogue: "", lighting: "", actors, shots: [shot(`${id}-1`), shot(`${id}-2`, { type: "medium" })], ...extra }) as unknown as Scene;
const project = (space: unknown, ...scenes: Scene[]) => ({ id: "p", revision: 4, production: { version: 2, script: "", extractedScript: "", characters, characterImages: {}, props, locations: [{ id: "place", name: "Place", description: "", references: [], versions: [{ id: "v1", references: [], space }] }], scenes } as unknown as Production });

/** The compiler's own checks. Pixel checks need a browser, so tests that depend on them pass frames by hand. */
const observe: Observe = async (production, sceneId, shotIds) => shotIds.map((shotId) => {
  const item = production.scenes.find((entry) => entry.id === sceneId)!;
  const { actors, camera, warnings } = resolveShot(production.locations[0].versions[0].space, item, item.shots.find((entry) => entry.id === shotId)!, characters, production.props);
  return { shotId, failed: false, missing: camera.hidden.map((index: number) => actors[index].name), reasons: [...actors.flatMap((entry: { unplaced?: string }) => entry.unplaced ?? []), ...camera.review], notes: warnings };
});
const patch = (...changes: [Change["target"], string, string, string][]): Patch => ({ outcome: "patch", reason: "Fits.", changes: changes.map(([target, id, field, value]) => ({ target, id, field, value })) });
const answers = (...patches: unknown[]) => { const prompts: string[] = []; return { prompts, ask: async (prompt: string) => { prompts.push(prompt); return patches[prompts.length - 1]; } }; };
const frame = (shotId: string, extra: Partial<Frame> = {}): Frame => ({ shotId, failed: false, missing: [], reasons: [], notes: [], ...extra });
const change = (production: Production, edit: (scene: Scene) => void) => { const copy = structuredClone(production); edit(copy.scenes[0]); return copy; };

describe.each(Object.entries(PLACES))("repair in a %s", (_, space) => {
  it("moves a character who does not fit to a clear side of the same landmark", async () => {
    const given = project(space, scene("s", [actor("a")]), scene("t", [actor("b", { partId: "bench", placement: "in-front" })]));
    const saved = structuredClone(given);
    const model = answers(patch(["actor", "a", "placement", "in-front"]));
    const result = await repairScene({ project: given, sceneId: "s", observe, ask: model.ask });
    expect(result.targets.map((item) => item.code)).toContain("off-anchor");
    expect(result).toMatchObject({ status: "candidate", attempts: [{ level: "scene", problems: [] }], candidate: { affectedShotIds: ["s-1", "s-2"], unknownProvenance: true } });
    expect(model.prompts).toHaveLength(1);
    expect(given).toEqual(saved);
    const accepted = acceptCandidate(given, result.candidate!, true);
    expect(accepted.revision).toBe(5);
    expect(accepted.production.scenes[0].actors[0]).toEqual({ ...saved.production.scenes[0].actors[0], placement: "in-front" });
    expect(accepted.production.scenes[0].shots).toEqual(saved.production.scenes[0].shots);
    expect(accepted.production.scenes[1]).toEqual(saved.production.scenes[1]);
    expect(given).toEqual(saved);
  });

  it("gives a seated pose something to sit on, or a pose that fits", async () => {
    const seatless = project(space, scene("s", [actor("a", { placement: "in-front", pose: "sit-seat" })]));
    const result = await repairScene({ project: seatless, sceneId: "s", observe, ask: answers(patch(["actor", "a", "pose", "sit-floor"])).ask });
    expect(result.targets.map((item) => item.code)).toContain("no-seat");
    expect(result.status).toBe("candidate");
    for (const pose of ["stand", "kneel", "lie", "walk", "float"]) {
      const refused = await repairScene({ project: seatless, sceneId: "s", observe, ask: answers(patch(["actor", "a", "pose", pose]), patch(["actor", "a", "pose", pose])).ask });
      expect(refused.status, pose).toBe("unresolved");
    }
  });
});

describe("what a repair must keep", () => {
  const { production } = project(PLACES.yard, scene("s", [actor("a", { partId: "yard", held: { propId: "jug", hold: "carry" }, freeHands: "one" }), actor("b", { partId: "bench", placement: "in-front" })]));
  const hidden = [frame("s-1", { missing: ["Keeper"] }), frame("s-2")];
  const targets = findings(production, production.scenes[0], hidden);
  const clean = [frame("s-1"), frame("s-2")];

  // Each of these makes the warning disappear by asking for less. Every frame afterwards is clean.
  it.each<[string, (scene: Scene) => void]>([
    ["removing the required character", (item) => { item.actors.pop(); }],
    ["replacing the required character", (item) => { item.actors[1].characterId = "c"; }],
    ["framing one person instead of everyone", (item) => { item.shots[0].type = "close-up"; }],
    ["changing the subject", (item) => { item.shots[0].focusId = "b"; }],
    ["changing the foreground person", (item) => { item.shots[0].shoulderId = "b"; }],
    ["taking the prop away", (item) => { delete item.actors[0].held; }],
    ["putting the prop down", (item) => { item.actors[0].held!.hold = "rest"; }],
    ["needing no free hands", (item) => { delete item.actors[0].freeHands; }],
    ["declaring something else as not shown", (item) => { item.shots[0].unshown = ["Courier waves"]; }],
    ["rewording the action", (item) => { item.shots[0].action = "An empty yard."; }],
    ["removing the shot", (item) => { item.shots.shift(); }],
    ["setting camera numbers", (item) => { item.shots[0].yaw = 40; }],
    ["looking elsewhere", (item) => { item.actors[1].facingId = "a"; }],
    ["changing the scene's story", (item) => { item.action = "Nobody is here."; }],
  ])("refuses a candidate that clears the warning by %s", (_, edit) => {
    const after = change(production, edit);
    expect(targets).toHaveLength(1);
    expect(judge(production, after, "s", targets, { before: hidden, after: clean }).map((item) => item.code)).toContain("intent-changed");
  });

  it("refuses changes outside the scene, to assets or to the location", () => {
    for (const edit of [(item: Production) => { item.characters[0].name = "Other"; }, (item: Production) => { item.props = []; }, (item: Production) => { item.locations[0].versions[0].space.parts.pop(); }]) {
      const after = structuredClone(production);
      edit(after);
      expect(intentProblems(production, after, "s")).not.toEqual([]);
    }
  });

  it("accepts the same clean frames when only the view changed", () => {
    const after = applyPatch(production, "s", patch(["shot", "s-1", "view", "left"]).changes);
    expect(judge(production, after, "s", targets, { before: hidden, after: clean })).toEqual([]);
  });

  it("refuses a problem that stays, a new one in a sibling shot, and shots that were not drawn", () => {
    const after = applyPatch(production, "s", patch(["shot", "s-1", "view", "left"]).changes);
    const codes = (frames: Frame[]) => judge(production, after, "s", targets, { before: hidden, after: frames }).map((item) => item.code);
    expect(codes(hidden)).toEqual(["not-resolved"]);
    expect(codes([frame("s-1"), frame("s-2", { missing: ["Courier"] })])).toEqual(["new-problem"]);
    expect(codes([frame("s-1"), frame("s-2", { failed: true })])).toEqual(["new-problem"]);
    expect(codes([frame("s-1")])).toEqual(["unchecked"]);
    expect(codes([frame("s-1", { notes: ["Expected subject is too small for this shot size."] }), frame("s-2")])).toEqual(["worse-framing"]);
    expect(codes([frame("s-1", { notes: ["Keeper: more than a third of it is hidden."] }), frame("s-2")])).toEqual(["worse-framing"]);
    expect(judge(production, after, "s", findings(production, production.scenes[0], [frame("s-1", { reasons: ["Keeper: intersects Crate."] })]), { before: [frame("s-1", { reasons: ["Keeper: intersects Crate."] }), frame("s-2")], after: [frame("s-1", { reasons: ["Keeper: intersects Bench."] }), frame("s-2")] }).map((item) => item.code)).toEqual(["new-problem"]);
  });

  it.each([
    "Keeper: subject is very small in the wide shot.", "Expected subject is too small for this shot size.", "Expected subject is too large for this shot size.", "Keeper: head obstructed.", "Keeper: body obstructed.",
  ])("refuses a repair that shows everyone but adds: %s", (warning) => {
    const after = applyPatch(production, "s", patch(["shot", "s-1", "view", "left"]).changes);
    const cards = checks([warning], mustFix({ failed: false, missing: [], reasons: [] })).map((item) => `${item.title}: ${item.actual}`);
    for (const notes of [[warning], cards]) {
      const codes = (earlier: string[]) => judge(production, after, "s", targets, { before: [{ ...hidden[0], notes: earlier }, hidden[1]], after: [frame("s-1", { notes }), clean[1]] }).map((item) => item.code);
      expect(codes([])).toEqual(["worse-framing"]);
      expect(codes(notes)).toEqual([]);
    }
  });

  it("does not take a character from the landmark the story names", () => {
    const away = applyPatch(production, "s", patch(["actor", "b", "partId", "yard"]).changes);
    expect(continuityProblems(production, away, "s").map((item) => item.code)).toEqual(["left-landmark"]);
  });

  it("does not accept a wrong position by naming the part the character already stands on", () => {
    // Saved positions are never moved, so this one is reported away from the step.
    const given = project(PLACES.yard, scene("s", [actor("a", { placement: "in-front", mark: [9, 9] })])).production;
    const renamed = change(given, (item) => { item.actors[0] = { ...item.actors[0], partId: "yard", placement: "on" }; });
    const stand = (item: Production) => stageScene(PLACES.yard, item.scenes[0], characters, props).actors[0];
    expect(stand(given).unplaced).toContain("away from it");
    expect(stand(renamed)).toMatchObject({ position: stand(given).position });
    expect(stand(renamed)).not.toHaveProperty("unplaced");
    expect(continuityProblems(given, renamed, "s").map((item) => item.code)).toEqual(["left-landmark"]);
  });
});

describe("allowed changes", () => {
  const { production } = project(PLACES.yard, scene("s", [actor("a"), actor("b", { partId: "bench", placement: "in-front" })]));
  const [item] = production.scenes;
  const hidden = findings(production, item, [frame("s-1", { missing: ["Keeper"] })]);
  const placed = findings(production, item, [frame("s-1", { reasons: ["Courier: planned at Step, but the 3D blocking frame places them away from it. Choose another anchor or placement."] })]);

  it("offers only the view for a visibility problem, and staging only at scene level", () => {
    expect(allowedFields(item, hidden, "shot")).toEqual({ views: ["s-1"], actors: {} });
    expect(Object.keys(allowedFields(item, hidden, "scene").actors)).toEqual(["a", "b"]);
    expect(allowedFields(item, placed, "scene")).toEqual({ views: [], actors: { a: ["partId", "placement"] } });
  });

  it("leaves manual cameras and fields a person edited alone", () => {
    for (const extra of [{ yaw: 10 }, { height: 1 }, { distance: 2 }, { fov: 30 }, { edited: ["view"] }]) {
      const manual = structuredClone(item);
      Object.assign(manual.shots[0], extra);
      expect(allowedFields(manual, hidden, "shot").views).toEqual([]);
    }
    const edited = structuredClone(item);
    edited.actors[0].edited = ["partId", "placement"];
    expect(allowedFields(edited, placed, "scene").actors).toEqual({});
  });

  it.each<[string, [Change["target"], string, string, string][]]>([
    ["a camera number", [["shot", "s-1", "yaw", "30"]]], ["the shot type", [["shot", "s-1", "type", "close-up"]]], ["the prop", [["actor", "a", "held", ""]]],
    ["another actor", [["actor", "b", "placement", "left"]]], ["a view nobody asked about", [["shot", "s-1", "view", "left"]]], ["an unknown part", [["actor", "a", "partId", "moon"]]],
    ["an unknown placement", [["actor", "a", "placement", "above"]]], ["standing on a solid object", [["actor", "a", "partId", "crate"]]], ["the same value", [["actor", "a", "placement", "on"]]], ["one field twice", [["actor", "a", "placement", "left"], ["actor", "a", "placement", "right"]]],
    ["a pose for a placement problem", [["actor", "a", "pose", "kneel"]]], ["a valid and an invalid change", [["actor", "a", "placement", "left"], ["shot", "s-1", "fov", "20"]]],
  ])("refuses a patch with %s", (_, changes) => {
    expect(patchProblems(production, item, patch(...changes), allowedFields(item, placed, "scene"))).not.toEqual([]);
  });

  it.each([null, {}, { outcome: "patch", reason: "", changes: [] }, { outcome: "patch", reason: "", changes: "all" }])("refuses a malformed answer", (answer) => {
    expect(patchProblems(production, item, answer as Patch, allowedFields(item, placed, "scene"))).toHaveLength(1);
  });
});

describe("the repair run", () => {
  const blocked = (...extra: Scene[]) => project(PLACES.yard, scene("s", [actor("a")]), ...extra);

  it("tries a view first and staging only when no view helps", async () => {
    const given = project(PLACES.yard, scene("s", [actor("a", { partId: "yard" }), actor("b", { partId: "bench", placement: "in-front" })]));
    const seen = (works: string): Observe => async (production, id, shotIds) => shotIds.map((shotId) => frame(shotId, { missing: shotId === "s-1" && production.scenes[0].shots[0].view !== works ? ["Keeper"] : [] }));
    const easy = answers(patch(["shot", "s-1", "view", "high"]));
    expect(await repairScene({ project: given, sceneId: "s", observe: seen("high"), ask: easy.ask })).toMatchObject({ status: "candidate", attempts: [{ level: "shot" }], candidate: { affectedShotIds: ["s-1"] } });
    const hard = answers({ outcome: "cannot_repair", reason: "No.", changes: [] });
    expect(await repairScene({ project: given, sceneId: "s", observe: seen("none"), ask: hard.ask })).toMatchObject({ status: "unresolved", attempts: [{ level: "scene" }] });
    const second = answers(patch(["shot", "s-1", "view", "low"]), patch(["shot", "s-1", "view", "high"]));
    expect(await repairScene({ project: given, sceneId: "s", observe: seen("high"), ask: second.ask })).toMatchObject({ status: "candidate", attempts: [{ level: "shot" }, { level: "scene" }] });
    expect(second.prompts[1]).toContain("required in this shot but not visible");
  });

  it("lets the second attempt pair a staging change with a view for the shot it made unclear", async () => {
    const given = blocked();
    const seen: Observe = async (production, id, shotIds) => (await observe(production, id, shotIds)).map((item) => {
      const [{ actors: [courier], shots }] = production.scenes;
      const unclear = courier.placement === "in-front" && item.shotId === "s-1" && shots[0].view !== "high";
      return unclear ? { ...item, missing: ["Courier"] } : item;
    });
    const move: [Change["target"], string, string, string] = ["actor", "a", "placement", "in-front"];
    const model = answers(patch(move), patch(move, ["shot", "s-1", "view", "high"]));
    const result = await repairScene({ project: given, sceneId: "s", observe: seen, ask: model.ask });
    expect(result).toMatchObject({ status: "candidate", attempts: [{ problems: [{ code: "new-problem" }] }, { problems: [] }] });
    expect(model.prompts[1]).toContain("withChanges\":[{");
    const early = await repairScene({ project: given, sceneId: "s", observe: seen, ask: answers(patch(move, ["shot", "s-1", "view", "high"])).ask });
    expect(early.attempts[0].problems.map((item) => item.code)).toEqual(["invalid-patch"]);
  });

  it("does not offer a view that spoils the framing", async () => {
    const given = project(PLACES.yard, scene("s", [actor("a", { partId: "yard" }), actor("b", { partId: "bench", placement: "in-front" })]));
    const seen: Observe = async (production, _, shotIds) => shotIds.map((shotId) => {
      const { view } = production.scenes[0].shots[0];
      return shotId === "s-1" ? frame(shotId, { missing: view ? [] : ["Keeper"], notes: view && view !== "low" ? ["Expected subject is too small for this shot size."] : [] }) : frame(shotId);
    });
    const model = answers(patch(["shot", "s-1", "view", "low"]));
    expect((await repairScene({ project: given, sceneId: "s", observe: seen, ask: model.ask })).status).toBe("candidate");
    expect(JSON.parse(model.prompts[0].slice(model.prompts[0].indexOf("\nData: ") + 7)).viewOptions.map((item: { view: string }) => item.view)).toEqual(["low"]);
  });

  it("stops after two attempts, keeps the plan and says why", async () => {
    const given = blocked(), saved = structuredClone(given);
    const model = answers(patch(["actor", "a", "partId", "bench"]), patch(["actor", "a", "partId", "yard"], ["actor", "a", "placement", "left"]), patch(["actor", "a", "placement", "in-front"]));
    const result = await repairScene({ project: given, sceneId: "s", observe, ask: model.ask });
    expect(result.status).toBe("unresolved");
    expect(result.candidate).toBeUndefined();
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts.every((item) => item.problems.length)).toBe(true);
    expect(model.prompts).toHaveLength(2);
    expect(given).toEqual(saved);
  });

  it("asks nothing for problems it does not handle", async () => {
    const model = answers();
    const ready = project(PLACES.yard, scene("s", [actor("a", { partId: "yard" })]));
    expect(await repairScene({ project: ready, sceneId: "s", observe, ask: model.ask })).toMatchObject({ status: "nothing-to-repair", deferred: [] });
    const failed: Observe = async (_, __, ids) => ids.map((id) => frame(id, { failed: true }));
    expect((await repairScene({ project: ready, sceneId: "s", observe: failed, ask: model.ask })).deferred.map((item) => item.code)).toEqual(["frame-failed", "frame-failed"]);
    const busy = project(PLACES.yard, scene("s", [actor("a", { partId: "yard", held: { propId: "jug", hold: "carry" }, freeHands: "both" })], { shots: [shot("s-1", { unshown: ["Courier waves"] })] }));
    expect(handConflicts(busy.production, busy.production.scenes[0], busy.production.scenes[0].shots[0])).toHaveLength(1);
    expect(await repairScene({ project: busy, sceneId: "s", observe, ask: model.ask })).toMatchObject({ status: "nothing-to-repair", deferred: [{ code: "hands-busy" }] });
    expect(model.prompts).toEqual([]);
  });

  it("does not guess which of two characters with one name is meant", () => {
    const { production } = project(PLACES.yard, scene("s", [actor("a"), actor("b")]));
    production.characters = [{ id: "a", name: "Guard" }, { id: "b", name: "Guard" }] as unknown as Production["characters"];
    const [finding] = findings(production, production.scenes[0], [frame("s-1", { missing: ["Guard"] })]);
    expect(repairable(finding)).toBe(false);
  });

  it("keeps the position shared with the neighbouring scenes", async () => {
    const start = (item: Scene) => { const [x, , z] = stageScene(PLACES.yard, item, characters, props).actors[0].position; return [x, z]; };
    const stays = (id: string, mark: number[]) => scene(id, [actor("a", { mark })]);
    const first = scene("r", [actor("a", { partId: "step", placement: "left" })]);
    const middle = stays("s", start(first)), last = stays("t", start(first));
    const { production } = project(PLACES.yard, first, middle, last);
    const moved = applyPatch(production, "s", patch(["actor", "a", "placement", "right"]).changes);
    expect(continuityProblems(production, moved, "s").map((item) => item.code)).toEqual(["breaks-previous-scene", "breaks-next-scene"]);
    expect(moved.scenes[1].actors[0]).not.toHaveProperty("mark");
    const elsewhere = structuredClone(production);
    elsewhere.scenes[0].locationId = elsewhere.scenes[2].locationId = "other";
    expect(continuityProblems(elsewhere, applyPatch(elsewhere, "s", patch(["actor", "a", "placement", "right"]).changes), "s")).toEqual([]);
  });

  it("applies only with approval and only to the plan it was made from", async () => {
    const given = blocked();
    const { candidate } = await repairScene({ project: given, sceneId: "s", observe, ask: answers(patch(["actor", "a", "placement", "in-front"])).ask });
    expect(() => acceptCandidate(given, candidate!, false)).toThrow("approve");
    expect(() => acceptCandidate({ ...given, revision: 5 }, candidate!, true)).toThrow("changed");
    expect(() => acceptCandidate({ ...given, id: "q" }, candidate!, true)).toThrow("changed");
    expect(() => acceptCandidate({ ...given, production: change(given.production, (item) => { item.lighting = "Dusk"; }) }, candidate!, true)).toThrow("changed");
  });
});

describe("messages and views", () => {
  it("gives every message that can block a shot a code", () => {
    const source = ["staging.js", "shot.js", "render.js", "cameras.js", "continuity.js"].map((file) => fs.readFileSync(new URL(`./${file}`, import.meta.url), "utf8")).join("\n");
    const blocking = ["A: required in this shot but not visible.", "A: the Jug must be visible in this shot, but the 3D blocking frame does not show it.", "A: too small or too hidden to recognize in this shot.", "A: planned more than once in this scene.", "A: planned at Step, but the 3D blocking frame puts them on another level. Choose another anchor or placement.", "A: the planned location part does not exist.", "A: no clear supported position at Step. Choose another", "A: planned at Step, but the 3D blocking frame places them away from it.",
      "Jug: no level support is left where it was put down.", "Jug: A is placed on the spot where it was put down.", "Jug: no clear level surface near A to put it down.", "A: the planned Jug is not in the 3D blocking frame.", "Jug: this shot is about it, but nobody in the scene holds it.", "A: the action needs a hand free while holding the Jug. Change", "A: this action is not checked against the held Jug, and the scene was planned with a hand free.",
      "A: offered prop is out of reach.", "A: intersects Step.", "A and B overlap.", 'A: pose "x" not supported yet; using stand.', "A: sit-seat without a usable level seat; using sit-floor.", "A: seat cannot support folded legs; using sit-seat.", "Camera intersects scene geometry."];
    const codes = blocking.map((message) => issueCode(message)?.code);
    expect(codes).not.toContain(undefined);
    expect(new Set(codes).size).toBe(blocking.length);
    expect(REPAIRABLE.every((code) => codes.includes(code))).toBe(true);
    expect(source).toContain("must be visible in this shot");
  });

  it("changes the camera only for a view the plan names, and never a manual one", () => {
    const actors = stageScene(PLACES.yard, scene("s", [actor("a", { partId: "yard" })]), characters, props).actors;
    const position = (extra = {}) => compileCamera(PLACES.yard, actors, actors[0], undefined, shot("s-1", extra)).position;
    expect(position({ view: "unknown" })).toEqual(position());
    for (const view of Object.keys(VIEWS)) expect(position({ view }), view).not.toEqual(position());
    expect(position({ view: "left", yaw: 20 })).toEqual(position({ yaw: 20 }));
  });
});
