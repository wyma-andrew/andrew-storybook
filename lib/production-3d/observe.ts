import { handConflicts, planWarnings } from "./continuity.js";
import type { Production } from "./model.ts";
import { missingCharacters, reviewReasons } from "./prompts.js";
import { renderShot } from "./render.js";
import { sceneOf, spaceOf, type Observe } from "./repair.ts";
import { checks, mustFix } from "./review-issues.ts";
import { lightingForScene, resolveShot } from "./shot.js";

const WIDTH = 320;

/** Draws one shot off screen, the same way as the preview. */
export function drawShot(production: Production, sceneId: string, shotId: string, width = WIDTH) {
  const scene = sceneOf(production, sceneId), shot = scene.shots.find((item) => item.id === shotId)!, space = spaceOf(production, scene)!;
  const { actors, camera, warnings } = resolveShot(space, scene, shot, production.characters, production.props);
  const { png, observation } = renderShot(document.createElement("div"), space, actors, camera, lightingForScene(space, scene), width);
  return { png, observation, warnings };
}

/** Checks drawn frames in the browser. Lets the page respond between frames, and stops when aborted. */
export const observeInBrowser = (signal: AbortSignal): Observe => async (production, sceneId, shotIds) => {
  const frames = [];
  for (const shotId of shotIds) {
    await new Promise((resolve) => setTimeout(resolve));
    signal.throwIfAborted();
    try {
      const { observation, warnings } = drawShot(production, sceneId, shotId);
      const missing = missingCharacters(observation), reasons = reviewReasons(observation);
      const scene = sceneOf(production, sceneId), shot = scene.shots.find((item) => item.id === shotId)!;
      const outside = observation.actors.filter((actor: { inFrame: boolean; missing?: boolean }) => !actor.inFrame && !actor.missing).map((actor: { name: string }) => `${actor.name} is outside the frame.`);
      const notes = checks([...planWarnings(production, scene, shot), ...warnings, ...outside], mustFix({ failed: false, missing, reasons: [...reasons, ...handConflicts(production, scene, shot)] })).map((issue) => `${issue.title}: ${issue.actual}`);
      frames.push({ shotId, failed: false, missing, reasons, notes });
    } catch {
      frames.push({ shotId, failed: true, missing: [], reasons: [], notes: [] });
    }
  }
  return frames;
};
