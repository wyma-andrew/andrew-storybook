import { readFile } from "node:fs/promises";
import { recapV2QwenVisionPrompt } from "./prompts/recap-v2-qwen-vision";
import { analyzeWithQwenWorker } from "./qwen-vision-worker";

export type QwenFrame = { frame: number; setting: string; newScene: boolean; description: string };
export type QwenSceneEntry = { start: number; visual: string };

// Calibrated on the 20 intervals of history/qwen3-vl.md and checked on 9 others.
// Do not lower it: 2.0 split a close-up from the street it belongs to.
export const QWEN_BOUNDARY_THRESHOLD = 2.5;

const SETTING_NOISE = new Set(
  ("a an the of with and in on at near by to from same another view shot close-up closeup close up wide interior exterior area space scene " +
    "dimly lit dark brightly warmly dim night nighttime dusk sunset sunny sunlit evening day light lighting low blurred blurry looking lamp lamps " +
    "woman women man men person people girl boy child children crowd group indoor indoors outdoor outdoors").split(" ")
);
const OUTDOOR = new Set("outdoor outdoors outside street road courtyard gate market station platform alley path yard exterior village".split(" "));
const INDOOR = new Set("indoor indoors inside room bedroom kitchen hallway hall dining classroom workshop cafeteria house office interior".split(" "));

function placeWords(setting: string) {
  const words = new Set<string>();
  for (const word of setting.toLowerCase().match(/[a-z-]+/g) ?? []) {
    if (SETTING_NOISE.has(word)) continue;
    words.add(word.length > 3 && word.endsWith("s") ? word.slice(0, -1) : word);
  }
  return words;
}

function environment(setting: string) {
  const words = new Set(setting.toLowerCase().match(/[a-z]+/g) ?? []);
  const outdoor = [...words].some((word) => OUTDOOR.has(word));
  const indoor = [...words].some((word) => INDOOR.has(word));
  return outdoor && !indoor ? "out" : indoor && !outdoor ? "in" : null;
}

/**
 * How strongly a frame starts a new scene, from its setting label against the
 * previous frame's. The model's own `newScene` flag is one input, not the
 * decision: it often labels two places differently and still answers false.
 * Place-word overlap is used rather than string equality so a close-up, a light
 * change or a reworded label of the same room does not split.
 */
export function boundaryScore(previous: QwenFrame, current: QwenFrame) {
  const a = placeWords(previous.setting);
  const b = placeWords(current.setting);
  let overlap = 0.5;
  if (a.size && b.size) {
    let shared = 0;
    for (const word of a) if (b.has(word)) shared++;
    overlap = shared / (a.size + b.size - shared);
  }
  const before = environment(previous.setting);
  const after = environment(current.setting);
  let score = 2 * (1 - overlap) + (before && after && before !== after ? 2 : 0) + (current.newScene ? 1.5 : 0);
  if (/^\s*same\b/i.test(current.setting)) score -= 2;
  return score;
}

export function sceneStartFrames(frames: QwenFrame[], threshold = QWEN_BOUNDARY_THRESHOLD) {
  return frames.flatMap((frame, index) => (index === 0 || boundaryScore(frames[index - 1], frame) >= threshold ? [index + 1] : []));
}

export function parseQwenFrames(text: string, expected: number): QwenFrame[] {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object");
  const parsed = JSON.parse(text.slice(start, end + 1)) as { frames?: unknown };
  if (!Array.isArray(parsed.frames) || parsed.frames.length !== expected) throw new Error(`expected ${expected} frame entries`);
  return parsed.frames.map((raw, index) => {
    const entry = raw as Partial<QwenFrame>;
    if (entry?.frame !== index + 1 || typeof entry.description !== "string") throw new Error(`frame ${index + 1} entry is malformed`);
    return {
      frame: index + 1,
      setting: typeof entry.setting === "string" ? entry.setting : "",
      newScene: entry.newScene === true,
      description: entry.description.trim(),
    };
  });
}

// The model pads continuation frames with statements that nothing changed.
const FILLER = /\b(unchanged|no change|same (position|expression|background|setting)|remains? (in )?the same|still in the same)\b/i;

function describeSegment(frames: QwenFrame[]) {
  const parts: string[] = [];
  for (const frame of frames) {
    const text = frame.description.replace(/\s+/g, " ").trim();
    if (!text || (parts.length && FILLER.test(text))) continue;
    if (parts.at(-1)?.toLowerCase() === text.toLowerCase()) continue;
    parts.push(/[.!?]$/.test(text) ? text : `${text}.`);
  }
  return parts.join(" ");
}

/**
 * Scene entries for one detected interval. The first starts at the interval's
 * own start; each later one starts where its first frame was sampled, which is
 * what moves a description from the cut to the moment it is actually on screen.
 */
export function qwenSceneEntries(
  interval: { start: number; end: number },
  fractions: number[],
  frames: QwenFrame[],
  threshold = QWEN_BOUNDARY_THRESHOLD
): QwenSceneEntry[] {
  const starts = sceneStartFrames(frames, threshold);
  return starts.map((first, index) => {
    const last = (starts[index + 1] ?? frames.length + 1) - 1;
    const at = index === 0 ? interval.start : interval.start + (interval.end - interval.start) * fractions[first - 1];
    return { start: at, visual: describeSegment(frames.slice(first - 1, last)) };
  });
}

// Share of intervals the model may fail to answer in valid JSON before the run
// is judged unreliable rather than merely patchy.
const MAX_UNREADABLE_SHARE = 0.2;

export async function describeScenesWithQwen(
  scenes: { start: number; end: number; files: string[]; fractions: number[] }[],
  {
    signal,
    onProgress,
    analyze = analyzeWithQwenWorker,
    loadFrame = (file) => readFile(file),
  }: {
    signal: AbortSignal;
    onProgress?: (done: number, total: number) => PromiseLike<unknown>;
    analyze?: typeof analyzeWithQwenWorker;
    loadFrame?: (file: string) => Promise<Buffer>;
  }
): Promise<QwenSceneEntry[][]> {
  const results: QwenSceneEntry[][] = [];
  let unreadable = 0;
  for (const [index, scene] of scenes.entries()) {
    const images = await Promise.all(scene.files.map(async (file) => (await loadFrame(file)).toString("base64")));
    const text = await analyze({ prompt: recapV2QwenVisionPrompt(images.length), images }, signal);
    try {
      results.push(qwenSceneEntries(scene, scene.fractions, parseQwenFrames(text, images.length)));
    } catch (error) {
      unreadable++;
      console.warn(`[RecapV2Transcript] qwen interval ${index} unreadable: ${error instanceof Error ? error.message : error}`);
      results.push([]);
    }
    await onProgress?.(index + 1, scenes.length);
  }
  if (scenes.length >= 5 && unreadable / scenes.length > MAX_UNREADABLE_SHARE) {
    throw new Error(`The Qwen vision worker returned unreadable output for ${unreadable} of ${scenes.length} scenes.`);
  }
  return results;
}
