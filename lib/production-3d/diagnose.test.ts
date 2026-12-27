import { describe, expect, it } from "vitest";
import { CASES, type Case } from "./diagnose.cases";
import { diagnoseScene, fillLegacy, resolveScene } from "./diagnose";
import type { Production } from "./model";
import type { Frame, Observe } from "./repair";
import { resolveShot } from "./shot.js";

type Resolve = typeof resolveShot;
const BUGS: Record<NonNullable<Case["bug"]>, (actor: { name: string; pose: string; position: number[]; unplaced?: string }) => void> = {
  raised: (actor) => { actor.position[1] += 3.2; },
  shifted: (actor) => { actor.position[0] -= 5; actor.unplaced = `${actor.name}: planned at mooring, but the 3D blocking frame places them away from it. Choose another anchor or placement.`; },
  pose: (actor) => { if (actor.pose === "kneel") actor.pose = "stand"; },
};
const pipeline = (bug?: Case["bug"]): Resolve => bug ? (...args: Parameters<Resolve>) => { const result = resolveShot(...args); result.actors.forEach(BUGS[bug]); return result; } : resolveShot;
/** The compiler's checks. Checks on drawn pixels need a browser and are run separately. */
const observer = (resolve: Resolve): Observe => async (production, sceneId, shotIds) => shotIds.map((shotId) => {
  const scene = production.scenes.find((item) => item.id === sceneId)!, place = production.locations.find((item) => item.id === scene.locationId)!;
  const { actors, camera, warnings } = resolve(place.versions.find((item) => item.id === scene.versionId)!.space, scene, scene.shots.find((item) => item.id === shotId)!, production.characters, production.props);
  return { shotId, failed: false, missing: [], reasons: [...actors.flatMap((actor: { unplaced?: string }) => actor.unplaced ?? []), ...camera.review], notes: warnings } as Frame;
});
const find = (name: string) => CASES.find((item) => item.name === name)!;
const run = (item: Case) => diagnoseScene({ production: item.production, sceneId: "s", observe: observer(pipeline(item.bug)), resolve: pipeline(item.bug) });

describe("diagnosis", () => {
  it.each(CASES.map((item) => [item.name, item] as const))("%s", async (_, item) => {
    const saved = structuredClone(item.production);
    const found = await run(item);
    expect(found.map(({ cause, route }) => ({ cause, route }))).toEqual(item.expected.map(({ cause, route }) => ({ cause, route })));
    item.expected.forEach((expected, index) => { if (expected.code) expect(found[index].code).toBe(expected.code); });
    for (const { evidence } of found) expect(evidence.length).toBeGreaterThan(0);
    expect(item.production).toEqual(saved);
  });
});

describe("routing", () => {
  const go = (item: Case, ask: (prompt: string) => Promise<unknown>) => resolveScene({ project: { id: "x", revision: 1, production: item.production }, sceneId: "s", observe: observer(pipeline(item.bug)), resolve: pipeline(item.bug), ask });
  const patch = (field: string, value: string) => ({ outcome: "patch", reason: "Fits.", changes: [{ target: "actor", id: "p", field, value }] });

  it("asks the model only about proven planning errors", async () => {
    for (const item of CASES) {
      let asked = 0;
      await go(item, async () => { asked++; return { outcome: "cannot_repair", reason: "No.", changes: [] }; });
      expect(asked > 0, item.name).toBe(item.expected.some((expected) => expected.route === "ai-repair"));
      expect(asked, item.name).toBeLessThanOrEqual(2);
    }
  });

  it("returns a checked candidate and leaves the plan as it was", async () => {
    const item = find("standing on a platform full of sacks"), saved = structuredClone(item.production);
    const { repair } = await go(item, async () => patch("placement", "in-front"));
    expect(repair).toMatchObject({ status: "candidate", candidate: { changes: [{ field: "placement", value: "in-front" }] } });
    expect(item.production).toEqual(saved);
  });

  it("refuses a field the diagnosis did not name", async () => {
    const { diagnoses, repair } = await go(find("sitting on a seat where there is only a wall"), async () => patch("placement", "left"));
    expect(diagnoses[0].fields).toEqual(["pose"]);
    expect(repair!.status).toBe("unresolved");
    expect(repair!.attempts.flatMap((attempt) => attempt.problems.map((problem) => problem.code))).toContain("invalid-patch");
  });

  it("keeps the cause when the repair fails", async () => {
    const { diagnoses, repair } = await go(find("standing on a platform full of sacks"), async () => patch("placement", "nowhere"));
    expect(repair!.status).toBe("unresolved");
    expect(diagnoses.map((item) => item.cause)).toEqual(["planning"]);
  });

  it("fills a missing travel record on a copy, and the problem is gone", async () => {
    const item = find("a walk past a taken step without its travel record"), diagnoses = await run(item);
    const filled = fillLegacy(item.production, "s", diagnoses);
    expect(filled.scenes[0].actors[0].travel).toEqual({});
    expect(item.production.scenes[0].actors[0]).not.toHaveProperty("travel");
    expect(await run({ ...item, production: filled })).toEqual([]);
  });

  it("reports a defect with the few parts that reproduce it", async () => {
    const [{ certainty, reproduction }] = await run(find("a pipeline that lifts someone to the loft without a message"));
    expect(certainty).toBe("confirmed");
    expect(reproduction!.rule).toBe("level");
    expect((reproduction!.parts as { id: string }[]).map((part) => part.id).sort()).toEqual(["floor", "loft-post"]);
  });
});

describe("a taken place next to someone else's landmark", () => {
  it("names the object in the way and keeps the other landmark", async () => {
    const item = structuredClone(find("standing on a platform full of sacks"));
    const { space } = item.production.locations[0].versions[0];
    space.parts.push({ ...space.parts.find((part: { id: string }) => part.id === "sacks"), id: "scale", name: "scale", position: [4, 0.5, -1], dimensions: [0.6, 1, 0.6] });
    item.production.scenes[0].actors.push({ characterId: "w", partId: "scale", placement: "behind", pose: "stand", facingId: "" });
    const [found] = await run(item);
    expect(found).toMatchObject({ cause: "planning", route: "ai-repair" });
    expect(found.evidence[0]).toContain("taken by sacks.");
  });
});

describe("a problem only the drawn frame shows", () => {
  const item = find("a clean scene under a loft");
  const hides = (visible: (yaw: number) => boolean): Observe => async (production: Production, _, shotIds) => shotIds.map((shotId) => ({ shotId, failed: false, reasons: [], notes: [], missing: shotId.startsWith("1") && !visible(production.scenes[0].shots.find((shot) => shot.id === shotId)!.yaw) ? ["Porter"] : [] }));

  it("suspects the camera search only when a working camera exists, and never confirms it", async () => {
    const [found] = await diagnoseScene({ production: item.production, sceneId: "s", observe: hides((yaw) => yaw === 90) });
    expect(found).toMatchObject({ cause: "code", certainty: "suspected", route: "defect-report" });
  });

  it("stays unknown when no tried camera works, or a person set the camera", async () => {
    expect((await diagnoseScene({ production: item.production, sceneId: "s", observe: hides(() => false) }))[0]).toMatchObject({ cause: "unknown", route: "report" });
    const manual = structuredClone(item.production);
    manual.scenes[0].shots[0].yaw = 20;
    expect((await diagnoseScene({ production: manual, sceneId: "s", observe: hides((yaw) => yaw === 90) }))[0].cause).toBe("unknown");
  });

  it("does not explain a frame that could not be drawn", async () => {
    const [found] = await diagnoseScene({ production: item.production, sceneId: "s", observe: async (_, __, ids) => ids.map((shotId) => ({ shotId, failed: shotId === "1", missing: [], reasons: [], notes: [] })) });
    expect(found).toMatchObject({ code: "frame-failed", cause: "unknown" });
  });
});

describe("a side of a long part whose front is its long side", () => {
  const item = structuredClone(find("a clean scene on a jetty"));
  const { space } = item.production.locations[0].versions[0];
  space.parts.push({ ...space.parts.find((part: { id: string }) => part.id === "mooring"), id: "fence", name: "fence", position: [-9, 0.5, 0], dimensions: [0.3, 1, 16], frontDeg: 90 });
  item.production.scenes[0].actors = [{ characterId: "p", partId: "fence", placement: "in-front", pose: "stand", facingId: "" }];

  it("has no finding with the corrected staging", async () => {
    expect(await run(item)).toEqual([]);
  });

  it("is a confirmed defect when the edge is measured along the wrong axis", async () => {
    const wrong: Resolve = (...args) => {
      const result = resolveShot(...args);
      Object.assign(result.actors[0], { position: [-9 + 16 / 2 + 0.8, 0, 0], unplaced: "Porter: planned at fence, but the 3D blocking frame places them away from it. Choose another anchor or placement." });
      return result;
    };
    const [found] = await diagnoseScene({ production: item.production, sceneId: "s", observe: observer(wrong), resolve: wrong });
    expect(found).toMatchObject({ cause: "code", certainty: "confirmed", route: "defect-report", reproduction: { rule: "left-free-place" } });
  });
});
