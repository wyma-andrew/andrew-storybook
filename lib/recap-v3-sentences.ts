import type { RecapV3TranscriptSegment } from "./api/types";

// Sentence units built from word stamps, ported from recap-en-to-mm's
// sentence-locked profile (app/recap_planner.py, `atomicize_timestamp_segments`
// with `sentence_locked=True`). Its shorter 4.2/5.6 s lines were dropped there
// because they cut sentences in two and the translation then told a sentence
// twice. See history/recap-v3.md.
const UNIT_TARGET_S = 6.5;
const UNIT_BREATH_S = 10;
const UNIT_HARD_S = 24;
const UNIT_GAP_S = 1.5;

export type SpeechWord = { word: string; start: number; end: number };
export type SentenceUnit = { id: number; start: number; end: number; text: string };

type Token = { text: string; start: number; end: number; segment: number };

const CJK = /[　-〿぀-ヿ㐀-鿿＀-￯]/;
const ABBREVIATIONS = new Set(["mr.", "mrs.", "ms.", "dr.", "st.", "jr.", "sr.", "vs.", "etc.", "e.g.", "i.e."]);

function endsSentence(text: string) {
  const cleaned = text.trim().toLowerCase();
  if (ABBREVIATIONS.has(cleaned)) return false;
  // A lone initial ("N." before "Ben") is part of a name, not a sentence end.
  if (/^[a-z]\.['’"”)]?$/.test(cleaned)) return false;
  return /[.!?…။।。！？؟][\"'’”)]?$/.test(cleaned);
}

function endsClause(text: string) {
  return /[;,:၊；，、،][\"'’”)]?$/.test(text.trim());
}

function joinWords(words: string[]) {
  let out = "";
  for (const word of words) {
    if (!out) out = word;
    else if (CJK.test(out.at(-1)!) || CJK.test(word[0])) out += word;
    else out += ` ${word}`;
  }
  return out.replace(/\s+/g, " ").trim();
}

function spreadEvenly(segment: RecapV3TranscriptSegment, index: number): Token[] {
  const words = CJK.test(segment.text) ? [...segment.text.replace(/\s+/g, "")] : segment.text.split(/\s+/).filter(Boolean);
  if (!words.length || !(segment.end > segment.start)) return [];
  const step = (segment.end - segment.start) / words.length;
  return words.map((text, i) => ({ text, start: segment.start + i * step, end: segment.start + (i + 1) * step, segment: index }));
}

/**
 * Measured words when the worker sent them, otherwise each segment's words
 * spread across its own range (subtitle cues, a worker without word stamps).
 * A word outside every kept segment was in one `dropUnreliableSegments` threw
 * away, so it goes too.
 */
function tokensOf(segments: RecapV3TranscriptSegment[], words: SpeechWord[]): Token[] {
  const measured: Token[] = [];
  for (const word of words) {
    const text = word.word.trim();
    if (!text || !(word.end >= word.start)) continue;
    const segment = segments.findIndex((s) => word.start >= s.start - 0.05 && word.start <= s.end + 0.05);
    if (segment < 0) continue;
    measured.push({ text, start: word.start, end: Math.max(word.start, word.end), segment });
  }
  const tokens = measured.length ? measured : segments.flatMap(spreadEvenly);
  return tokens.sort((a, b) => a.start - b.start || a.end - b.end);
}

export function buildSentenceUnits(segments: RecapV3TranscriptSegment[], words: SpeechWord[] = []): SentenceUnit[] {
  const tokens = tokensOf(segments, words);
  if (!tokens.length) return [];
  const spokenS = tokens.at(-1)!.end - tokens[0].start;
  // Some languages come back with almost no sentence marks; there a Whisper
  // segment end (a pause) stands in for one.
  const fewMarks = tokens.filter((token) => endsSentence(token.text)).length < spokenS / 20;

  const units: Omit<SentenceUnit, "id">[] = [];
  let current: Token[] = [];
  const close = () => {
    if (!current.length) return;
    units.push({ start: current[0].start, end: current.at(-1)!.end, text: joinWords(current.map((token) => token.text)) });
    current = [];
  };
  for (const [index, token] of tokens.entries()) {
    current.push(token);
    const durationS = token.end - current[0].start;
    const next = tokens[index + 1];
    const gapS = next ? Math.max(0, next.start - token.end) : 0;
    const segmentEnd = !next || next.segment !== token.segment;
    if (gapS >= UNIT_GAP_S) close();
    else if (endsSentence(token.text) || (fewMarks && segmentEnd && durationS >= 2)) close();
    else if (durationS >= UNIT_TARGET_S && endsClause(token.text)) close();
    else if (durationS >= UNIT_BREATH_S && gapS >= 0.35) close();
    else if (durationS >= UNIT_HARD_S) close();
  }
  close();

  // A name heard as its own 0.1 s "sentence" ("Han." before "Han said …") is not
  // narration: fold it into the line it belongs to.
  const merged: Omit<SentenceUnit, "id">[] = [];
  for (let i = 0; i < units.length; i++) {
    const unit = units[i];
    const following = units[i + 1];
    const tokenCount = unit.text.split(/\s+/).length;
    if (following && unit.end - unit.start <= 0.5 && tokenCount <= 2 && following.start - unit.end <= 0.6) {
      units[i + 1] = { ...following, start: unit.start, text: joinWords([unit.text, following.text]) };
      continue;
    }
    merged.push(unit);
  }
  return merged.map((unit, index) => ({
    id: index + 1,
    start: Number(unit.start.toFixed(3)),
    end: Number(unit.end.toFixed(3)),
    text: unit.text,
  }));
}

/**
 * Each unit's share of the picture: the first starts at 0, the last ends at the
 * source's end, and the silence between two units is split at its midpoint.
 * Nothing is skipped (recap-en-to-mm `assign_full_coverage_boundaries`).
 */
export function midpointWindows(units: { start: number; end: number }[], durationS: number) {
  const bounds = [0];
  for (let i = 0; i + 1 < units.length; i++) {
    const left = units[i].end;
    const right = units[i + 1].start;
    const at = right >= left ? (left + right) / 2 : Math.max(left, right);
    bounds.push(Math.max(bounds.at(-1)!, Math.min(durationS, at)));
  }
  bounds.push(Math.max(bounds.at(-1)!, durationS));
  return units.map((_, i) => ({ startS: Number(bounds[i].toFixed(3)), endS: Number(bounds[i + 1].toFixed(3)) }));
}

export const SCENE_TAG = "[Scene]";

/**
 * Raw film mode: sentences and described scenes in one list by start, numbered
 * again from 1, so the clip prompt picks a picture from either. A scene sorts
 * before a sentence that starts with it, because its start is where the action
 * begins on screen. Scenes the vision pass left empty are dropped.
 */
export function mergeSceneUnits(
  sentences: SentenceUnit[],
  scenes: { start: number; end: number; visual: string }[]
): (RecapV3TranscriptSegment & { id: number })[] {
  const sceneUnits = scenes
    .filter((scene) => scene.visual.trim())
    .map((scene) => ({ start: scene.start, end: scene.end, text: `${SCENE_TAG} ${scene.visual.trim()}`, kind: "scene" as const }));
  return [...sceneUnits, ...sentences.map(({ start, end, text }) => ({ start, end, text }))]
    .map((unit, order) => ({ unit, order }))
    .sort((a, b) => a.unit.start - b.unit.start || a.order - b.order)
    .map(({ unit }, index) => ({ id: index + 1, ...unit, start: Number(unit.start.toFixed(3)), end: Number(unit.end.toFixed(3)) }));
}

/**
 * Raw film mode's picture: each chosen unit's footage runs from its own start to
 * the next chosen unit's start, the last to the source end. The units skipped
 * between them are the part of the film the recap leaves out; Smart Sync trims
 * the tail the narration does not need.
 */
export function chosenWindows(units: { start: number }[], durationS: number) {
  return units.map((unit, i) => {
    const startS = Math.min(unit.start, durationS);
    const endS = Math.max(startS, Math.min(durationS, units[i + 1]?.start ?? durationS));
    return { startS: Number(startS.toFixed(3)), endS: Number(endS.toFixed(3)) };
  });
}
