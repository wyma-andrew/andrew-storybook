import { createHash } from "node:crypto";
import { MOVIE_RECAP_TARGET_FPS as fps } from "./constants/movie-recap";
import type { FreezeChoice } from "./movie-recap-freeze";
import { getObjectText, movieRecapAssetPrefix, putObject } from "./r2";

export type AdvanceFreezeReport = {
  version: 1;
  source?: "reconstructed";
  freezes: { shot: number; startS: number; endS: number; beats: { number: number; text: string }[] }[];
};

export function buildAdvanceFreezeReport(choices: FreezeChoice[], narration: { text: string; startS: number; endS: number }[], firstBeat = 1): AdvanceFreezeReport {
  return { version: 1, freezes: choices.map(choice => {
    const startS = choice.start / fps;
    const endS = choice.end / fps;
    const beats = narration.flatMap((beat, index) => beat.endS > startS && beat.startS < endS ? [{ number: firstBeat + index, text: beat.text }] : []);
    return { shot: choice.shot, startS, endS, beats };
  }) };
}

function reportKey(projectId: string, outputKey: string) {
  const hash = createHash("sha256").update(outputKey).digest("hex");
  return `${movieRecapAssetPrefix(projectId, "analysis")}advance-freezes-${hash}.json`;
}

export async function saveAdvanceFreezeReport(projectId: string, outputKey: string, report: AdvanceFreezeReport) {
  await putObject(reportKey(projectId, outputKey), Buffer.from(JSON.stringify(report)), "application/json");
}

export async function readAdvanceFreezeReport(projectId: string, outputKey: string): Promise<AdvanceFreezeReport | null> {
  const raw = await getObjectText(reportKey(projectId, outputKey));
  if (!raw) return null;
  try {
    const report = JSON.parse(raw) as AdvanceFreezeReport;
    return report.version === 1 && Array.isArray(report.freezes) ? report : null;
  } catch { return null; }
}
