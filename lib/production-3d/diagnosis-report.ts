import type { Diagnosis } from "./diagnose.ts";
import type { Production } from "./model.ts";
import { sceneOf, spaceOf } from "./repair.ts";

const REPLAN = ["unknown-character", "required-absent", "focus-absent", "shoulder-absent"];

/** What a cause means for the person looking at the scene, and what they can do about it. */
export function explainCause({ cause, certainty, route, code }: Diagnosis): { title: string; next: string } {
  if (cause === "planning") return { title: "Planning error", next: route === "ai-repair" ? "AI can propose a change. Nothing is saved until you approve it." : REPLAN.includes(code ?? "") ? "AI does not change this. Generate the scenes again, or accept the shot as it is." : code === "prop-omitted" ? "AI does not change this. Add the prop's handheld settings in Assets, or change the holding under Staging." : "AI does not change this. Decide it under Staging." };
  if (cause === "code") return certainty === "confirmed"
    ? { title: "Code defect", next: "The plan is valid, so it is not changed. Give the report to a developer." }
    : { title: "Possible code defect", next: "Not proven. Give the report to a developer, or set the camera yourself under Camera." };
  if (cause === "legacy") return { title: "Older project data", next: code === "missing-part" ? "Choose a part of this location under Staging." : "Plans made now include this data. Generating the scenes again adds it, but replaces the whole storyboard." };
  if (code === "camera-wish") return { title: "Camera wish not met", next: "The plan is kept. Change the camera or the staging, or accept the shot as it is." };
  if (code === "shot-type-unknown") return { title: "Not supported yet", next: "The camera has no such shot type. Choose one under Camera." };
  if (cause === "unsupported") return { title: "Not supported yet", next: "The 3D staging cannot do this. Choose another placement or pose under Staging." };
  return { title: "Cause unknown", next: "The checks could not prove a cause, so nothing is changed. Compare the frame with the story and decide yourself." };
}

/** A bug report a developer can act on without the project: facts, expected and actual result, and data to reproduce it. */
export function bugReport(production: Production, sceneId: string, diagnosis: Diagnosis): string {
  const scene = sceneOf(production, sceneId), space = spaceOf(production, scene);
  const { evidence, reproduction, certainty, code, shotIds } = diagnosis;
  const shots = scene.shots.filter((shot) => shotIds.includes(shot.id));
  const data = reproduction
    ? { actor: reproduction.actor, parts: reproduction.parts, drawn: reproduction.drawn }
    : { bounds: space?.bounds, parts: space?.parts, actors: scene.actors, shots: shots.map(({ id, type, focusId, shoulderId, requiredIds, camera, yaw, height, distance, fov, view, cameraRules, staging }) => ({ id, type, focusId, shoulderId, ...(requiredIds ? { requiredIds } : {}), ...(camera ? { camera } : {}), yaw, height, distance, fov, ...(view ? { view } : {}), ...(cameraRules ? { cameraRules } : {}), ...(staging ? { staging } : {}) })) };
  return [
    `# 3D pipeline: ${reproduction ? `broken rule "${reproduction.rule}"` : "the automatic camera missed a working view"}`, "",
    `- Certainty: ${certainty}`,
    `- Reported as: ${code ?? "nothing, the result was wrong without a message"}`,
    `- Where: scene ${production.scenes.indexOf(scene) + 1}, ${shots.length === 1 ? "shot" : "shots"} ${shots.map((shot) => scene.shots.indexOf(shot) + 1).join(", ")}, location version ${scene.versionId}`, "",
    "## Evidence", ...evidence.map((item) => `- ${item}`), "",
    ...(reproduction ? ["## Expected", reproduction.expected, "", "## Actual", reproduction.actual, ""] : []),
    `## Data to reproduce${reproduction ? " (fewest parts that still show it)" : ""}`, "```json", JSON.stringify(data, null, 2), "```", "",
    "The plan was not changed to hide this. Turn the data into a failing test before fixing it.",
  ].join("\n");
}
