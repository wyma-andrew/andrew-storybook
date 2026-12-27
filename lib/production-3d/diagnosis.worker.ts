import { diagnoseScene } from "./diagnose.ts";
import type { Answer, Task } from "./diagnosis-client.ts";
import { observeFrames } from "./observe.ts";
import { repairScene } from "./repair.ts";

let answer: (patch: unknown) => void;

/** The page sends the request, because it holds the session and shows the progress. */
const ask = (prompt: string) => new Promise<unknown>((resolve) => {
  answer = resolve;
  self.postMessage({ ask: prompt });
});

async function run(task: Task) {
  // Without it every frame would count as one that cannot be drawn, which reads like a problem in the scene.
  if (typeof OffscreenCanvas === "undefined") throw Error("This browser cannot check 3D frames in the background. Update it and try again.");
  return task.job === "diagnose" ? diagnoseScene({ production: task.production, sceneId: task.sceneId, observe: observeFrames })
    : repairScene({ project: task.project, sceneId: task.sceneId, scope: task.scope, observe: observeFrames, ask });
}

self.onmessage = ({ data }: MessageEvent<Task | Answer>) => {
  if ("patch" in data) return answer(data.patch);
  run(data).then((result) => self.postMessage({ result }), (reason) => self.postMessage({ error: reason instanceof Error ? reason.message : String(reason) }));
};
