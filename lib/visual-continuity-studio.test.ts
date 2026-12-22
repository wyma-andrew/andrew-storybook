import { beforeEach, expect, it, vi } from "vitest";
import analysis from "./fixtures/audience-chamber-analysis.json";
import director from "./fixtures/audience-chamber-director.json";

const mocks = vi.hoisted(() => ({ extract: vi.fn(), plan: vi.fn(), analyze: vi.fn(), rows: new Map<string, Record<string, unknown>>() }));

vi.mock("@/lib/api/auth-guard", () => ({ requireFeature: async () => ({ user: { id: "user" } }) }));
vi.mock("@/lib/dhamma-codex", () => ({
  dhammaCodexConfig: async () => ({}), extractScriptAssetsWithCodex: mocks.extract, planPalaceWithCodex: mocks.plan,
  analyzeLocationWithCodex: mocks.analyze, planBlockingWithCodex: vi.fn(),
}));
vi.mock("@/lib/supabase/route", () => ({ supabaseRoute: async () => ({ from: () => {
  const filters: [string, unknown][] = [];
  let patch: Record<string, unknown> | null = null;
  const query = {
    select: () => query,
    eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
    update: (value: Record<string, unknown>) => { patch = value; return query; },
    maybeSingle: async () => {
      const row = [...mocks.rows.values()].find((item) => filters.every(([key, value]) => item[key] === value));
      if (row && patch) Object.assign(row, structuredClone(patch));
      return { data: row ? structuredClone(row) : null, error: null };
    },
  };
  return query;
} }) }));

import { POST as extractAssets } from "@/app/api/visual-continuity/assets/route";
import { POST as planShots } from "@/app/api/visual-continuity/plan/route";
import { POST as analyzeLocation } from "@/app/api/3d-blocking/location/route";
import { updateBlockingProject } from "@/lib/api/blocking-project-routes";
import { EMPTY_BLOCKING_STATE, PALACE_BLOCKING_STATE, validBlockingState, type BlockingProject, type LocationCandidate } from "@/lib/3d-blocking-project";
import { resolvePalaceDirectorShots } from "@/experiments/visual-continuity/palace-director";
import { palaceShotPrompt } from "@/experiments/visual-continuity/palace-references";

const id = "11111111-1111-4111-8111-111111111111";
const table = "visual_continuity_projects";
const post = (body: unknown) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const project = () => structuredClone(mocks.rows.get(id)) as unknown as BlockingProject;
const identity = (name: string) => ({ existingId: "", knownIdentity: "", name, age: "40 years", facialFeatures: "Oval face", bodyProportions: "Average build",
  hairstyle: "Black hair in a topknot", skinTone: "Warm brown skin", clothing: "Handwoven Buddha-era garments" });
const extraction = {
  characters: [identity("King Bimbisara"), identity("Royal Messenger")],
  locations: [
    { existingId: "", name: "Royal Audience Chamber", description: "Sandstone hall with a raised dais and throne.", scene: "King Bimbisara, seated on the throne, hears the Royal Messenger standing below.",
      support: "audience-chamber", supportReason: "One seated ruler and one standing visitor in conversation.", seatedCharacterName: "King Bimbisara", standingCharacterName: "Royal Messenger" },
    { existingId: "", name: "Bamboo Grove", description: "Outdoor grove of tall bamboo.", scene: "The Royal Messenger walks through the grove.",
      support: "unsupported", supportReason: "Outdoor forest locations have no supported geometry recipe.", seatedCharacterName: "", standingCharacterName: "" },
  ],
  keyObjects: [{ existingId: "", name: "Royal Seal", description: "Carved gold seal ring.", locationName: "Royal Audience Chamber" }],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.rows.clear();
  mocks.rows.set(id, { id, name: "Bimbisara Story", revision: 0, updated_at: "2026-12-22", state: structuredClone(EMPTY_BLOCKING_STATE) });
});

it("runs the script-driven workflow from narrative to Flow prompt with mocked AI", async () => {
  const script = "King Bimbisara receives a royal messenger in his audience chamber. Later the messenger walks through a bamboo grove.";
  let response: Response = await updateBlockingProject(post({ revision: 0, state: { ...EMPTY_BLOCKING_STATE, script, studio: { version: 1, locations: [], keyObjects: [] } } }), id, table);
  expect(response.status).toBe(200);

  mocks.extract.mockResolvedValueOnce(extraction);
  response = await extractAssets(post({ projectId: id, revision: 1 }));
  expect(response.status).toBe(200);
  let saved = project();
  const [chamber, grove] = saved.state.studio!.locations;
  const [king, messenger] = saved.state.characters;
  expect(chamber).toMatchObject({ support: "audience-chamber", seatedCharacterId: king.id, standingCharacterId: messenger.id });
  expect(grove).toMatchObject({ support: "unsupported", seatedCharacterId: "", standingCharacterId: "" });
  expect(saved.state.studio!.keyObjects[0].locationId).toBe(chamber.id);
  expect(saved.state.palace).toBeUndefined();
  expect(saved.state.locationSpec).toBeUndefined();

  mocks.analyze.mockResolvedValueOnce(analysis);
  response = await analyzeLocation(post({ imageBase64: Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64"), filename: "Royal-Audience-Chamber.jpg", name: chamber.name }));
  expect(response.status).toBe(200);
  const candidate = await response.json() as LocationCandidate;

  response = await updateBlockingProject(post({ revision: 2, approvedStudioLocation: { locationId: grove.id, locationSpec: candidate.locationSpec } }), id, table);
  expect(response.status).toBe(400);
  response = await updateBlockingProject(post({ revision: 2, approvedStudioLocation: { locationId: chamber.id, locationSpec: candidate.locationSpec } }), id, table);
  expect(response.status).toBe(200);
  saved = project();
  const approved = saved.state.studio!.locations[0].locationSpec!;
  expect(approved).toEqual(candidate.locationSpec);

  const tampered = structuredClone(saved.state);
  tampered.studio!.locations[0].locationSpec!.elements[0].position[0] += 0.5;
  expect((await updateBlockingProject(post({ revision: 3, state: tampered }), id, table)).status).toBe(400);
  const injected = structuredClone(saved.state);
  injected.studio!.locations[0].directorPlan = director.shots as never;
  expect((await updateBlockingProject(post({ revision: 3, state: injected }), id, table)).status).toBe(400);
  const approval = structuredClone(saved.state);
  approval.studio!.locations[0].locationSpec!.assets.materialReference.approved = true;
  approval.studio!.locations[0].locationSpec!.assets.keyObjects[0].approved = true;
  expect((await updateBlockingProject(post({ revision: 3, state: approval }), id, table)).status).toBe(200);

  mocks.plan.mockResolvedValue(structuredClone(director));
  response = await planShots(post({ studioProjectId: id, locationId: chamber.id, revision: 4 }));
  expect(response.status).toBe(200);
  const [, planScript, planCharacters, context] = mocks.plan.mock.calls[0];
  expect(planScript).toContain(chamber.scene);
  expect(planCharacters.map((item: { name: string }) => item.name)).toEqual(["King Bimbisara", "Royal Messenger"]);
  expect(context.roles.King).toContain("King Bimbisara");
  expect(context.id).toBe(approved.id);
  saved = project();
  const planned = saved.state.studio!.locations[0];
  const plannedSpec = structuredClone(planned.locationSpec!);
  expect(planned.directorPlan).toHaveLength(3);

  response = await planShots(post({ studioProjectId: id, locationId: chamber.id, revision: 5 }));
  expect(response.status).toBe(200);
  expect(project().state.studio!.locations[0].locationSpec).toEqual(plannedSpec);
  expect(mocks.plan.mock.calls[1][4]).toHaveLength(3);
  const roleChange = project().state;
  roleChange.studio!.locations[0].seatedCharacterId = messenger.id;
  roleChange.studio!.locations[0].standingCharacterId = king.id;
  expect((await updateBlockingProject(post({ revision: 6, state: roleChange }), id, table)).status).toBe(400);

  const shots = resolvePalaceDirectorShots(planned.directorPlan!, plannedSpec);
  const observation = { actors: [{ name: "King", pose: "seated", elevated: true, view: "facing right", screenPosition: "right third" }, { name: "Minister", pose: "standing", elevated: false, view: "facing left", screenPosition: "left third" }], objects: [{ id: "throne", screenPosition: "right" }] };
  const reference = palaceShotPrompt(0, [king, messenger], observation, shots[0].start.camera, {}, true, { throne: true }, true, plannedSpec, `${plannedSpec.id}-Director-Shot-01-start-Blocking.png`);
  expect(reference.attachments.map((item) => item.filename)).toEqual([`${plannedSpec.id}-Director-Shot-01-start-Blocking.png`, "Character-King-Bimbisara.png", "Character-Royal-Messenger.png", plannedSpec.assets.materialReference.filename, plannedSpec.assets.keyObjects[0].filename]);
  expect(reference.prompt).toContain("King Bimbisara: the red seated placeholder on the raised throne");
  expect(reference.prompt).toContain("Royal Messenger: the blue standing placeholder on the lower floor");

  const previous = project().state;
  mocks.extract.mockResolvedValueOnce({ ...extraction, characters: extraction.characters.map((item, index) => ({ ...item, existingId: previous.characters[index].id })),
    locations: extraction.locations.map((item, index) => ({ ...item, existingId: previous.studio!.locations[index].id, description: item.description + " Revised." })) });
  response = await extractAssets(post({ projectId: id, revision: 6 }));
  expect(response.status).toBe(200);
  const reextracted = project().state.studio!.locations[0];
  expect(reextracted.locationSpec).toEqual(previous.studio!.locations[0].locationSpec);
  expect(reextracted.directorPlan).toEqual(previous.studio!.locations[0].directorPlan);
});

it("keeps existing project shapes valid and keeps Forest/Palace out of script-driven projects", () => {
  expect(validBlockingState(EMPTY_BLOCKING_STATE)).toBe(true);
  expect(validBlockingState(PALACE_BLOCKING_STATE)).toBe(true);
  expect(validBlockingState({ ...PALACE_BLOCKING_STATE, studio: { version: 1, locations: [], keyObjects: [] } })).toBe(false);
});
