import { execFile } from "node:child_process";
import { mkdtemp, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import { FFMPEG, FFPROBE, run } from "./movie-recap-ffmpeg";
import { cutterOutputKey, cutterOutputPrefix, deletePrefix, downloadObjectToFile, uploadFileToR2 } from "./r2";
import { assTime, textStyle } from "./video-text-style";
import type { CutterProject } from "./video-cutter";

const execFileAsync = promisify(execFile);

export type CutterProgressFn = (stage: string, fraction: number | null) => void;

function splitName(name: string) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? { base: name.slice(0, dot), ext: name.slice(dot) } : { base: name, ext: ".mp4" };
}

const AUDIO_FADE_S = 0.05;

async function frameSize(sourcePath: string, signal?: AbortSignal) {
  const { stdout } = await execFileAsync(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height", "-of", "csv=s=x:p=0", sourcePath], { signal });
  const [width, height] = stdout.trim().split("x").map(Number);
  if (!width || !height) throw new Error("Could not read the video size.");
  return [width, height] as const;
}

function textAss(project: CutterProject, lengthS: number, width: number, height: number) {
  const text = project.textValue.trim().replace(/[\\{}]/g, "").replace(/\n/g, "\\N");
  return [
    "[Script Info]", "ScriptType: v4.00+", "WrapStyle: 0", "ScaledBorderAndShadow: yes", `PlayResX: ${width}`, `PlayResY: ${height}`, "",
    "[V4+ Styles]",
    "Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding",
    textStyle("Text", project.textSize, project.textOpacity, project.textBox, height),
    "", "[Events]", "Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text",
    `Dialogue: 0,${assTime(0)},${assTime(lengthS + 1)},Text,,0,0,0,,{\\an5\\pos(${Math.round(width * project.textX / 100)},${Math.round(height * project.textY / 100)})}${text}`,
  ].join("\n");
}

// Without text the video is stream-copied, so it keeps its quality bit for bit;
// the cost is that the cut starts on the keyframe at or before Start. Only the
// audio is re-encoded, to fade the edges and avoid a click. With text the video
// is re-encoded, which also makes the start frame-exact. See history/video-cutter.md.
// Parallel connections, more than the shared default: the whole source is read
// to disk before cutting. See history/video-cutter.md.
const DOWNLOAD_WORKERS = 16;

export async function cutVideoFile(project: CutterProject, input: string, out: string, workDir: string, onProgress: CutterProgressFn, signal?: AbortSignal) {
  const start = project.cutStart;
  const end = Math.min(project.cutEnd ?? project.sourceDurationSeconds, project.sourceDurationSeconds);
  if (!(end > start)) throw new Error("End must be after start.");
  const length = end - start;
  const overlay = project.textValue.trim().length > 0;
  const ext = path.extname(out);
  const fade = Math.min(AUDIO_FADE_S, length / 2);
  const audioCodec = ext.toLowerCase() === ".webm" ? ["-c:a", "libopus"] : ["-c:a", "aac", "-b:a", "192k"];
  const audioFade = ["-af", `afade=t=in:st=0:d=${fade.toFixed(3)},afade=t=out:st=${(length - fade).toFixed(3)}:d=${fade.toFixed(3)}`];

  onProgress("Cutting", null);
  if (overlay) {
    const [width, height] = await frameSize(input, signal);
    const assPath = path.join(workDir, "text.ass");
    await writeFile(assPath, textAss(project, length, width, height), "utf8");
    const escaped = assPath.replace(/\\/g, "\\\\").replace(/:/g, "\\:").replace(/'/g, "\\'");
    await run(FFMPEG, [
      "-y", "-ss", start.toFixed(3), "-i", input, "-t", length.toFixed(3),
      "-map", "0:v:0", "-map", "0:a?", "-vf", `ass='${escaped}',format=yuv420p`,
      "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", ...audioCodec, ...audioFade,
      "-movflags", "+faststart", out,
    ], signal);
  } else {
    await run(FFMPEG, [
      "-y", "-ss", start.toFixed(3), "-i", input, "-t", length.toFixed(3),
      "-map", "0", "-dn", "-ignore_unknown", "-c", "copy", ...audioCodec, ...audioFade,
      "-avoid_negative_ts", "make_zero", out,
    ], signal);
  }
}

export async function cutVideo(project: CutterProject, onProgress: CutterProgressFn, signal?: AbortSignal) {
  const start = project.cutStart;
  const end = Math.min(project.cutEnd ?? project.sourceDurationSeconds, project.sourceDurationSeconds);
  if (!(end > start)) throw new Error("End must be after start.");
  const overlay = project.textValue.trim().length > 0;
  const { base, ext: sourceExt } = splitName(project.sourceFileName);
  const ext = overlay ? ".mp4" : sourceExt;
  const outName = `${base}-cut${ext}`;
  const workDir = await mkdtemp(path.join(tmpdir(), "video-cutter-"));
  try {
    const out = path.join(workDir, `out${ext}`);

    const sourcePath = path.join(workDir, "source");
    await downloadObjectToFile(project.sourceObjectKey, sourcePath, {
      signal,
      workers: DOWNLOAD_WORKERS,
      onProgress: (done, total) => onProgress("Downloading source", total ? 0.8 * done / total : null),
    });
    await cutVideoFile(project, sourcePath, out, workDir, onProgress, signal);

    signal?.throwIfAborted();
    const size = (await stat(out)).size;
    onProgress("Saving the cut", 0.9);
    await deletePrefix(cutterOutputPrefix(project.id));
    const objectKey = cutterOutputKey(project.id, outName);
    const url = await uploadFileToR2(objectKey, out, overlay ? "video/mp4" : project.sourceContentType || "video/mp4");
    return { output_object_key: objectKey, output_url: url, output_size_bytes: size, output_start: start, output_end: end };
  } finally {
    await rm(workDir, { recursive: true, force: true });
  }
}
