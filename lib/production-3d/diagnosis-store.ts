import { contentHash } from "./content-hash.ts";
import type { Diagnosis } from "./diagnose.ts";
import type { Production, Scene } from "./model.ts";
import type { Result } from "./repair.ts";

export type SavedDiagnosis = { diagnoses: Diagnosis[]; repair: Result | null };
type Stored = Record<string, SavedDiagnosis & { basis: string }>;
type Place = { projectId: string; production: Production; sceneId: string };

const keyFor = (projectId: string) => `visual-continuity:diagnosis:${projectId}`;

/**
 * Changes when an edit could change the result of this scene: the scene, its place, the people and props, and the
 * scenes it shares positions with. Final images and other scenes are left out, so their edits keep the result.
 */
function basisOf(production: Production, sceneId: string) {
  const index = production.scenes.findIndex((item) => item.id === sceneId), scene = production.scenes[index];
  const location = production.locations.find((item) => item.id === scene.locationId);
  const together = (other?: Scene) => other?.locationId === scene.locationId && other.versionId === scene.versionId;
  const earlier = production.scenes.slice(0, index);
  const lastSeen = scene.actors.map(({ characterId }) => earlier.findLast((item) => together(item) && item.actors.some((actor) => actor.characterId === characterId))?.actors);
  const text = JSON.stringify([
    { ...scene, shots: scene.shots.map((shot) => ({ ...shot, result: undefined, master: undefined, accepted: undefined })) },
    location?.versions.map((version) => version.id), location?.versions.find((version) => version.id === scene.versionId)?.space,
    production.characters.map(({ id, name }) => [id, name]), production.props.map(({ id, name, handheld }) => [id, name, handheld]),
    lastSeen, [production.scenes[index - 1], production.scenes[index + 1]].map((item) => together(item) ? item.actors : null),
    earlier.map((item) => item.actors.flatMap(({ characterId, facingId, held }) => held ? [[characterId, facingId, held]] : [])).filter((held) => held.length),
    production.scenes.some((item) => item.shots.some((shot) => shot.unshown)),
  ]);
  return contentHash(text);
}

const read = (projectId: string) => JSON.parse(window.localStorage.getItem(keyFor(projectId)) ?? "{}") as Stored;

/** The last result for this scene in this browser, unless an edit since then could have changed it. */
export function savedDiagnosis({ projectId, production, sceneId }: Place): SavedDiagnosis | null {
  try {
    const saved = read(projectId)[sceneId];
    return Array.isArray(saved?.diagnoses) && saved.basis === basisOf(production, sceneId) ? { diagnoses: saved.diagnoses, repair: saved.repair } : null;
  } catch { return null; }
}

export function saveDiagnosis({ projectId, production, sceneId }: Place, result: SavedDiagnosis) {
  try {
    const present = Object.entries(read(projectId)).filter(([id]) => production.scenes.some((scene) => scene.id === id));
    window.localStorage.setItem(keyFor(projectId), JSON.stringify({ ...Object.fromEntries(present), [sceneId]: { ...result, basis: basisOf(production, sceneId) } }));
  } catch {}
}
