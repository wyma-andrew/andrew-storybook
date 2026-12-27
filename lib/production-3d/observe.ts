import { handConflicts, planWarnings } from "./continuity.js";
import type { Production } from "./model.ts";
import { missingCharacters, reviewReasons } from "./prompts.js";
import { createShotChecker, renderShot } from "./render.js";
import { sceneOf, spaceOf, type Observe } from "./repair.ts";
import { checks, mustFix } from "./review-issues.ts";
import { lightingForScene, resolveShot } from "./shot.js";
import { stageScene } from "./staging.js";

/** Draws one shot off screen, the same way as the preview. */
export function drawShot(production: Production, sceneId: string, shotId: string, width: number) {
  const scene = sceneOf(production, sceneId), shot = scene.shots.find((item) => item.id === shotId)!, space = spaceOf(production, scene)!;
  const { actors, camera, warnings } = resolveShot(space, scene, shot, production.characters, production.props);
  const { png, observation } = renderShot(document.createElement("div"), space, actors, camera, lightingForScene(space, scene), width);
  return { png, observation, warnings };
}

/** Checks drawn frames. Runs in `diagnosis.worker.ts`, because many frames take seconds without a pause. */
export const observeFrames: Observe = async (production, sceneId, shotIds) => {
  const frames = [];
  const scene = sceneOf(production, sceneId), space = spaceOf(production, scene)!;
  let checker: ReturnType<typeof createShotChecker> | undefined, staging: ReturnType<typeof stageScene> | undefined;
  try { for (const shotId of shotIds) {
    try {
      const shot = scene.shots.find((item) => item.id === shotId)!;
      staging ??= stageScene(space, scene, production.characters, production.props);
      const { actors, camera, warnings } = resolveShot(space, scene, shot, production.characters, production.props, staging);
      checker ??= createShotChecker(space);
      const observation = checker.check(actors, camera);
      const missing = missingCharacters(observation), reasons = reviewReasons(observation);
      const outside = observation.actors.filter((actor: { inFrame: boolean; missing?: boolean }) => !actor.inFrame && !actor.missing).map((actor: { name: string }) => `${actor.name} is outside the frame.`);
      const notes = checks([...planWarnings(production, scene, shot), ...warnings, ...outside], mustFix({ failed: false, missing, reasons: [...reasons, ...handConflicts(production, scene, shot)] })).map((issue) => `${issue.title}: ${issue.actual}`);
      frames.push({ shotId, failed: false, missing, reasons, notes });
    } catch {
      frames.push({ shotId, failed: true, missing: [], reasons: [], notes: [] });
    }
  } } finally { checker?.dispose(); }
  return frames;
};
