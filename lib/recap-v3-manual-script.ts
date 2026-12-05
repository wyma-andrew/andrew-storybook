import type { RecapV3TranscriptSegment } from "./api/types";
import { chosenWindows, midpointWindows } from "./recap-v3-sentences";
import { RECAP_V3_RAW } from "./constants/recap-v3";

/** `transcript_dialogue_only` false means the last read was a raw film read. */
export function recapV3RawMode(project: { transcriptDialogueOnly: boolean }) {
  return !project.transcriptDialogueOnly;
}

/**
 * One Burmese line, placed by its source unit. `startS`/`endS` are the picture
 * window (midpoint rule; raw mode: to the next chosen unit's start);
 * `speechStartS`/`speechEndS` are the unit's own stored range.
 */
export type StoryBlock = {
  id: number;
  startS: number;
  endS: number;
  speechStartS: number;
  speechEndS: number;
  text: string;
};

export type StoryProblem =
  | { kind: "no_id"; line: number; text: string }
  | { kind: "unknown"; line: number; id: number }
  | { kind: "duplicate"; line: number; id: number }
  | { kind: "out_of_order"; line: number; id: number }
  | { kind: "empty"; line: number; id: number }
  | { kind: "missing"; id: number };

/** Raw mode only, and not a block: two chosen pictures closer than a line needs. */
export type StoryWarning = { kind: "close"; id: number; previousId: number; gapS: number };

// `#12 text`. The AI is told to return no times; one it returns anyway right
// after the id is dropped, because our stored range is the only one used.
const LINE = /^\s*#(\d+)\s*(.*)$/;
const ECHOED_RANGE = /^\[?\s*(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d+)?\s*(?:-->|[-–])\s*(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d+)?\s*\]?\s*/;

/**
 * The Burmese story matched to the source's units by id. Start and end always
 * come from the stored units — never from the story text, and never guessed
 * from the next line.
 *
 * Recap mode is strict (history/recap-v3.md): every non-blank line is
 * `#id text`, each unit has exactly one line, in order, and any problem means
 * no blocks — a gap would shift every later line onto the wrong picture.
 * Raw film mode chooses ids, so a skipped id is not a problem; unknown,
 * repeated, out-of-order and empty ids still are.
 */
export function parseStory(
  story: string,
  units: RecapV3TranscriptSegment[],
  durationS: number,
  { raw = false }: { raw?: boolean } = {}
): { blocks: StoryBlock[]; problems: StoryProblem[]; warnings: StoryWarning[] } {
  const known = units.filter((unit): unit is RecapV3TranscriptSegment & { id: number } => typeof unit.id === "number");
  const indexOf = new Map(known.map((unit, index) => [unit.id, index]));
  const problems: StoryProblem[] = [];
  const texts = new Map<number, string>();
  let lastIndex = -1;

  for (const [lineIndex, rawLine] of story.replace(/\r\n?/g, "\n").split("\n").entries()) {
    const line = lineIndex + 1;
    if (!rawLine.trim()) continue;
    const match = rawLine.match(LINE);
    if (!match) {
      problems.push({ kind: "no_id", line, text: rawLine.trim().slice(0, 60) });
      continue;
    }
    const id = Number(match[1]);
    const text = match[2].replace(ECHOED_RANGE, "").replace(/\s+/g, " ").trim();
    const index = indexOf.get(id);
    if (index === undefined) problems.push({ kind: "unknown", line, id });
    else if (texts.has(id)) problems.push({ kind: "duplicate", line, id });
    else if (index < lastIndex) problems.push({ kind: "out_of_order", line, id });
    else if (!text) problems.push({ kind: "empty", line, id });
    else {
      texts.set(id, text);
      lastIndex = index;
    }
  }
  if (!raw) {
    for (const unit of known) {
      if (!texts.has(unit.id) && !problems.some((problem) => "id" in problem && problem.id === unit.id)) {
        problems.push({ kind: "missing", id: unit.id });
      }
    }
  }

  const chosen = raw ? known.filter((unit) => texts.has(unit.id)) : known;
  const warnings: StoryWarning[] = [];
  if (raw) {
    for (let i = 1; i < chosen.length; i++) {
      const gapS = chosen[i].start - chosen[i - 1].start;
      if (gapS < RECAP_V3_RAW.secondsPerLine) {
        warnings.push({ kind: "close", id: chosen[i].id, previousId: chosen[i - 1].id, gapS: Number(gapS.toFixed(1)) });
      }
    }
  }
  if (!chosen.length || problems.length) return { blocks: [], problems, warnings };

  const windows = raw ? chosenWindows(chosen, durationS) : midpointWindows(chosen, durationS);
  return {
    blocks: chosen.map((unit, index) => ({
      id: unit.id,
      startS: windows[index].startS,
      endS: windows[index].endS,
      speechStartS: unit.start,
      speechEndS: unit.end,
      text: texts.get(unit.id)!,
    })),
    problems,
    warnings,
  };
}

export function describeStoryWarning(warning: StoryWarning) {
  return `#${warning.id} starts ${warning.gapS}s after #${warning.previousId}: its picture may hold`;
}

export function describeStoryProblem(problem: StoryProblem) {
  switch (problem.kind) {
    case "no_id": return `Line ${problem.line} has no #id: "${problem.text}"`;
    case "unknown": return `Line ${problem.line}: #${problem.id} is not in the source transcript`;
    case "duplicate": return `Line ${problem.line}: #${problem.id} appears twice`;
    case "out_of_order": return `Line ${problem.line}: #${problem.id} is out of order`;
    case "empty": return `Line ${problem.line}: #${problem.id} has no text`;
    case "missing": return `#${problem.id} has no Burmese line`;
  }
}

/** Blocks for a script run; throws the problems instead of building on a broken story. */
export function storyBlocksOrThrow(story: string, units: RecapV3TranscriptSegment[], durationS: number, raw = false) {
  if (!units.some((unit) => typeof unit.id === "number")) {
    throw new Error("Auto-generate the source transcript at the Transcript step first.");
  }
  const { blocks, problems } = parseStory(story, units, durationS, { raw });
  if (problems.length) {
    const shown = problems.slice(0, 5).map(describeStoryProblem).join("; ");
    throw new Error(`The Burmese story does not match the source transcript (${problems.length} problem(s)): ${shown}`);
  }
  return blocks;
}
