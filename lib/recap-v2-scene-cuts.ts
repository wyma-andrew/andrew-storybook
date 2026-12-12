import { getObjectText, putObject, recapV2SceneCutsKey } from "./r2";
import type { RecapV2Project } from "./api/types";

type StoredSceneCuts = {
  sourceObjectKey: string;
  sourceDurationS: number;
  cuts: number[];
};

type CutsSource = Pick<RecapV2Project, "id" | "sourceObjectKey" | "sourceDurationSeconds">;

/**
 * The film's own cuts, as PySceneDetect found them during the Transcript step's
 * Auto read, kept for the clip planner. Keyed to the source they were read off:
 * a replaced video must not be cut on the old one's edits.
 */
export async function saveRecapV2Cuts(project: CutsSource, cuts: number[]) {
  const body: StoredSceneCuts = {
    sourceObjectKey: project.sourceObjectKey,
    sourceDurationS: project.sourceDurationSeconds,
    cuts: [...cuts].sort((a, b) => a - b),
  };
  await putObject(recapV2SceneCutsKey(project.id), Buffer.from(JSON.stringify(body)), "application/json");
}

/** Null when there are none, they cannot be read, or they belong to another source. */
export async function loadRecapV2Cuts(project: CutsSource): Promise<number[] | null> {
  const text = await getObjectText(recapV2SceneCutsKey(project.id));
  if (!text) return null;
  try {
    const stored = JSON.parse(text) as Partial<StoredSceneCuts>;
    if (stored.sourceObjectKey !== project.sourceObjectKey) return null;
    if (Math.abs((stored.sourceDurationS ?? -1) - project.sourceDurationSeconds) > 0.5) return null;
    if (!Array.isArray(stored.cuts) || !stored.cuts.every((at) => typeof at === "number" && Number.isFinite(at))) return null;
    return stored.cuts;
  } catch {
    return null;
  }
}
