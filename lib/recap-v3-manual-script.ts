import type { RecapV3TranscriptSegment } from "./api/types";
import { midpointWindows } from "./recap-v3-sentences";

/**
 * One Burmese line, placed by its source unit. `startS`/`endS` are the picture
 * window (midpoint rule); `speechStartS`/`speechEndS` are where the source said
 * that sentence.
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

// `#12 text`. The AI is told to return no times; one it returns anyway right
// after the id is dropped, because our stored range is the only one used.
const LINE = /^\s*#(\d+)\s*(.*)$/;
const ECHOED_RANGE = /^\[?\s*(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d+)?\s*(?:-->|[-–])\s*(?:\d{1,3}:)?\d{1,2}:\d{2}(?:[.,]\d+)?\s*\]?\s*/;

/**
 * The Burmese story matched to the source's sentence units by id.
 *
 * Strict on ids (history/recap-v3.md): every non-blank line is `#id text`, each
 * source unit has exactly one line, in order. Start and end always come from the
 * stored units — never from the story text, and never guessed from the next
 * line. Any problem means no blocks: a story with a gap would shift every line
 * after it onto the wrong picture.
 */
export function parseStory(
  story: string,
  units: RecapV3TranscriptSegment[],
  durationS: number
): { blocks: StoryBlock[]; problems: StoryProblem[] } {
  const known = units.filter((unit): unit is RecapV3TranscriptSegment & { id: number } => typeof unit.id === "number");
  const indexOf = new Map(known.map((unit, index) => [unit.id, index]));
  const windows = midpointWindows(known, durationS);
  const problems: StoryProblem[] = [];
  const texts = new Map<number, string>();
  let lastIndex = -1;

  for (const [lineIndex, raw] of story.replace(/\r\n?/g, "\n").split("\n").entries()) {
    const line = lineIndex + 1;
    if (!raw.trim()) continue;
    const match = raw.match(LINE);
    if (!match) {
      problems.push({ kind: "no_id", line, text: raw.trim().slice(0, 60) });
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
  for (const unit of known) {
    if (!texts.has(unit.id) && !problems.some((problem) => "id" in problem && problem.id === unit.id)) {
      problems.push({ kind: "missing", id: unit.id });
    }
  }
  if (!known.length || problems.length) return { blocks: [], problems };

  return {
    blocks: known.map((unit, index) => ({
      id: unit.id,
      startS: windows[index].startS,
      endS: windows[index].endS,
      speechStartS: unit.start,
      speechEndS: unit.end,
      text: texts.get(unit.id)!,
    })),
    problems,
  };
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
export function storyBlocksOrThrow(story: string, units: RecapV3TranscriptSegment[], durationS: number) {
  if (!units.some((unit) => typeof unit.id === "number")) {
    throw new Error("Auto-generate the source transcript at the Transcript step first.");
  }
  const { blocks, problems } = parseStory(story, units, durationS);
  if (problems.length) {
    const shown = problems.slice(0, 5).map(describeStoryProblem).join("; ");
    throw new Error(`The Burmese story does not match the source transcript (${problems.length} problem(s)): ${shown}`);
  }
  return blocks;
}
