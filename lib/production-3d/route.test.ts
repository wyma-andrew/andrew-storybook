import { expect, it, vi } from "vitest";
import type { BlockingProject } from "../3d-blocking-project";

const mock = vi.hoisted(() => ({ job: vi.fn(), row: {} as Record<string, unknown>, files: new Map<string, Uint8Array>() }));
vi.mock("@/lib/api/auth-guard", () => ({ requireFeature: async () => ({ user: { id: "owner" } }) }));
vi.mock("@/lib/dhamma-codex", () => ({ dhammaCodexConfig: async () => ({}), runProductionJob: mock.job }));
vi.mock("@/lib/supabase/route", () => ({ supabaseRoute: async () => ({
  from: () => {
    const filters: [string, unknown][] = [];
    let patch: Record<string, unknown> | undefined;
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
      update: (value: Record<string, unknown>) => { patch = value; return query; },
      maybeSingle: async () => {
        if (!filters.every(([key, value]) => mock.row[key] === value)) return { data: null, error: null };
        if (patch) Object.assign(mock.row, structuredClone(patch));
        return { data: structuredClone(mock.row), error: null };
      },
    };
    return query;
  },
  storage: { from: () => ({
    upload: async (path: string, bytes: Uint8Array) => { mock.files.set(path, bytes); return { error: null }; },
    download: async (path: string) => ({ data: { arrayBuffer: async () => mock.files.get(path) }, error: null }),
    remove: async (paths: string[]) => { paths.forEach((path) => mock.files.delete(path)); },
    createSignedUrl: async (path: string, _expires: number, options?: { download: string }) => ({ data: { signedUrl: `https://storage.example/${path}?download=${options?.download ?? ""}` }, error: null }),
  }) },
}) }));

import { POST } from "@/app/api/visual-continuity/production/route";
import { EMPTY_BLOCKING_STATE } from "../3d-blocking-project";
import { handConflicts } from "./continuity.js";
import { CASES } from "./diagnose.cases";
import { DIRECTOR_SKILLS } from "./director-skills";
import { RULES } from "./repair";
import { HANDS_RULE, LANGUAGE_RULE, LOCATION_RULE, mergeScenes, PACING_RULE, planContext, productionFrom, REQUIRED_RULE, CAMERA_RULE, SITUATION_RULE, UNSHOWN_RULE, type Production } from "./model";
import { activeVersion, mergePropAssets, missingCarryover } from "./prop-associations";
import { shotAttachments, shotPrompt } from "./prompts.js";
import { resolveShot } from "./shot.js";
import { compileSpace } from "./space.js";

it("saves a full generic story with private masters, version pinning and final image", async () => {
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: structuredClone(EMPTY_BLOCKING_STATE) };
  let project = mock.row as unknown as BlockingProject;
  const run = async (action: string, details: Record<string, unknown> = {}) => {
    const response = await POST(new Request("http://localhost/api", {
      method: "POST", body: JSON.stringify({ projectId: "project", revision: project.revision, action, ...details }),
    }));
    const payload = await response.json();
    expect(response.status, JSON.stringify(payload)).toBe(200);
    project = payload.project;
    return productionFrom(project.state);
  };
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  await run("save-script", { script: "A traveler walks to a forest clearing." });
  mock.job.mockResolvedValueOnce({
    period: "other",
    characters: [{ existingId: "", knownIdentity: "", name: "Traveler", age: "40", facialFeatures: "Oval face", bodyProportions: "Average", hairstyle: "Black hair", skinTone: "Brown", clothing: "Cotton robe" }],
    locations: [{ existingId: "", name: "Clearing", description: "Trees and packed dirt", situation: " A quiet wild clearing. " }], props: [],
  });
  const assets = await run("assets");
  expect(assets.workspace?.step).toBe("Assets");
  expect(assets.period).toBe("other");
  expect(assets.locations[0].situation).toBe("A quiet wild clearing.");
  expect(String(mock.job.mock.calls.at(-1)?.[2])).toContain(SITUATION_RULE);
  const locationWorkspace = await run("workspace", { step: "Locations" });
  expect(locationWorkspace.workspace?.step).toBe("Locations");
  const locationId = assets.locations[0].id;
  const characterId = assets.characters[0].id;
  await run("upload-master", { locationId, image, direction: "Front" });
  await run("upload-master", { locationId, image, direction: "Left" });
  await run("upload-character", { characterId, image });
  mock.job.mockResolvedValueOnce({ setting: "exterior", bounds: [12, 5, 12], architectureReview: [], parts: [{ id: "ground", kind: "ground", name: "Ground", position: [0, -0.05, 0], yawDeg: 0, dimensions: [12, 0.1, 12] }] });
  const analyzed = await run("analyze", { locationId });
  expect(analyzed.locations[0].candidate).toBeUndefined();
  expect(analyzed.locations[0].versions[0].space.parts[0].kind).toBe("ground");
  expect(mock.job.mock.calls.at(-1)?.[4]).toEqual([image, image]);
  const versionId = analyzed.locations[0].versions[0].id;
  await run("upload-material", { locationId, versionId, image });
  const withoutSheet = await run("remove-material", { locationId, versionId });
  expect(withoutSheet.locations[0].versions[0].id).toBe(versionId);
  expect(withoutSheet.locations[0].versions[0].material).toBeUndefined();
  await run("upload-material", { locationId, versionId, image });
  mock.job.mockResolvedValueOnce({ scenes: [{ locationId, action: "Traveler walks", dialogue: "", lighting: "", actors: [{ characterId, partId: "ground", pose: "walk", placement: "on", facingId: "" }], shots: [{ type: "wide", action: "Traveler walks through clearing", focusId: characterId, shoulderId: "", unshown: ["Traveler waves"] }] }] });
  const planned = await run("scenes");
  const sceneId = planned.scenes[0].id;
  expect(String(mock.job.mock.calls.at(-1)?.[2])).toContain('"situation":"A quiet wild clearing."');
  const instruction = String(mock.job.mock.calls.at(-1)?.[2]);
  for (const rule of [LANGUAGE_RULE, UNSHOWN_RULE, HANDS_RULE, LOCATION_RULE, REQUIRED_RULE, CAMERA_RULE]) expect(instruction).toContain(rule);
  expect(instruction.startsWith(`${PACING_RULE}\n${DIRECTOR_SKILLS}\n`)).toBe(true);
  expect(instruction.split(DIRECTOR_SKILLS)).toHaveLength(2);
  expect(instruction).not.toMatch(/only when the narrative changes them|absent in establishing shots|Return all scenes|For an arrival or entry, use walk/);
  expect(instruction).not.toMatch(/each distinct action|one or more cinematic shots/);
  expect(planned.scenes[0].shots[0].unshown).toEqual(["Traveler waves"]);
  const shotId = planned.scenes[0].shots[0].id;
  expect(planned.workspace).toEqual({ step: "Storyboard", shotId, previewTab: "blocking" });
  const uploaded = await run("upload-result", { sceneId, shotId, image });
  expect(uploaded.workspace?.previewTab).toBe("final");
  const selected = await run("workspace", { step: "Storyboard", shotId, previewTab: "blocking" });
  expect(selected.workspace).toEqual({ step: "Storyboard", shotId, previewTab: "blocking" });
  const download = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "image-url", path: uploaded.scenes[0].shots[0].result?.path, downloadName: "final.jpg" }) }));
  expect(download.status).toBe(200);
  expect((await download.json()).url).toContain("download=final.jpg");
  const unicodeDownload = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "image-url", path: uploaded.scenes[0].shots[0].result?.path, downloadName: "2-မြတ်စွာဘုရား.jpg" }) }));
  expect(unicodeDownload.status).toBe(200);
  expect(new URL((await unicodeDownload.json()).url).searchParams.get("download")).toBe("2-မြတ်စွာဘုရား.jpg");
  expect(uploaded.scenes[0].shots[0].result?.path).toMatch(/^owner\/project\//);
  await run("edit-location-part", { locationId, partId: "ground", dimensions: [14, 0.1, 14] });
  const versions = await run("approve", { locationId });
  expect(versions.scenes[0].versionId).toBe(versionId);
  expect(versions.locations[0].versions).toHaveLength(2);
  const stale = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "save-script", script: "Stale" }) }));
  expect(stale.status).toBe(409);
  const restaged = await run("restage", { sceneId });
  expect(restaged.scenes[0].versionId).toBe(restaged.locations[0].versions[1].id);
  for (const [action, details] of [["restage", {}], ["edit-actor", { characterId, placement: "on" }], ["edit-actor", { characterId, pose: "kneel" }]] as const) {
    productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].actors[0].mark = [1, 2];
    const edited = await run(action, { sceneId, ...details });
    expect(edited.scenes[0].actors[0].mark).toEqual("pose" in details ? [1, 2] : undefined);
    expect(edited.scenes[0].shots[0].unshown).toEqual("pose" in details ? undefined : ["Traveler waves"]);
  }
  productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].shots[0].unshown = ["Traveler waves"];
  const reworded = await run("edit-shot", { sceneId, shotId, actionText: "Traveler rests" });
  expect(reworded.scenes[0].shots[0]).toMatchObject({ action: "Traveler rests" });
  expect(reworded.scenes[0].shots[0]).not.toHaveProperty("unshown");
});

it("restages copied light with the version and keeps a hand conflict flagged until it is resolved", async () => {
  const space = (light: string) => compileSpace({ setting: "exterior", bounds: [12, 5, 12], parts: [], appearanceSummary: `Plain yard. ${light}.` }, "yard", "Yard");
  const actor = { characterId: "a", partId: "ground", pose: "stand", placement: "on", facingId: "", held: { propId: "tray", hold: "carry" }, freeHands: "both" };
  const scene = (id: string, lighting: string) => ({ id, locationId: "yard", versionId: "v1", action: "", dialogue: "", lighting, actors: [structuredClone(actor)],
    shots: [{ id: `${id}-shot`, action: "Waves", unshown: ["Porter waves"], type: "medium", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false }] });
  const saved = { version: 2, script: "", extractedScript: "", characterImages: {}, characters: [{ id: "a", name: "Porter" }],
    props: [{ id: "tray", name: "Tray", description: "", handheld: { shape: "flat", size: 0.4, grip: "two-hands", color: "" } }],
    locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", space: space("Cold morning light"), references: [] }, { id: "v2", space: space("Warm noon light"), references: [] }] }],
    scenes: [scene("copied", "Cold morning light"), scene("written", "Torch light at night")] } as unknown as Production;
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: saved } };
  const run = async (action: string, details: Record<string, unknown>) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, ...details }) }));
    expect(response.status).toBe(200);
    return productionFrom((JSON.parse(JSON.stringify(mock.row)) as BlockingProject).state).scenes;
  };
  expect((await run("restage", { sceneId: "copied" })).map(({ versionId, lighting }) => [versionId, lighting])).toEqual([["v2", "Warm noon light"], ["v1", "Torch light at night"]]);
  expect((await run("restage", { sceneId: "written" }))[1]).toMatchObject({ versionId: "v2", lighting: "Torch light at night" });
  const edit = (details: Record<string, unknown>) => run("edit-actor", { sceneId: "copied", characterId: "a", ...details }).then(([{ shots }]) => shots[0].unshown);
  expect(await edit({ pose: "kneel" })).toEqual(["Porter waves"]);
  expect(await edit({ held: { propId: "tray", hold: "offer" } })).toEqual(["Porter waves"]);
  const reword = async (actionText: string) => { const scenes = await run("edit-shot", { sceneId: "copied", shotId: "copied-shot", actionText }); return { shot: scenes[0].shots[0], conflicts: handConflicts(saved, scenes[0], scenes[0].shots[0]) }; };
  expect((await reword("Waves")).shot.unshown).toEqual(["Porter waves"]);
  const reworded = await reword("Waves with both arms");
  expect(reworded.shot).not.toHaveProperty("unshown");
  expect(reworded.conflicts).toEqual([expect.stringContaining("not checked against the held Tray")]);
  expect(await edit({ pose: "stand" })).toBeUndefined();
  expect((await reword("Waves again")).conflicts).toHaveLength(1);
  expect(await edit({ held: null })).toBeUndefined();
  expect((await reword("Rests")).conflicts).toEqual([]);
  await edit({ held: { propId: "tray", hold: "carry" } });
  await run("edit-shot", { sceneId: "copied", shotId: "copied-shot", actionText: "Rests" });
  const holding = (details: Record<string, unknown>) => run("edit-actor", { sceneId: "copied", characterId: "a", ...details }).then(([{ actors }]) => actors[0].held);
  const put = await holding({ held: { propId: "tray", hold: "rest", spot: [99, 99, 0] } });
  expect(put).toEqual({ propId: "tray", hold: "rest", spot: [expect.any(Number), expect.any(Number), expect.any(Number)] });
  expect(Math.hypot(put!.spot![0], put!.spot![1])).toBeLessThan(1.3);
  expect(await holding({ pose: "kneel" })).toEqual(put);
  expect(await holding({ placement: "left" })).toEqual(put);
  expect(await holding({ held: { propId: "tray", hold: "carry" } })).toEqual({ propId: "tray", hold: "carry" });
});

it("replaces an earlier arrival, and a second copy, when the operator places a character", async () => {
  const space = compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
    { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
    { id: "step", name: "Step", kind: "platform", shape: "box", position: [0, 0.15, 0], dimensions: [0.5, 0.3, 0.3], yawDeg: 0 },
    { id: "gate", name: "Gate", kind: "platform", shape: "box", position: [9, 0.15, 0], dimensions: [0.5, 0.3, 0.3], yawDeg: 0 },
  ] }, "yard", "Yard");
  const travel = { from: [0, 6] };
  const actor = (extra = {}) => ({ characterId: "a", partId: "ground", pose: "walk", placement: "on", facingId: "", ...extra });
  const scene = (id: string, actors: unknown[]) => ({ id, locationId: "yard", versionId: "v1", action: "", dialogue: "", lighting: "", actors,
    shots: [{ id: `${id}-shot`, action: "Arrives", unshown: [], type: "wide", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false }] });
  const saved = { version: 2, script: "", extractedScript: "", characterImages: {}, characters: [{ id: "a", name: "Porter" }, { id: "b", name: "Guard" }], props: [],
    locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", space, references: [] }] }],
    scenes: [scene("arrive", [actor({ travel })]), scene("twice", [actor(), actor({ characterId: "b" }), actor({ pose: "kneel" })])] } as unknown as Production;
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: saved } };
  const edit = async (sceneId: string, details: Record<string, unknown>, action = "edit-actor") => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, sceneId, characterId: "a", ...details }) }));
    expect(response.status).toBe(200);
    const current = productionFrom((mock.row as unknown as BlockingProject).state);
    const item = current.scenes.find(({ id }) => id === sceneId)!;
    return { actors: item.actors, resolved: resolveShot(space, item, item.shots[0], current.characters, current.props) };
  };
  expect((await edit("arrive", { partId: "gate" })).actors[0].travel).toEqual(travel);
  const kneeling = await edit("arrive", { pose: "kneel" });
  expect(kneeling.resolved.actors[0].unplaced).toContain("planned at Gate");
  const placed = await edit("arrive", { partId: "step" });
  expect(placed.actors[0]).not.toHaveProperty("travel");
  expect(placed.resolved.actors[0].unplaced).toContain("planned at Step");
  expect((await edit("arrive", {}, "restage")).resolved.actors[0].unplaced).toContain("planned at Step");

  const { actors, resolved } = await edit("twice", { pose: "stand" });
  expect(actors.map(({ characterId, pose }) => [characterId, pose])).toEqual([["a", "stand"], ["b", "walk"]]);
  expect(resolved.camera.review).toEqual([]);
});

it("leaves pacing to the director, without counts or a fixed order of shot types", () => {
  expect(PACING_RULE).toBeTypeOf("string");
  expect(PACING_RULE).not.toMatch(/\d|\b(two|three|four|five|maximum|minimum|at most)\b/i);
  expect(PACING_RULE).not.toMatch(/\b(wide|medium|close-up|over-shoulder)\b/i);
});

it("keeps the scene and shot counts the director chose", () => {
  const { production } = CASES[0], base = production.scenes[0];
  const planned = (pose: string, count: number) => ({ ...base, lighting: "", actors: base.actors.map((actor) => ({ ...actor, pose, movement: "stay" })),
    shots: Array.from({ length: count }, (_, index) => ({ type: "medium", action: `Moment ${index}`, focusId: "", shoulderId: "", unshown: [] })) });
  const merged = mergeScenes({ scenes: [planned("stand", 5), planned("kneel", 1)] }, production);
  expect(merged.map((scene) => scene.shots.map((shot) => shot.action))).toEqual([["Moment 0", "Moment 1", "Moment 2", "Moment 3", "Moment 4"], ["Moment 0"]]);
  expect(merged.map((scene) => scene.actors[0].pose)).toEqual(["stand", "kneel"]);
});

it("keeps later scenes as they are when an earlier one is edited", async () => {
  const space = compileSpace({ setting: "exterior", bounds: [40, 6, 40], parts: [
    { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [40, 0.1, 40], yawDeg: 0 },
    { id: "deck", name: "Deck", kind: "platform", shape: "box", position: [9, 0.15, 0], dimensions: [3, 0.3, 3], yawDeg: 0 },
  ] }, "yard", "Yard");
  const base = { version: 2, script: "", extractedScript: "", characterImages: {}, characters: [{ id: "a", name: "Porter" }],
    props: [{ id: "jar", name: "Jar", description: "", handheld: { shape: "vessel", size: 0.3, grip: "two-hands", color: "" } }],
    locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", space, references: [] }] }], scenes: [] } as unknown as Production;
  const planned = { locationId: "yard", action: "Rests", dialogue: "", lighting: "", actors: [{ characterId: "a", partId: "ground", pose: "kneel", placement: "on", facingId: "", movement: "stay", held: { propId: "jar", hold: "rest" } }],
    shots: [{ type: "wide", action: "Rests", focusId: "a", shoulderId: "", unshown: [] }] };
  const scenes = mergeScenes({ scenes: [planned, planned] }, base);
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: { ...base, scenes } } };
  const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "edit-actor", sceneId: scenes[0].id, characterId: "a", partId: "deck", held: { propId: "jar", hold: "rest" } }) }));
  expect(response.status).toBe(200);
  const [first, second] = productionFrom((mock.row as unknown as BlockingProject).state).scenes;
  expect(first.actors[0].held!.spot).not.toEqual(scenes[0].actors[0].held!.spot);
  expect(second).toEqual(scenes[1]);
});

it("saves nothing and removes the upload when the project changes during the operation", async () => {
  const state = structuredClone(EMPTY_BLOCKING_STATE);
  const production = productionFrom(state);
  production.script = production.extractedScript = "Someone waits.";
  production.characters = [{ id: "a", name: "Porter" }] as Production["characters"];
  production.locations = [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", references: [], space: compileSpace({ setting: "exterior", bounds: [12, 5, 12], parts: [] }, "yard", "Yard") }] }];
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...state, production } };
  mock.files.clear();
  const post = async (action: string, details: Record<string, unknown> = {}) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, ...details }) }));
    return { status: response.status, error: (await response.json()).error };
  };
  const changed = { status: 400, error: "Project changed during the operation." };
  mock.job.mockImplementationOnce(async () => {
    mock.row.revision = 5;
    return { scenes: [{ locationId: "yard", action: "Waits", dialogue: "", lighting: "", actors: [], shots: [{ type: "wide", action: "Waits", focusId: "", shoulderId: "", unshown: [] }] }] };
  });
  const before = structuredClone(mock.row);
  expect(await post("scenes")).toEqual(changed);
  expect(mock.row).toEqual({ ...before, revision: 5 });
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const set = mock.files.set.bind(mock.files);
  const during = vi.spyOn(mock.files, "set").mockImplementationOnce((path, bytes) => { mock.row.revision = 6; return set(path, bytes); });
  expect(await post("upload-character", { characterId: "a", image })).toEqual(changed);
  during.mockRestore();
  expect(mock.files.size).toBe(0);
  expect(mock.row).toEqual({ ...before, revision: 6 });
});

it("configures an existing prop as handheld and carries its approved reference across locations", async () => {
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  const place = (id: string) => ({ id, name: id, description: "", references: [], versions: [{ id: `${id}-v1`, references: [],
    space: compileSpace({ setting: "exterior", bounds: [12, 5, 12], parts: [{ id: "crate", name: "Crate", kind: "prop", shape: "box", position: [3, 0.5, 0], dimensions: [1, 1, 1], yawDeg: 0 }] }, id, id),
    keyObjects: { crate: { approved: true, image: { path: "crate.jpg", direction: "" } } } }] });
  const actor = (characterId: string) => ({ characterId, partId: "ground", pose: "stand", placement: "on", facingId: "" });
  const scene = (id: string) => ({ id, locationId: id, versionId: `${id}-v1`, action: "", dialogue: "", lighting: "", actors: [actor("a"), actor("b")],
    shots: [{ id: `${id}-shot`, action: "Waits", type: "medium", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false }] });
  const saved = { version: 2, script: "Story", extractedScript: "Story", characterImages: {}, characters: [{ id: "a", name: "Merchant" }, { id: "b", name: "Guard" }],
    props: [{ id: "prop-scroll", name: "Scroll", description: "Rolled palm leaf" }, { id: "prop-cart", name: "Cart", description: "Ox cart" }],
    locations: [place("market"), place("gate")], scenes: [scene("market"), scene("gate")] } as unknown as Production;
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: saved } };
  mock.files.clear();
  mock.job.mockClear();
  const post = async (action: string, details: Record<string, unknown> = {}) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, ...details }) }));
    return { status: response.status, payload: await response.json() };
  };
  const reload = () => productionFrom((JSON.parse(JSON.stringify(mock.row)) as BlockingProject).state);
  const run = async (action: string, details: Record<string, unknown> = {}) => {
    const { status, payload } = await post(action, details);
    expect(status, JSON.stringify(payload)).toBe(200);
    return reload();
  };
  const scroll = (production: Production) => production.props.find(prop => prop.id === "prop-scroll")!;
  const flow = (production: Production, index: number, pixels = 120) => {
    const current = production.scenes[index];
    const shot = current.shots[0];
    const version = production.locations.find(item => item.id === current.locationId)!.versions[0];
    const { actors } = resolveShot(version.space, current, shot, production.characters, production.props);
    const visible = { screen: "centre", region: "centre", edges: [], cropped: false, pixels };
    const observation = { objects: [{ id: "crate", ...visible, pixels: 200, partial: false }], keyLight: "", spatialRelationships: [],
      actors: actors.map((item: { name: string; pose: string; held?: object }) => ({ name: item.name, pose: item.pose, view: "in profile", inFrame: true, bodyParts: [], ...visible, ...(item.held ? { held: { ...item.held, ...visible } } : {}) })) } as unknown as Parameters<typeof shotAttachments>[0]["observation"];
    const attachments = shotAttachments({ version, scene: current, shot, characters: production.characters, characterImages: {}, props: production.props, observation, blockingFilename: "frame.png" });
    return { attachments, files: attachments.map(item => item.filename), prompt: shotPrompt({ shot, space: version.space, observation, attachments, props: production.props }) };
  };

  expect((await post("upload-key-object", { propId: "prop-scroll", image })).status).toBe(400);
  expect((await post("edit-prop", { propId: "prop-scroll", handheld: { shape: "cloud" } })).status).toBe(400);
  expect(mock.files.size).toBe(0);
  const scenes = JSON.stringify(reload().scenes);
  let production = await run("edit-prop", { propId: "prop-scroll", handheld: { shape: "rod", size: 0.4, grip: "one-hand" } });
  expect(scroll(production)).toMatchObject({ id: "prop-scroll", handheld: { shape: "rod", size: 0.4, grip: "one-hand" } });
  expect(JSON.stringify(production.scenes)).toBe(scenes);
  expect((await post("approve-key-object", { propId: "prop-scroll", approved: true })).status).toBe(400);

  for (const sceneId of ["market", "gate"]) production = await run("edit-actor", { sceneId, characterId: "a", held: { propId: "prop-scroll", hold: "carry" } });
  expect((await post("edit-actor", { sceneId: "gate", characterId: "b", held: { propId: "prop-scroll", hold: "offer" } })).payload.error).toContain("already holds");
  expect((await post("edit-actor", { sceneId: "gate", characterId: "b", held: { propId: "prop-cart", hold: "carry" } })).status).toBe(400);
  expect((await post("edit-prop", { propId: "prop-scroll", handheld: null })).payload.error).toContain("actors holding it");

  production = await run("upload-key-object", { propId: "prop-scroll", image });
  expect(scroll(production).reference).toMatchObject({ approved: true });
  expect(flow(production, 0).files).toEqual(["frame.png", "market-Crate.jpg", "Scroll.jpg"]);
  production = await run("approve-key-object", { propId: "prop-scroll", approved: false });
  expect(flow(production, 0).files).toEqual(["frame.png", "market-Crate.jpg"]);
  expect(flow(production, 0).prompt).toContain("carrying the Scroll in the right hand");
  production = await run("approve-key-object", { propId: "prop-scroll", approved: true });
  const path = scroll(production).reference!.image.path;
  expect(Buffer.from(mock.files.get(path)!).toString("base64")).toBe(image);
  expect((await (await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "image-data", path }) }))).json()).imageBase64).toBe(image);

  for (const index of [0, 1]) {
    const { attachments, files, prompt } = flow(production, index);
    expect(files).toEqual(["frame.png", `${["market", "gate"][index]}-Crate.jpg`, "Scroll.jpg"]);
    expect(attachments[2].image?.path).toBe(path);
    for (const item of attachments) expect(prompt).toContain(`\n- ${item.filename}`);
    expect(prompt).not.toMatch(/\bImage \d/);
    const hidden = flow(production, index, 4);
    expect(hidden.files).toEqual(["frame.png", `${["market", "gate"][index]}-Crate.jpg`]);
    expect(hidden.prompt).not.toContain("Scroll");
  }
  expect(production.locations.every(location => !location.versions[0].keyObjects?.["prop-scroll"])).toBe(true);

  const extracted = mergePropAssets(production.props, [{ existingId: "prop-scroll", name: "Palm-leaf scroll", description: "New text", handheld: { shape: "flat", size: 0.2, grip: "two-hands", color: "" } }]);
  expect(extracted[0]).toMatchObject({ id: "prop-scroll", handheld: scroll(production).handheld, reference: scroll(production).reference });
  expect(mergePropAssets(production.props, []).map(prop => prop.id)).toEqual(["prop-scroll"]);
  expect(mergePropAssets(production.props, [], new Set(["prop-cart"])).map(prop => prop.id)).toEqual(["prop-scroll", "prop-cart"]);

  expect((await post("upload-key-object", { propId: "prop-scroll", image: "bm90IGEganBlZw==" })).status).toBe(400);
  expect(scroll(reload()).reference).toEqual({ approved: true, image: { path, direction: "" } });
  await run("approve-key-object", { propId: "prop-scroll", approved: false });
  production = await run("upload-key-object", { propId: "prop-scroll", image });
  expect(scroll(production).reference!.approved).toBe(true);
  expect(scroll(production).reference!.image.path).not.toBe(path);
  expect(flow(production, 1).files).toEqual(["frame.png", "gate-Crate.jpg", "Scroll.jpg"]);
  production = await run("edit-actor", { sceneId: "market", characterId: "a", held: null });
  expect(production.scenes[0].actors[0]).toEqual(actor("a"));
  expect(mock.job).not.toHaveBeenCalled();
});

it("reuses an approved location image when a matched prop becomes handheld", async () => {
  const reference = { approved: true, image: { path: "owner/project/jar.jpg", direction: "" } };
  const space = compileSpace({ setting: "exterior", bounds: [12, 5, 12], parts: [{ id: "jar", name: "Clay jar", kind: "prop", shape: "cylinder", position: [2, 0.2, 0], dimensions: [0.3, 0.4, 0.3], yawDeg: 0 }] }, "yard", "Yard");
  const production = { version: 2, script: "", extractedScript: "", characterImages: {}, characters: [], scenes: [], props: [{ id: "prop-jar", name: "Clay jar", description: "" }],
    locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", space, references: [], keyObjects: { "prop-jar": reference } }] }] };
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "edit-prop", propId: "prop-jar", handheld: { shape: "vessel", size: 0, grip: "two-hands" } }) }));
  expect(response.status).toBe(200);
  const saved = productionFrom((mock.row as unknown as BlockingProject).state);
  expect(saved.props[0]).toMatchObject({ reference, handheld: { shape: "vessel", size: 0.28 }, handheldSource: "manual" });
  expect(saved.locations[0].versions[0].keyObjects?.["prop-jar"]).toEqual(reference);
});

it("builds a location from the script and keeps its photos apart from the master images", async () => {
  const state = structuredClone(EMPTY_BLOCKING_STATE), production = productionFrom(state);
  production.script = "A monk crosses the yard.";
  production.locations = [{ id: "yard", name: "Yard", description: "Walled yard", references: [], versions: [] }];
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...state, production } };
  const post = async (action: string, details: Record<string, unknown> = {}) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, locationId: "yard", ...details }) }));
    return { status: response.status, location: productionFrom((mock.row as unknown as BlockingProject).state).locations[0] };
  };
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  mock.job.mockResolvedValueOnce({ setting: "exterior", bounds: [40, 9, 40], parts: [{ id: "ground", kind: "ground", shape: "box", name: "Ground", position: [0, -0.05, 0], yawDeg: 0, dimensions: [40, 0.1, 40] }] });
  const built = await post("design");
  expect(built.status).toBe(200);
  expect(mock.job.mock.calls.at(-1)?.slice(1, 3)).toEqual(["design", expect.stringContaining("A monk crosses the yard.")]);
  expect(mock.job.mock.calls.at(-1)?.[4]).toBeUndefined();
  expect(built.location.candidate).toBeUndefined();
  const [version] = built.location.versions;
  expect(version).toMatchObject({ designed: true, references: [] });

  for (const direction of ["Back", "Front", "Back"]) expect((await post("upload-location-photo", { versionId: version.id, direction, image })).status).toBe(200);
  expect((await post("upload-location-photo", { versionId: version.id, direction: "Left", image })).status).toBe(400);
  const { location } = await post("workspace");
  expect(location.references).toEqual([]);
  expect(location.versions[0].references.map((ref) => ref.direction)).toEqual(["Front", "Back"]);
  expect(location.versions[0].space).toEqual(version.space);

  mock.job.mockResolvedValueOnce({ parts: [] });
  expect((await post("design")).status).toBe(400);
});

it("activates complete analyses and protects the active version, its images and pinned scenes", async () => {
  const part = (id: string, kind: string, name: string, x: number) => ({ id, kind, name, shape: "box", position: [x, 0.5, 0], yawDeg: 0, dimensions: kind === "ground" ? [12, 0.1, 12] : [1, 1, 1] });
  const analysis = (urn: string, extra: Record<string, unknown> = {}) => ({ setting: "exterior", bounds: [12, 5, 12], architectureReview: [],
    parts: [part("ground", "ground", "Ground", 0), part(urn, "prop", "Clay urn", 2), part("cart", "prop", "Cart", -2)],
    designGroups: [{ name: "Clay urn", description: "Clay", rootIds: [urn] }], ...extra });
  const state = structuredClone(EMPTY_BLOCKING_STATE);
  const production = productionFrom(state);
  production.props = [{ id: "cart", name: "Cart", description: "" }];
  production.locations = [{ id: "yard", name: "Yard", description: "", references: [{ path: "a.jpg", direction: "Front" }], versions: [] }];
  mock.files.set("a.jpg", new Uint8Array([255, 216])).set("b.jpg", new Uint8Array([255, 216]));
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...state, production } };
  const post = async (action: string, details: Record<string, unknown> = {}) => {
    const { revision } = mock.row;
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision, action, locationId: "yard", ...details }) }));
    return { status: response.status, payload: await response.json() };
  };
  const saved = () => productionFrom((mock.row as unknown as BlockingProject).state);
  const run = async (action: string, details = {}) => {
    const { status, payload } = await post(action, details);
    expect(status, JSON.stringify(payload)).toBe(200);
    return saved().locations[0];
  };
  const analyze = (raw: unknown) => { mock.job.mockResolvedValueOnce(raw); return run("analyze"); };
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");

  let yard = await analyze(analysis("urn"));
  const first = yard.versions[0];
  const urnId = saved().props.find((prop) => prop.source === "location")!.id!;
  await run("upload-material", { versionId: first.id, image });
  await run("upload-key-object", { versionId: first.id, propId: "cart", image });
  await run("upload-key-object", { versionId: first.id, propId: urnId, image });
  yard = await run("approve-key-object", { versionId: first.id, propId: urnId, approved: false });
  const { material, keyObjects } = yard.versions[0];
  const live = (mock.row as unknown as BlockingProject).state.production!;
  live.scenes = [{ id: "scene", locationId: "yard", versionId: first.id, action: "", dialogue: "", lighting: "", actors: [], shots: [] }];

  const before = structuredClone(mock.row);
  for (const parts of [[], [{ id: "broken", kind: "wall" }]]) {
    mock.job.mockResolvedValueOnce(analysis("urn", { parts }));
    expect(await post("analyze")).toMatchObject({ status: 400 });
  }
  mock.job.mockRejectedValueOnce(Error("offline"));
  expect((await post("analyze")).status).toBe(400);
  expect(mock.row).toEqual(before);

  yard = await analyze(analysis("urn", { architectureReview: [{ kind: "wall", status: "omitted", note: "Long wall" }] }));
  expect(yard.candidate?.space.incomplete).toEqual(["Architecture — wall omitted: Long wall."]);
  expect(yard.versions).toHaveLength(1);
  expect(planContext(saved()).locations[0].parts).toHaveLength(3);
  expect((await run("discard-candidate")).candidate).toBeUndefined();

  yard = await analyze(analysis("vase"));
  const second = yard.versions[1];
  expect(activeVersion(yard)!.id).toBe(second.id);
  expect(second.material).toEqual(material);
  expect(second.keyObjects!.cart).toEqual(keyObjects!.cart);
  expect(Object.values(second.keyObjects!)).toContainEqual({ ...keyObjects![urnId], approved: false });
  expect(missingCarryover(saved(), yard)).toEqual([]);
  expect(saved().scenes[0].versionId).toBe(first.id);

  yard = await run("use-version", { versionId: first.id });
  expect(activeVersion(yard)!.id).toBe(first.id);
  expect((await post("use-version", { versionId: "other" })).status).toBe(400);

  (mock.row as unknown as BlockingProject).state.production!.locations[0].references = [{ path: "b.jpg", direction: "Front" }];
  yard = await analyze(analysis("urn", { parts: [part("ground", "ground", "Ground", 0), part("one", "prop", "Cart", 2), { ...part("two", "prop", "Cart", 4), dimensions: [2, 2, 2] }], designGroups: [] }));
  const third = yard.versions[2];
  expect(activeVersion(yard)!.id).toBe(third.id);
  expect(third.material).toBeUndefined();
  expect(missingCarryover(saved(), yard).map((message) => message.split(":")[0])).toEqual(["Design sheet", "Cart", "Clay urn"]);
  expect(yard.versions[0]).toMatchObject({ propAssociations: { cart: ["cart"] }, keyObjects });
});

it("saves nothing when an analysis is stopped", async () => {
  const state = structuredClone(EMPTY_BLOCKING_STATE);
  const production = productionFrom(state);
  production.locations = [{ id: "yard", name: "Yard", description: "", references: [{ path: "a.jpg", direction: "Front" }], versions: [] }];
  mock.files.set("a.jpg", new Uint8Array([255, 216]));
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...state, production } };
  const controller = new AbortController();
  mock.job.mockImplementationOnce(async () => {
    controller.abort();
    return { setting: "exterior", bounds: [12, 5, 12], architectureReview: [], designGroups: [],
      parts: [{ id: "ground", kind: "ground", name: "Ground", shape: "box", position: [0, 0, 0], yawDeg: 0, dimensions: [12, 0.1, 12] }] };
  });
  const response = await POST(new Request("http://localhost/api", { method: "POST", signal: controller.signal, body: JSON.stringify({ projectId: "project", revision: 0, action: "analyze", locationId: "yard" }) }));
  expect(response.status).toBe(499);
  expect(mock.row.revision).toBe(0);
});

it("keeps every location when analyses finish side by side, in any order", async () => {
  const state = structuredClone(EMPTY_BLOCKING_STATE);
  const production = productionFrom(state);
  const ids = ["yard", "hall", "road", "gate"];
  production.locations = ids.map((id) => ({ id, name: id, description: "", references: [{ path: `${id}.jpg`, direction: "Front" }], versions: [] }));
  for (const id of ids) mock.files.set(`${id}.jpg`, new Uint8Array([255, 216]));
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...state, production } };
  const space = { setting: "exterior", bounds: [12, 5, 12], architectureReview: [], designGroups: [],
    parts: [{ id: "ground", kind: "ground", name: "Ground", shape: "box", position: [0, 0, 0], yawDeg: 0, dimensions: [12, 0.1, 12] }] };
  const finish: (() => void)[] = [];
  mock.job.mockImplementation(() => new Promise((resolve) => { finish.push(() => resolve(structuredClone(space))); }));
  const analyze = (locationId: string) => POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "analyze", locationId }) }));
  const saved = () => (mock.row as unknown as BlockingProject).state.production!.locations;

  const running = ids.map(analyze);
  await vi.waitFor(() => expect(finish).toHaveLength(4));
  finish[3]();
  expect((await running[3]).status).toBe(200);
  finish.slice(0, 3).forEach((done) => done());
  expect((await Promise.all(running)).map((response) => response.status)).toEqual([200, 200, 200, 200]);
  expect(mock.row.revision).toBe(4);
  expect(saved().map((item) => item.versions.length)).toEqual([1, 1, 1, 1]);

  const late = analyze("yard");
  await vi.waitFor(() => expect(finish).toHaveLength(5));
  saved()[0].references = [{ path: "new.jpg", direction: "Front" }];
  finish[4]();
  expect((await late).status).toBe(400);
  expect(saved()[0].versions).toHaveLength(1);
  mock.job.mockReset();
});

it("asks for a repair without saving, and saves one only after approval", async () => {
  const production = structuredClone(CASES.find((item) => item.name === "standing on a platform full of sacks")!.production);
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 3, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const post = async (action: string, details: Record<string, unknown> = {}, revision = mock.row.revision) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision, action, sceneId: "s", ...details }) }));
    return { status: response.status, payload: await response.json() };
  };
  const before = structuredClone(mock.row), calls = mock.job.mock.calls.length;
  expect((await post("repair", { prompt: "Write a poem." })).payload.error).toBe("Invalid repair request.");
  expect((await post("repair", { prompt: `${RULES}\nData: {}` }, 2)).status).toBe(409);
  expect(mock.job.mock.calls.length).toBe(calls);
  mock.job.mockResolvedValueOnce({ outcome: "cannot_repair", reason: "No.", changes: [] });
  expect((await post("repair", { prompt: `${RULES}\nData: {}` })).payload.patch.outcome).toBe("cannot_repair");
  expect(mock.job.mock.calls.at(-1)?.[1]).toBe("repair");
  const changes = [{ target: "actor", id: "p", field: "placement", value: "in-front" }];
  expect((await post("apply-repair", { changes })).payload.error).toContain("approve");
  expect((await post("apply-repair", { changes, approved: true }, 2)).status).toBe(409);
  expect(mock.row).toEqual(before);
  expect((await post("apply-repair", { changes, approved: true })).status).toBe(200);
  expect(mock.row.revision).toBe(4);
  const actor = () => productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].actors[0];
  expect(actor()).toMatchObject({ placement: "in-front", partId: production.scenes[0].actors[0].partId });
  expect(actor().edited).toBeUndefined();
});

it("marks staging a person chose, so a repair leaves it alone", async () => {
  const production = structuredClone(CASES.find((item) => item.name === "standing on a platform full of sacks")!.production);
  production.scenes[0].shots[0].view = "left";
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const run = async (action: string, details: Record<string, unknown>) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, sceneId: "s", ...details }) }));
    expect(response.status).toBe(200);
    return productionFrom((mock.row as unknown as BlockingProject).state).scenes[0];
  };
  expect((await run("edit-actor", { characterId: "p", placement: "on" })).actors[0].edited).toBeUndefined();
  await run("edit-actor", { characterId: "p", placement: "left" });
  expect((await run("edit-actor", { characterId: "p", pose: "kneel" })).actors[0].edited).toEqual(["placement", "pose"]);
  expect((await run("edit-shot", { shotId: "1", type: "wide" })).shots[0].view).toBe("left");
  expect((await run("edit-shot", { shotId: "1", yaw: 0 })).shots[0].view).toBeUndefined();
});

it("keeps the camera of saved shots until a person resets one without a final image", async () => {
  const { production } = CASES[0], scene = structuredClone(production.scenes[0]), [first] = scene.shots;
  const image = { path: "owner/project/final.jpg", direction: "" };
  scene.shots = [{ ...first, id: "open" }, { ...first, id: "rendered", result: image }];
  mock.row = { id: "project", name: "Cameras", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: { ...production, scenes: [scene] } } };
  const edit = async (shotId: string, details: object) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action: "edit-shot", sceneId: scene.id, shotId, ...details }) }));
    expect(response.status).toBe(200);
    return productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].shots.map((shot) => shot.cameraRules);
  };
  const reset = { yaw: 0, height: 0, distance: 1, fov: 0 };
  expect(await edit("open", { yaw: 20 })).toEqual([undefined, undefined]);
  expect(await edit("open", { type: "wide" })).toEqual([undefined, undefined]);
  expect(await edit("rendered", reset)).toEqual([undefined, undefined]);
  expect(await edit("open", reset)).toEqual([3, undefined]);
  const planned = mergeScenes({ scenes: [{ ...scene, lighting: "", shots: [{ type: "wide", action: "Waits.", focusId: "", shoulderId: "", unshown: [] }] }] }, production);
  expect(planned[0].shots[0].cameraRules).toBe(3);
});

it("keeps the director's camera wishes through manual changes, except the framing when the shot type changes", async () => {
  const { production } = CASES[0], scene = structuredClone(production.scenes[0]), camera = { side: "behind", framing: "face" };
  scene.shots = [{ ...scene.shots[0], id: "wish", type: "medium", camera }];
  mock.row = { id: "project", name: "Wishes", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production: { ...production, scenes: [scene] } } };
  const edit = async (details: object) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action: "edit-shot", sceneId: scene.id, shotId: "wish", ...details }) }));
    expect(response.status).toBe(200);
    return productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].shots[0].camera;
  };
  expect(await edit({ yaw: 20, type: "medium" })).toEqual(camera);
  expect(await edit({ yaw: 0, height: 0, distance: 1, fov: 0 })).toEqual(camera);
  expect(await edit({ type: "wide" })).toEqual({ side: "behind" });
});

it("saves a repair for the approved shots, and edits or removes a shot's own position", async () => {
  const production = structuredClone(CASES.find((item) => item.name === "standing on a platform full of sacks")!.production);
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const run = async (action: string, details: Record<string, unknown>) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, sceneId: "s", ...details }) }));
    expect(response.status).toBe(200);
    return productionFrom((mock.row as unknown as BlockingProject).state).scenes[0];
  };
  const own = (placement: string) => ({ p: { partId: "loading-platform", placement, pose: "stand" } });
  const approve = () => run("apply-repair", { changes: [{ target: "actor", id: "p", field: "placement", value: "in-front" }], approved: true, shotIds: ["1"] });
  let scene = await approve();
  expect(scene.actors).toEqual(production.scenes[0].actors);
  expect(scene.shots.map((shot) => shot.staging)).toEqual([own("in-front"), undefined]);
  scene = await run("edit-actor", { shotId: "1", characterId: "p", placement: "left" });
  expect(scene.actors).toEqual(production.scenes[0].actors);
  expect(scene.shots[0].staging).toEqual(own("left"));
  scene = await run("edit-actor", { characterId: "p", placement: "right" });
  expect(scene.actors[0].placement).toBe("right");
  expect(scene.shots[0].staging).toEqual(own("left"));
  expect((await run("use-scene-staging", { shotId: "1" })).shots[0].staging).toBeUndefined();
});

it("drops positions of single shots when a scene moves to another location version", async () => {
  const production = structuredClone(CASES.find((item) => item.name === "standing on a platform full of sacks")!.production);
  production.scenes[0].shots[0].staging = { p: { partId: "loading-platform", placement: "left", pose: "stand" } };
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "restage", sceneId: "s" }) }));
  expect(response.status).toBe(200);
  expect(productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].shots[0].staging).toBeUndefined();
});

it("saves an acceptance of a shot and takes it back", async () => {
  const production = structuredClone(CASES.find((item) => item.name === "standing on a platform full of sacks")!.production);
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const issue = "Porter: planned at loading-platform, but the 3D blocking frame places them away from it. Choose another anchor or placement.";
  const post = (action: string, details = {}, revision = mock.row.revision) => POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision, action, sceneId: "s", shotId: "1", ...details }) }));
  const shots = () => productionFrom((mock.row as unknown as BlockingProject).state).scenes[0].shots;
  expect((await post("accept-shot", { issues: [] })).status).toBe(400);
  expect((await post("accept-shot", { issues: [issue] }, 7)).status).toBe(409);
  expect((await post("accept-shot", { issues: [issue] })).status).toBe(200);
  expect(shots().map((shot) => shot.accepted?.issues)).toEqual([[issue], undefined]);
  expect((await post("undo-accept-shot")).status).toBe(200);
  expect(shots()).toEqual(production.scenes[0].shots);
});

it("keeps an edited situation of a place when assets are extracted again", async () => {
  const production = { ...productionFrom(structuredClone(EMPTY_BLOCKING_STATE)), script: "A yard.", locations: [{ id: "yard", name: "Yard", description: "Old", references: [], versions: [] }] };
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const post = (action: string, details = {}) => POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, locationId: "yard", ...details }) }));
  const place = () => productionFrom((mock.row as unknown as BlockingProject).state).locations[0];
  expect((await post("edit-situation", { situation: "တောနက်" })).status).toBe(400);
  expect((await post("edit-situation", { situation: " Long abandoned. " })).status).toBe(200);
  mock.job.mockResolvedValueOnce({ period: "other", characters: [{ existingId: "", knownIdentity: "", name: "Traveler", age: "40", facialFeatures: "Oval face", bodyProportions: "Average", hairstyle: "Black hair", skinTone: "Brown", clothing: "Cotton robe" }], locations: [{ existingId: "yard", name: "Yard", description: "New", situation: "Busy." }], props: [] });
  expect((await post("assets")).status).toBe(200);
  expect(place()).toMatchObject({ description: "New", situation: "Long abandoned." });
  expect((await post("edit-situation", { situation: " " })).status).toBe(200);
  expect(place()).not.toHaveProperty("situation");
});

it("ends a reported plan conflict when a person decides it", async () => {
  const space = compileSpace({ setting: "exterior", bounds: [20, 5, 20], parts: [{ id: "ground", kind: "ground", name: "Ground", position: [0, -0.05, 0], yawDeg: 0, dimensions: [20, 0.1, 20] }] }, "yard", "Yard");
  const planned = { partId: "gate", placement: "left" };
  const production = { ...productionFrom(structuredClone(EMPTY_BLOCKING_STATE)), characters: [{ id: "a", name: "Courier" }], locations: [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", references: [], space }] }],
    scenes: [{ id: "s", locationId: "yard", versionId: "v1", action: "", dialogue: "", lighting: "Day", planned: { lighting: "Night" }, actors: [{ characterId: "a", partId: "ground", placement: "on", pose: "stand", facingId: "", mark: [1, 1], planned }], shots: [] }] };
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: { ...structuredClone(EMPTY_BLOCKING_STATE), production } };
  const run = async (action: string, details: Record<string, unknown>) => {
    const response = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: mock.row.revision, action, sceneId: "s", ...details }) }));
    const payload = await response.json();
    expect(response.status, JSON.stringify(payload)).toBe(200);
    return productionFrom(payload.project.state).scenes[0];
  };
  expect((await run("edit-actor", { characterId: "a", pose: "kneel" })).actors[0].planned).toEqual(planned);
  expect((await run("edit-actor", { characterId: "a", placement: "on" })).actors[0]).not.toHaveProperty("planned");
  expect((await run("edit-lighting", { lighting: "Dusk" })).planned).toEqual({});
  expect((await run("edit-life", { life: " Dogs sleep by the wall. " })).life).toBe("Dogs sleep by the wall.");
  expect(await run("edit-life", { life: " " })).not.toHaveProperty("life");
});
