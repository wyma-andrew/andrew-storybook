import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { createHash } from "node:crypto";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { ContinuityReport } from "./visual-continuity-types";
import type { MovieRecapProject } from "./api/types";
import { MOVIE_RECAP_EDIT, MOVIE_RECAP_PLAYBACK_SPEED, MOVIE_RECAP_NARRATION_PLAYBACK_RATE, MOVIE_RECAP_TARGET_FPS as fps } from "./constants/movie-recap";
import { FFMPEG, run } from "./movie-recap-ffmpeg";
import { narrationMasterObjectKeys, probeVideoFrameCount, type MovieRecapNarrationBeatTiming } from "./movie-recap-narration";
import { buildMovieRecapSceneTimingPlan, type MovieRecapSceneTimingPlan } from "./movie-recap-scene-plan";
import { buildAss, buildOverlayFilter, crossfadeFromPreviousClip, loadRenderAnalysis, segmentFilters, splitIntoCaptionChunks } from "./movie-recap-render";
import { freezeChoiceForView, renderFreezeSegment, FREEZE_VIDEO_ENCODING } from "./movie-recap-freeze";
import { buildShotFilter, holdMotionFilter, shotFilterContext } from "./movie-recap-transform";
import { getObjectText, movieRecapObjectKey, publicUrlFor, putObject, deleteObject } from "./r2";
import { resolveMovieRecapVoice } from "./tts/voices";

export type FreezeLabScope = { startBeat: number; endBeat: number; duration: number; episodeId?: string };
export type FreezeLabRequest = FreezeLabScope & { analysisId: string; shot: number; reason: string; jobId: string };
export type FreezeLabProgress = { stage: string; completed: number; total: number; segment?: { current: number; total: number } };
export type FreezeLabRecommendation = { shot: number; beat: number; at: number; holdS: number; reason: string };
export type FreezeLabContinuity = { startS: number; endS: number; beats: number[]; shot: number | null };
export type FreezeLabAnalysis = { analysisId: string; recommendations: FreezeLabRecommendation[]; continuities: FreezeLabContinuity[]; detection: "saved-report" | "selected-range" };
export type FreezeLabResult = { beforeUrl: string; afterUrl: string; duration: number; choices: FreezeLabRecommendation[] };

export function plannedShots(plan: MovieRecapSceneTimingPlan) {
  let cursor = 0;
  let previousEnd: number | null = null;
  let previousSpeed: number | null = null;
  return plan.groups.flatMap(group => {
    const groupFrames = Math.round(group.targetS * fps);
    let allocated = 0;
    let elapsed = 0;
    return group.clips.flatMap((clip, i) => {
      elapsed += clip.slotS;
      const boundary = i === group.clips.length - 1 ? groupFrames : Math.min(groupFrames, Math.round(elapsed * fps));
      const frames = Math.max(0, boundary - allocated);
      allocated = boundary;
      if (frames <= 1) return [];
      const start = cursor;
      cursor += frames;
      const speed = group.videoSpeed;
      const sourceS = Math.max(MOVIE_RECAP_EDIT.minSourceS, clip.sourceEndS - clip.sourceStartS);
      const used = Math.min(sourceS, frames / fps * speed);
      const pad = Math.max(0, frames / fps - used / speed);
      const tailSpeed = previousSpeed;
      const fade = crossfadeFromPreviousClip({ previousEndS: previousEnd, previousSpeed, nextStartS: clip.sourceStartS, slotFrames: frames });
      previousEnd = clip.sourceStartS + used;
      previousSpeed = speed;
      return [{ group, clip, i, frames, start, end: cursor, speed, sourceS, used, pad, tailSpeed, fade }];
    });
  }).map((shot, index) => ({ ...shot, shot: index + 1 }));
}

async function loadLabPlan(project: MovieRecapProject, scope: FreezeLabScope) {
  const script = project.renderScript ?? [];
  const { startBeat, endBeat, duration } = scope;
  if (!project.sourceUrl || !Number.isInteger(startBeat) || !Number.isInteger(endBeat) || startBeat < 1 || endBeat < startBeat || endBeat > script.length || ![2, 2.5, 3].includes(duration)) throw new Error("Choose a valid narrative range and freeze duration.");
  if (script.some(beat => beat.voiceError)) throw new Error("The narrative has missing audio. Build it before running the lab.");
  const keys = narrationMasterObjectKeys(project.id, resolveMovieRecapVoice(project.voiceProfileId), script.map(beat => beat.text), script[0].narrationRate ?? MOVIE_RECAP_NARRATION_PLAYBACK_RATE);
  const timingText = await getObjectText(keys.timingKey);
  const timings: MovieRecapNarrationBeatTiming[] = timingText ? JSON.parse(timingText) : [];
  if (timings.length !== script.length || timings.some((t, i) => t.beat !== i + 1 || !Number.isFinite(t.startS) || !Number.isFinite(t.endS) || !Number.isFinite(t.durationS))) throw new Error("Saved narration timing is missing. Build the narrative first.");
  const scopeStart = Math.round(timings[startBeat - 1].startS * fps);
  const scopeEnd = Math.round(timings[endBeat - 1].endS * fps);
  const plan = buildMovieRecapSceneTimingPlan({ narration: script.map((beat, i) => ({ ...beat, audioS: timings[i].durationS })), videoSpeed: script[0].videoSpeed ?? MOVIE_RECAP_PLAYBACK_SPEED });
  const shots = plannedShots(plan);
  const analysisId = createHash("sha256").update(JSON.stringify([project.id, project.sourceObjectKey, project.renderOutputUrl, project.timingMode, keys, script, timings, startBeat, endBeat, duration])).digest("hex");
  const candidates = shots.flatMap(shot => {
    const start = Math.max(scopeStart, shot.start);
    const end = Math.min(scopeEnd, shot.end);
    const holdFrames = Math.min(Math.round(duration * fps), Math.max(0, end - start - Math.ceil(fps / 4)));
    if (holdFrames < fps) return [];
    return [{ shot: shot.shot, beat: shot.group.firstBeatIndex + 1, at: (end - holdFrames) / fps, holdS: holdFrames / fps }];
  });
  return { script, keys, timings, shots, scopeStart, scopeEnd, analysisId, candidates };
}

type DetectionReport = ContinuityReport & { segments?: { start_ms: number; end_ms: number; duration_ms: number }[] };

async function scanContinuityRange(url: string, startS: number, durationS: number, threshold: number, signal: AbortSignal): Promise<DetectionReport> {
  const work = await mkdtemp(path.join(tmpdir(), "freeze-detect-"));
  try {
    const sample = path.join(work, "selected-range.mp4");
    await run(FFMPEG, ["-y", "-ss", String(startS), "-i", url, "-t", String(durationS), "-an", "-vf", "scale=384:384:force_original_aspect_ratio=decrease:force_divisible_by=2", "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", sample], signal);
    const { stdout } = await promisify(execFile)(process.env.CONTINUITY_PYTHON || ".venv-continuity/bin/python", ["scripts/visual_continuity.py", sample, "--warning-duration", String(threshold)], { signal, maxBuffer: 16 * 1024 * 1024 });
    return JSON.parse(stdout);
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}

export async function analyzeFreezeLab(project: MovieRecapProject, scope: FreezeLabScope, signal: AbortSignal, existingReport: DetectionReport | null, threshold = 4.5): Promise<FreezeLabAnalysis> {
  const { timings, candidates, shots, scopeStart, scopeEnd, analysisId } = await loadLabPlan(project, scope);
  if (!project.renderOutputUrl || project.renderIsMock) throw new Error("Complete a real video export first to detect visual continuity.");
  const startS = scopeStart / fps;
  const endS = scopeEnd / fps;
  if (!existingReport && endS - startS > 60.1) throw new Error("Select up to 60 seconds of narrative, or use an existing Visual Continuity report for a longer range.");
  const report = existingReport ?? await scanContinuityRange(project.renderOutputUrl, startS, endS - startS, threshold, signal);
  const offset = existingReport ? 0 : startS;
  const continuities: FreezeLabContinuity[] = [];
  const recommendations: FreezeLabRecommendation[] = [];
  const used = new Set<number>();
  for (const view of report.segments ?? report.warnings) {
    const start = Math.max(startS, view.start_ms / 1000 + offset);
    const end = Math.min(endS, view.end_ms / 1000 + offset);
    if (end - start < threshold) continue;
    const beats = timings.flatMap((timing, index) => timing.endS > start && timing.startS < end && index + 1 >= scope.startBeat && index + 1 <= scope.endBeat ? [index + 1] : []);
    if (!beats.length) continue;
    const choice = freezeChoiceForView({ start: Math.round(start * fps), end: Math.round(end * fps) }, shots.filter(shot => !used.has(shot.shot)).map(shot => ({ shot: shot.shot, start: Math.max(scopeStart, shot.start), end: Math.min(scopeEnd, shot.end) })), scope.duration);
    const candidate = candidates.find(candidate => candidate.shot === choice?.shot);
    continuities.push({ startS: start, endS: end, beats, shot: candidate?.shot ?? null });
    if (!candidate) continue;
    used.add(candidate.shot);
    recommendations.push({ ...candidate, reason: `Detected ${(end - start).toFixed(1)}s continuous camera view` });
  }
  return { analysisId, recommendations, continuities, detection: existingReport ? "saved-report" : "selected-range" };
}

export async function renderFreezeLab(project: MovieRecapProject, request: FreezeLabRequest, signal: AbortSignal, report: (progress: FreezeLabProgress) => Promise<void>): Promise<FreezeLabResult> {
  const source = project.sourceUrl;
  if (!source) throw new Error("The source video is not ready.");
  const { script, keys, timings, shots, scopeStart, scopeEnd, analysisId, candidates } = await loadLabPlan(project, request);
  if (analysisId !== request.analysisId) throw new Error("The narrative or analysis settings have changed. Analyze again.");
  const candidate = candidates.find(item => item.shot === request.shot);
  if (!candidate || typeof request.reason !== "string") throw new Error("Select a freeze recommendation first.");
  const freezeFrame = Math.round(candidate.at * fps);
  const freezeEnd = freezeFrame + Math.round(candidate.holdS * fps);
  const startFrame = Math.max(scopeStart, Math.min(freezeFrame - 10 * fps, scopeEnd - 30 * fps));
  const endFrame = Math.min(scopeEnd, startFrame + 30 * fps);
  const count = endFrame - startFrame;
  const previewShots = shots.filter(shot => shot.end > startFrame && shot.start < endFrame);
  const total = previewShots.length + 6;
  let completed = 0;
  const stage = (label: string, segment?: FreezeLabProgress["segment"]) => report({ stage: label, completed, total, segment });
  if (freezeFrame < startFrame || freezeEnd > endFrame) throw new Error("The recommended freeze does not fit this preview.");
  const choices = [{ ...candidate, at: (freezeFrame - startFrame) / fps, reason: request.reason }];
  const analysis = await loadRenderAnalysis(project);
  const vf = `${buildShotFilter(shotFilterContext(project, analysis?.crop))},setsar=1`;
  const work = await mkdtemp(path.join(tmpdir(), "freeze-lab-"));
  const uploaded: string[] = [];
  const videoEncoding = FREEZE_VIDEO_ENCODING;
  async function verifyFrames(file: string, expected: number, label: string) {
    const actual = await probeVideoFrameCount(file, signal);
    if (actual !== expected) throw new Error(`${label} has ${actual ?? "unknown"} frames; expected ${expected}.`);
  }
  try {
    const pieces: { file: string; frames: number; shot: number; freezeStart: number; freezeEnd: number }[] = [];
    for (const planned of previewShots) {
      await stage("Rendering segments", { current: completed + 1, total: previewShots.length });
      const { clip, frames, start: clipStart, speed, used, pad, tailSpeed, fade, shot } = planned;
      const filters = segmentFilters(vf, `setpts=PTS/${speed}`, ...(pad > 0 ? [`tpad=stop_mode=clone:stop_duration=${pad.toFixed(3)}`, `fps=${fps}`, holdMotionFilter({ aspectRatio: project.aspectRatio, slotS: frames / fps, fps })] : []));
      const raw = path.join(work, `raw-${shot}.mp4`);
      const file = path.join(work, `shot-${shot}.mp4`);
      const input = ["-ss", clip.sourceStartS.toFixed(3), "-t", used.toFixed(3), "-i", source];
      const graph = fade ? ["-ss", fade.tailStartS.toFixed(3), "-t", fade.tailSourceS.toFixed(3), "-i", source, ...input, "-filter_complex", `[0:v]${segmentFilters(vf, `setpts=PTS/${tailSpeed}`)},trim=end_frame=${fade.frames},setpts=PTS-STARTPTS,format=yuv420p[tail];[1:v]${filters},format=yuv420p[shot];[tail][shot]xfade=transition=fade:duration=${fade.durationS}:offset=0[v]`, "-map", "[v]"] : [...input, "-vf", filters];
      await run(FFMPEG, ["-y", ...graph, "-an", "-frames:v", String(frames), "-c:v", "libx264", "-pix_fmt", "yuv420p", raw], signal);
      const from = Math.max(0, startFrame - clipStart);
      const to = Math.min(frames, endFrame - clipStart);
      const length = to - from;
      await run(FFMPEG, ["-y", "-i", raw, "-vf", `tpad=stop_mode=clone:stop=${frames},trim=start_frame=${from}:end_frame=${to},settb=1/${fps},setpts=N,setsar=1`, "-an", "-frames:v", String(length), ...videoEncoding, file], signal);
      await verifyFrames(file, length, `Shot ${shot}`);
      const localStart = Math.max(clipStart, startFrame);
      pieces.push({ file, frames: length, shot, freezeStart: freezeFrame - localStart, freezeEnd: freezeEnd - localStart });
      completed++;
    }
    const repairFrames = count - pieces.reduce((sum, piece) => sum + piece.frames, 0);
    if (!pieces.length || repairFrames < 0 || repairFrames !== Math.max(0, endFrame - (shots.at(-1)?.end ?? 0))) throw new Error("The selected range could not be reconstructed on the current frame grid.");
    await stage("Applying freeze + slow zoom");
    const after: string[] = [];
    for (const piece of pieces) {
      if (piece.shot !== candidate.shot) { after.push(piece.file); continue; }
      const changed = path.join(work, `freeze-${piece.shot}.mp4`);
      await renderFreezeSegment({ input: piece.file, output: changed, frames: piece.frames, start: piece.freezeStart, end: piece.freezeEnd, aspectRatio: project.aspectRatio, signal });
      after.push(changed);
    }
    completed++;
    await stage("Preparing narration and subtitles");
    const start = startFrame / fps;
    const seconds = count / fps;
    const cues = timings.flatMap((timing, i) => {
      const chunks = splitIntoCaptionChunks(script[i].text);
      const chars = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
      let cursor = timing.startS;
      return chunks.flatMap((chunk, index) => {
        const from = cursor;
        cursor = index === chunks.length - 1 ? timing.endS : cursor + timing.durationS * chunk.length / Math.max(1, chars);
        return cursor > start && from < start + seconds ? [{ start: Math.max(0, from - start), end: Math.min(seconds, cursor - start), text: chunk }] : [];
      });
    });
    const ass = project.subtitlesEnabled || project.hookTitle || (project.logoEnabled && project.logoWatermarkText?.trim()) ? path.join(work, "captions.ass") : null;
    if (ass) await writeFile(ass, buildAss(project, project.subtitlesEnabled ? cues : [], seconds));
    const audio = path.join(work, "audio.m4a");
    await run(FFMPEG, ["-y", "-ss", String(start), "-i", publicUrlFor(keys.audioKey), "-t", String(seconds), "-vn", "-c:a", "aac", "-b:a", "128k", audio], signal);
    completed++;
    async function finish(name: string, files: string[]) {
      await stage(`Rendering ${name} video`);
      const list = path.join(work, `${name}.txt`);
      const output = path.join(work, `${name}.mp4`);
      await writeFile(list, files.map(file => `file '${file}'`).join("\n"));
      const logo = project.logoEnabled && project.logoUrl ? ["-i", project.logoUrl] : [];
      await run(FFMPEG, ["-y", "-f", "concat", "-safe", "0", "-i", list, ...logo, "-i", audio, "-filter_complex", buildOverlayFilter(project, ass, repairFrames), "-map", "[vout]", "-map", `${logo.length ? 2 : 1}:a`, "-frames:v", String(count), ...videoEncoding, "-c:a", "copy", "-movflags", "+faststart", output], signal);
      await verifyFrames(output, count, `${name} preview`);
      completed++;
      await stage(`Uploading ${name} video`);
      const key = movieRecapObjectKey(project.id, "render", `freeze-lab-${name}.mp4`);
      uploaded.push(key);
      const url = await putObject(key, await readFile(output), "video/mp4");
      completed++;
      return url;
    }
    const beforeUrl = await finish("before", pieces.map(piece => piece.file));
    const afterUrl = await finish("after", after);
    return { beforeUrl, afterUrl, duration: seconds, choices };
  } catch (error) {
    await Promise.allSettled(uploaded.map(deleteObject));
    throw error;
  } finally {
    await rm(work, { recursive: true, force: true });
  }
}
