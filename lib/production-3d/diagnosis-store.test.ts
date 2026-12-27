import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CASES } from "./diagnose.cases";
import { saveDiagnosis, savedDiagnosis, type SavedDiagnosis } from "./diagnosis-store";

const production = CASES[0].production, place = { projectId: "a", production, sceneId: "s" };
const result = { diagnoses: [], repair: null } as SavedDiagnosis;
let items: Map<string, string>;
beforeEach(() => {
  items = new Map();
  vi.stubGlobal("window", { localStorage: { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => { items.set(key, value); } } });
});
afterEach(() => { vi.unstubAllGlobals(); });

it("returns the result of each scene, also after moving to another tab", () => {
  const production = story(), found = { ...result, repair: { sceneId: "s2" } } as SavedDiagnosis;
  saveDiagnosis({ ...place, production }, result);
  saveDiagnosis({ ...place, production, sceneId: "s2" }, found);
  const moved = { ...production, workspace: { step: "Script" as const } };
  expect(savedDiagnosis({ ...place, production: moved })).toEqual(result);
  expect(savedDiagnosis({ ...place, production, sceneId: "s2" })).toEqual(found);
  expect(savedDiagnosis({ ...place, projectId: "b" })).toBeNull();
});

/** Five scenes: s, s2 and s5 in one place, s3 and s4 in another. Everyone is in every scene. */
function story() {
  const copy = structuredClone(production), [first] = copy.scenes;
  copy.locations.push({ ...structuredClone(copy.locations[0]), id: "elsewhere" });
  copy.scenes = ["s", "s2", "s3", "s4", "s5"].map((id) => ({ ...structuredClone(first), id, locationId: ["s3", "s4"].includes(id) ? "elsewhere" : first.locationId }));
  return copy;
}
type Story = ReturnType<typeof story>;
/** The scenes whose results are still there after an edit. */
function left(edit: (item: Story) => void) {
  const before = story(), after = story(), ids = before.scenes.map((scene) => scene.id);
  for (const sceneId of ids) saveDiagnosis({ projectId: "a", production: before, sceneId }, result);
  edit(after);
  return ids.filter((sceneId) => savedDiagnosis({ projectId: "a", production: after, sceneId }));
}

it("forgets an edited scene and those that continue from it or lead to it", () => {
  expect(left(() => {})).toEqual(["s", "s2", "s3", "s4", "s5"]);
  expect(left((item) => { item.scenes[0].actors[0].placement = "behind"; })).toEqual(["s3", "s4", "s5"]);
  expect(left((item) => { item.scenes[1].actors[0].placement = "behind"; })).toEqual(["s3", "s4"]);
  expect(left((item) => { item.scenes[3].actors[0].placement = "behind"; })).toEqual(["s", "s2", "s5"]);
  expect(left((item) => { item.scenes[0].shots[0].yaw = 20; })).toEqual(["s2", "s3", "s4", "s5"]);
  expect(left((item) => { item.scenes[0].actors[0].held = { propId: "basket", hold: "carry" }; })).toEqual([]);
});

it("keeps results when an edit cannot change them", () => {
  const all = ["s", "s2", "s3", "s4", "s5"];
  expect(left((item) => { item.scenes[0].shots[0].result = { path: "final.jpg", direction: "" }; })).toEqual(all);
  expect(left((item) => { item.scenes[0].shots[0].master = true; })).toEqual(all);
  expect(left((item) => { item.script = "Another text."; })).toEqual(all);
  expect(left((item) => { item.locations[1].versions[0].space.parts[0].name = "Renamed"; })).toEqual(["s", "s2", "s5"]);
  expect(left((item) => { item.characters[0].name = "Renamed"; })).toEqual([]);
});

it("keeps the other scenes' results when one is saved after an edit", () => {
  const edited = story();
  left(() => {});
  edited.scenes[0].shots[0].yaw = 20;
  saveDiagnosis({ projectId: "a", production: edited, sceneId: "s" }, result);
  for (const { id } of edited.scenes) expect(savedDiagnosis({ projectId: "a", production: edited, sceneId: id })).toEqual(result);
});

it("works without usable storage", () => {
  items.set("visual-continuity:diagnosis:a", "{broken");
  expect(savedDiagnosis(place)).toBeNull();
  vi.stubGlobal("window", undefined);
  expect(savedDiagnosis(place)).toBeNull();
  expect(() => saveDiagnosis(place, result)).not.toThrow();
});
