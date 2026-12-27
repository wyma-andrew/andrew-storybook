import { describe, expect, it } from "vitest";
import { applyApprovedRepair } from "./apply-repair";
import { CASES } from "./diagnose.cases";
import { diagnoseScene, repairScope, type Diagnosis } from "./diagnose";
import { bugReport, explainCause } from "./diagnosis-report";
import type { Observe } from "./repair";
import { resolveShot } from "./shot.js";

const plan = (name: string) => structuredClone(CASES.find((item) => item.name === name)!.production);
const FULL = "standing on a platform full of sacks", WALL = "sitting on a seat where there is only a wall";
// The other cases are covered in diagnose.test.ts.
const ONE_OF_EACH = [FULL, "a full platform chosen by a person", "a walk past a taken step without its travel record", "standing on a ramp", "a gesture with full hands"];
const change = (field: string, value: string, id = "p", target: "actor" | "shot" = "actor") => ({ target, id, field, value });
const observe: Observe = async (production, sceneId, shotIds) => shotIds.map((shotId) => {
  const scene = production.scenes.find((item) => item.id === sceneId)!, { space } = production.locations[0].versions.find((item) => item.id === scene.versionId)!;
  const { actors, camera, warnings } = resolveShot(space, scene, scene.shots.find((item) => item.id === shotId)!, production.characters, production.props);
  return { shotId, failed: false, missing: [], notes: warnings, reasons: [...actors.flatMap((actor: { unplaced?: string }) => actor.unplaced ?? []), ...camera.review] };
});

describe("saving an approved repair", () => {
  it("changes only the approved field, on a copy", () => {
    const given = plan(FULL), saved = structuredClone(given);
    const after = applyApprovedRepair(given, "s", [change("placement", "in-front")], true);
    const expected = structuredClone(saved);
    expected.scenes[0].actors[0].placement = "in-front";
    expect(after).toEqual(expected);
    expect(given).toEqual(saved);
  });

  it("refuses what the browser should not have sent", () => {
    const save = (changes: unknown, name = FULL, edit = (item: ReturnType<typeof plan>) => item) => () => applyApprovedRepair(edit(plan(name)), "s", changes, true);
    expect(() => applyApprovedRepair(plan(FULL), "s", [change("placement", "in-front")], false)).toThrow("approve");
    for (const changes of [undefined, [], [null], [{ target: "actor", id: "p", field: "placement", value: 3 }]]) expect(save(changes)).toThrow(/Invalid|No changes/);
    expect(save([change("facingId", "")])).toThrow("not an editable field");
    expect(save([change("yaw", "90", "1", "shot")])).toThrow("not an editable field");
    expect(save([change("placement", "in-front", "nobody")])).toThrow("may not be changed");
    expect(save([change("placement", "in-front")], "a clean scene under a loft")).toThrow("may not be changed");
    expect(save([change("placement", "in-front")], FULL, (item) => { item.scenes[0].actors[0].edited = ["placement"]; return item; })).toThrow("may not be changed");
    expect(save([change("pose", "stand")], WALL)).toThrow("does not keep");
    expect(save([change("view", "left", "1", "shot")])).toThrow("does not resolve");
  });
});

describe("approving some shots of a repair", () => {
  const changes = [change("placement", "in-front")];
  const positions = (production: ReturnType<typeof plan>) => production.scenes[0].shots.map((shot) => {
    const [scene] = production.scenes, { space } = production.locations[0].versions[0];
    return resolveShot(space, scene, shot, production.characters, production.props).actors[0].position;
  });

  it("changes the approved shot and keeps the other as it was", () => {
    const given = plan(FULL), repaired = applyApprovedRepair(given, "s", changes, true);
    const after = applyApprovedRepair(given, "s", changes, true, ["1"]);
    expect(positions(repaired)[0]).not.toEqual(positions(given)[0]);
    expect(positions(after)).toEqual([positions(repaired)[0], positions(given)[1]]);
    expect(after.scenes[0].actors).toEqual(given.scenes[0].actors);
    expect(after.scenes[0].shots[1]).toEqual(given.scenes[0].shots[1]);
  });

  it("changes the scene itself when every shot is approved", () => {
    expect(applyApprovedRepair(plan(FULL), "s", changes, true, ["2", "1"])).toEqual(applyApprovedRepair(plan(FULL), "s", changes, true));
  });

  it("keeps an approved shot when the rest of the scene is repaired later", () => {
    const first = applyApprovedRepair(plan(FULL), "s", changes, true, ["1"]);
    const second = applyApprovedRepair(first, "s", [change("placement", "left")], true);
    expect(positions(second)[0]).toEqual(positions(first)[0]);
    expect(positions(second)[1]).not.toEqual(positions(first)[1]);
  });

  it("refuses an empty or unknown choice", () => {
    for (const shotIds of [[], ["nowhere"], "1", [1]]) expect(() => applyApprovedRepair(plan(FULL), "s", changes, true, shotIds)).toThrow("Choose");
  });

  it("still diagnoses the kept shot, and only that one", async () => {
    for (const approved of ["1", "2"]) {
      const production = applyApprovedRepair(plan(FULL), "s", changes, true, [approved]);
      const diagnoses = await diagnoseScene({ production, sceneId: "s", observe });
      expect(diagnoses).toMatchObject([{ cause: "planning", route: "ai-repair", shotIds: [approved === "1" ? "2" : "1"] }]);
    }
  });

  it("does not blame the scene for a problem of a shot's own position", async () => {
    const production = applyApprovedRepair(plan(FULL), "s", changes, true);
    production.scenes[0].shots[0].staging = { p: { partId: "loading-platform", placement: "on", pose: "stand" } };
    expect(await diagnoseScene({ production, sceneId: "s", observe })).toMatchObject([{ cause: "unknown", route: "report", shotIds: ["1"] }]);
  });
});

describe("telling a person about the cause", () => {
  const diagnose = (name: string) => diagnoseScene({ production: plan(name), sceneId: "s", observe });

  it("offers AI only for a proven planning error", async () => {
    for (const item of CASES.filter((entry) => ONE_OF_EACH.includes(entry.name))) {
      const diagnoses = await diagnose(item.name);
      expect(Boolean(repairScope(diagnoses)), item.name).toBe(diagnoses.some((entry) => entry.cause === "planning" && entry.route === "ai-repair"));
      for (const entry of diagnoses) expect(explainCause(entry).next.includes("AI can propose"), item.name).toBe(entry.route === "ai-repair");
    }
  });

  it("writes a report with evidence, a reproduction and no story text", () => {
    const production = plan(FULL);
    production.script = "SECRET SCRIPT";
    production.scenes[0].action = "SECRET ACTION";
    production.scenes[0].dialogue = "SECRET DIALOGUE";
    const base: Diagnosis = { cause: "code", certainty: "confirmed", route: "defect-report", code: null, characterIds: ["p"], shotIds: ["1"], keys: [], evidence: ["Drawn at 3.00 m."], ruledOut: [], fields: [] };
    const actor = production.scenes[0].actors[0], drawn = { name: "Porter", pose: "stand", position: [0, 3, 0] as [number, number, number] };
    const confirmed = bugReport(production, "s", { ...base, reproduction: { rule: "level", expected: "On the floor", actual: "Drawn at 3.00 m", actor, parts: [], drawn } });
    expect(confirmed).toContain('broken rule "level"');
    expect(confirmed).toContain("Certainty: confirmed");
    expect(confirmed).toContain("## Expected\nOn the floor");
    const suspected = bugReport(production, "s", { ...base, certainty: "suspected" });
    const data = JSON.parse(suspected.split("```json\n")[1].split("\n```")[0]);
    expect(data.parts).toHaveLength(production.locations[0].versions[0].space.parts.length);
    expect(data.shots).toHaveLength(1);
    expect(confirmed + suspected).not.toContain("SECRET");
  });
});
