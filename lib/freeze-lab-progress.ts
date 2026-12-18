import { movieRecapAssetPrefix, getObjectText, putObject, deleteObject } from "./r2";
import type { FreezeLabProgress } from "./freeze-frame-lab";

export function freezeLabProgressKey(projectId: string, jobId: unknown) {
  if (typeof jobId !== "string" || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(jobId)) return null;
  return `${movieRecapAssetPrefix(projectId, "analysis")}freeze-lab-progress/${jobId}.json`;
}

export async function writeFreezeLabProgress(key: string, progress: FreezeLabProgress) {
  await putObject(key, Buffer.from(JSON.stringify(progress)), "application/json").catch(() => undefined);
}

export async function readFreezeLabProgress(key: string): Promise<FreezeLabProgress | null> {
  const raw = await getObjectText(key);
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

export async function clearFreezeLabProgress(key: string) {
  await deleteObject(key).catch(() => undefined);
}
