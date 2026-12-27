import type { Production } from "./model.ts";
import { affectedShots, allowedFields, applyPatch, applyToShots, continuityProblems, findings, intentProblems, patchProblems, repairable, sceneOf, spaceOf } from "./repair.ts";
import type { Change } from "./repair-contract.ts";
import { resolveShot } from "./shot.js";

/** What the staging reports for a scene. The server cannot draw, so problems that need a frame are not included. */
function stagedFindings(production: Production, sceneId: string) {
  const scene = sceneOf(production, sceneId), space = spaceOf(production, scene);
  return findings(production, scene, scene.shots.map((shot) => {
    const { actors, camera } = resolveShot(space, scene, shot, production.characters, production.props);
    return { shotId: shot.id, failed: false, missing: [], notes: [], reasons: [...actors.flatMap((actor: { unplaced?: string }) => actor.unplaced ?? []), ...camera.review] };
  }));
}

/**
 * Applies the changes a person approved to the saved plan. The browser has already judged the drawn frames;
 * everything that can be checked without drawing is checked again here, because the request is not proof of it.
 * It is checked as a whole, then applied to the approved shots. The others keep the frame they have.
 */
export function applyApprovedRepair(production: Production, sceneId: string, changes: unknown, approved: boolean, shotIds?: unknown): Production {
  if (!approved) throw Error("A person must approve this repair first.");
  const scene = sceneOf(production, sceneId);
  if (!spaceOf(production, scene)) throw Error("The scene has no 3D location version.");
  const text = (item: Change) => [item?.target, item?.id, item?.field, item?.value].every((value) => typeof value === "string");
  if (!Array.isArray(changes) || !changes.every(text)) throw Error("Invalid repair.");
  const before = stagedFindings(production, sceneId), targets = before.filter(repairable);
  const { actors } = allowedFields(scene, targets, "scene");
  // A view may only follow a staging change, for a shot that the new staging made unclear.
  const views = allowedFields(scene, scene.shots.map((shot) => ({ key: "", code: "hidden-character", shotId: shot.id, characterIds: [], message: "" })), "shot").views;
  const refuse = (problems: { detail: string }[]) => { if (problems.length) throw Error(`This repair cannot be saved. ${problems[0].detail}`); };
  refuse(patchProblems(production, scene, { outcome: "patch", reason: "", changes }, { views, actors }));
  const after = applyPatch(production, sceneId, changes);
  refuse(intentProblems(production, after, sceneId));
  refuse(continuityProblems(production, after, sceneId));
  const known = new Set(before.map((item) => item.key)), remaining = stagedFindings(after, sceneId);
  refuse(remaining.filter((item) => !known.has(item.key)).map((item) => ({ detail: item.message })));
  const changed = new Set(changes.filter((item) => item.target === "actor").map((item) => item.id));
  const fixed = targets.some((item) => item.characterIds.some((id) => changed.has(id)) && !remaining.some((other) => other.key === item.key));
  if (!fixed) refuse([{ detail: "It does not resolve a problem of this scene." }]);
  if (shotIds === undefined) return after;
  const affected = affectedShots(scene, changes);
  if (!Array.isArray(shotIds) || !shotIds.length || !shotIds.every((id) => affected.includes(id))) throw Error("Choose at least one shot that this repair changes.");
  return applyToShots(production, sceneId, changes, shotIds);
}
