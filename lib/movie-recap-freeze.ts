import { createHash } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { MovieRecapProject, MovieRecapRenderStage } from "./api/types";
import { MOVIE_RECAP_ADVANCE_MAX_FREEZE_S, MOVIE_RECAP_TARGET_FPS as fps } from "./constants/movie-recap";
import { FFMPEG, run } from "./movie-recap-ffmpeg";
import { probeVideoFrameCount } from "./movie-recap-narration";
import { holdMotionFilter } from "./movie-recap-transform";
import { getObjectText, movieRecapAssetPrefix, putObject } from "./r2";

export type ContinuityView = { start_ms: number; end_ms: number; duration_ms: number };
export type FreezeSlot = { shot: number; start: number; end: number };
export type FreezeChoice = { shot: number; start: number; end: number };

export const FREEZE_VIDEO_ENCODING = ["-r", String(fps), "-fps_mode", "cfr", "-video_track_timescale", "90000", "-c:v", "libx264", "-pix_fmt", "yuv420p"];

export function freezeChoiceForView(view: { start: number; end: number }, slots: FreezeSlot[], maxHoldS: number) {
  const candidates = slots.flatMap(slot => {
    const hold = Math.min(Math.round(maxHoldS * fps), Math.max(0, slot.end - slot.start - Math.ceil(fps / 4)));
    const start = slot.end - hold;
    if (hold < fps || start < view.start || slot.end > view.end + 1) return [];
    return [{ shot: slot.shot, start, end: slot.end }];
  });
  return candidates.sort((a, b) => (b.end - b.start) - (a.end - a.start) || Math.abs(a.start - (view.start + view.end) / 2) - Math.abs(b.start - (view.start + view.end) / 2))[0];
}

export async function renderFreezeSegment({ input, output, frames, start, end, aspectRatio, signal }: {
  input: string; output: string; frames: number; start: number; end: number; aspectRatio: MovieRecapProject["aspectRatio"]; signal: AbortSignal;
}) {
  if (start < 0 || end > frames || end <= start) throw new Error("Invalid freeze slot.");
  const held = end - start;
  const hasPrefix = start > 0;
  const hasSuffix = end < frames;
  const streams = [hasPrefix ? "[moving]" : "", "[still]", hasSuffix ? "[tail]" : ""].join("");
  const filters = [`[0:v]split=${1 + Number(hasPrefix) + Number(hasSuffix)}${streams}`];
  const labels: string[] = [];
  if (hasPrefix) { filters.push(`[moving]trim=end_frame=${start},setpts=PTS-STARTPTS[a]`); labels.push("[a]"); }
  filters.push(`[still]trim=start_frame=${start}:end_frame=${start + 1},setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop=${held},${holdMotionFilter({ aspectRatio, slotS: held / fps, fps })},trim=end_frame=${held},setpts=PTS-STARTPTS[b]`);
  labels.push("[b]");
  if (hasSuffix) { filters.push(`[tail]trim=start_frame=${end},setpts=PTS-STARTPTS[c]`); labels.push("[c]"); }
  filters.push(`${labels.join("")}concat=n=${labels.length}:v=1:a=0,settb=1/${fps},setpts=N[v]`);
  await run(FFMPEG, ["-y", "-i", input, "-filter_complex", filters.join(";"), "-map", "[v]", "-an", "-frames:v", String(frames), ...FREEZE_VIDEO_ENCODING, output], signal);
  const actual = await probeVideoFrameCount(output, signal);
  if (actual !== frames) throw new Error(`Freeze segment has ${actual ?? "unknown"} frames; expected ${frames}.`);
}

type Report = { segments: ContinuityView[] };

function parseReport(text: string | null): Report | null {
  if (!text) return null;
  try {
    const report = JSON.parse(text) as Report;
    return Array.isArray(report.segments) && report.segments.every(view => Number.isFinite(view.start_ms) && Number.isFinite(view.end_ms) && view.end_ms > view.start_ms) ? report : null;
  } catch { return null; }
}

export function advanceContinuityCacheKey(project: Pick<MovieRecapProject, "id" | "sourceObjectKey">, filter: string, signatures: unknown[], slots: FreezeSlot[], expectedFrames: number) {
  const hash = createHash("sha256").update(JSON.stringify(["baseline-continuity-v1", project.sourceObjectKey, filter, fps, signatures, slots, expectedFrames])).digest("hex");
  return `${movieRecapAssetPrefix(project.id, "analysis")}advance-continuity-${hash}.json`;
}

export function chooseAdvanceFreezes(views: ContinuityView[], slots: FreezeSlot[], expectedFrames: number, threshold: number) {
  const cursor = slots.at(-1)?.end ?? 0;
  const choices: FreezeChoice[] = [];
  const used = new Set<number>();
  for (const view of views) {
    if (view.duration_ms < threshold * 1000) continue;
    const start = Math.max(0, Math.round(view.start_ms * fps / 1000));
    const end = Math.min(cursor, expectedFrames, Math.round(view.end_ms * fps / 1000));
    const choice = freezeChoiceForView({ start, end }, slots.filter(slot => !used.has(slot.shot)), MOVIE_RECAP_ADVANCE_MAX_FREEZE_S);
    if (!choice) continue;
    used.add(choice.shot);
    choices.push(choice);
  }
  return choices;
}

export async function applyAdvanceContinuity({ project, baseline, paths, signatures, filter, expectedFrames, workDir, threshold, signal, progress }: {
  project: MovieRecapProject;
  baseline: string;
  paths: string[];
  signatures: unknown[];
  filter: string;
  expectedFrames: number;
  workDir: string;
  threshold: number;
  signal: AbortSignal;
  progress: (stage: MovieRecapRenderStage, current?: number, total?: number) => PromiseLike<unknown>;
}) {
  const slots: FreezeSlot[] = [];
  let cursor = 0;
  for (const [i, file] of paths.entries()) {
    const frames = await probeVideoFrameCount(file, signal);
    if (frames === null) throw new Error(`Could not verify Advance segment ${i + 1}.`);
    slots.push({ shot: i + 1, start: cursor, end: cursor + frames });
    cursor += frames;
  }
  const key = advanceContinuityCacheKey(project, filter, signatures, slots, expectedFrames);
  let report = parseReport(await getObjectText(key));
  if (report) {
    await progress("reusing_continuity");
    console.log(`[MovieRecapRender] project=${project.id} Advance continuity cache hit.`);
  } else {
    await progress("analyzing_continuity");
    const { stdout } = await promisify(execFile)(process.env.CONTINUITY_PYTHON || (process.env.CI ? "python3" : ".venv-continuity/bin/python"), ["scripts/visual_continuity.py", baseline], { signal, maxBuffer: 64 * 1024 * 1024 });
    report = parseReport(stdout);
    if (!report) throw new Error("Advance visual continuity analysis returned an invalid report.");
    await putObject(key, Buffer.from(JSON.stringify(report)), "application/json");
  }
  const choices = chooseAdvanceFreezes(report.segments, slots, expectedFrames, threshold);
  await progress("applying_freeze", 0, choices.length);
  if (!choices.length) return { path: baseline, choices };
  const modified = paths.slice();
  for (const [index, choice] of choices.entries()) {
    const slot = slots[choice.shot - 1];
    const output = path.join(workDir, `advance-freeze-${choice.shot}.mp4`);
    await renderFreezeSegment({ input: paths[choice.shot - 1], output, frames: slot.end - slot.start, start: choice.start - slot.start, end: choice.end - slot.start, aspectRatio: project.aspectRatio, signal });
    modified[choice.shot - 1] = output;
    await progress("applying_freeze", index + 1, choices.length);
  }
  const list = path.join(workDir, "advance-concat.txt");
  const output = path.join(workDir, "advance-concat.mp4");
  await writeFile(list, modified.map(file => `file '${file}'`).join("\n"));
  await run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", list, "-c", "copy", output], signal);
  if (await probeVideoFrameCount(output, signal) !== cursor) throw new Error("Advance freeze changed the baseline frame count.");
  return { path: output, choices };
}
