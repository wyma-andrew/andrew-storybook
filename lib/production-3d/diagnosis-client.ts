import type { Diagnosis, diagnoseScene, repairScope } from "./diagnose.ts";
import type { repairScene, Result } from "./repair.ts";

type RepairInput = Parameters<typeof repairScene>[0];
export type Task = { job: "diagnose" } & Pick<Parameters<typeof diagnoseScene>[0], "production" | "sceneId">
  | { job: "repair"; scope: NonNullable<ReturnType<typeof repairScope>> } & Pick<RepairInput, "project" | "sceneId">;
export type Answer = { patch: unknown };
type Message = { ask: string } | { result: unknown } | { error: string };

/** Runs one job in its own worker, so the page keeps responding. Aborting ends the worker at once. */
function run<T>(task: Task, signal: AbortSignal, ask?: RepairInput["ask"]): Promise<T> {
  signal.throwIfAborted();
  const worker = new Worker(new URL("./diagnosis.worker.ts", import.meta.url), { type: "module" });
  return new Promise<T>((resolve, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    worker.onerror = (event) => reject(Error(event.message || "The 3D checks could not start."));
    worker.onmessage = ({ data }: MessageEvent<Message>) => {
      if ("ask" in data) ask!(data.ask).then((patch) => worker.postMessage({ patch } satisfies Answer), reject);
      else if ("error" in data) reject(Error(data.error));
      else resolve(data.result as T);
    };
    worker.postMessage(task);
  }).finally(() => worker.terminate());
}

export const diagnoseInWorker = (input: Omit<Extract<Task, { job: "diagnose" }>, "job">, signal: AbortSignal) =>
  run<Diagnosis[]>({ job: "diagnose", ...input }, signal);

export const repairInWorker = (input: Omit<Extract<Task, { job: "repair" }>, "job">, ask: RepairInput["ask"], signal: AbortSignal) =>
  run<Result>({ job: "repair", ...input }, signal, ask);
