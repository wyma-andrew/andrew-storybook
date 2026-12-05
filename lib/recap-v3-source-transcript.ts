export type AsrSegment = {
  start: number;
  end: number;
  text: string;
  no_speech_prob?: number;
  avg_logprob?: number;
  compression_ratio?: number;
};

// Whisper-style confidence fields, which Whisper's own decoder uses to reject a
// repetition loop or a low-confidence no-speech stretch ("Thank you for
// watching." over music). FunASR sends none of them, so its segments all pass.
const MAX_COMPRESSION_RATIO = 2.4;
const NO_SPEECH_PROB = 0.6;
const LOW_LOGPROB = -1;

export function dropUnreliableSegments(segments: AsrSegment[]) {
  return segments.filter((segment) => {
    if ((segment.compression_ratio ?? 0) > MAX_COMPRESSION_RATIO) return false;
    return !((segment.no_speech_prob ?? 0) > NO_SPEECH_PROB && (segment.avg_logprob ?? 0) < LOW_LOGPROB);
  });
}

const DIALOGUE_CONTEXT_CHARS = 400;

export function dialogueDuring(segments: { start: number; end: number; text: string }[], startS: number, endS: number) {
  const text = segments
    .filter((segment) => segment.start < endS && segment.end > startS)
    .map((segment) => segment.text.trim())
    .filter(Boolean)
    .join(" ");
  return text.length > DIALOGUE_CONTEXT_CHARS ? `${text.slice(0, DIALOGUE_CONTEXT_CHARS)}…` : text;
}

/** `MM:SS.s`, or `H:MM:SS.s` past the hour. */
export function formatUnitStamp(seconds: number) {
  const tenths = Math.max(0, Math.round(seconds * 10));
  const hours = Math.floor(tenths / 36000);
  const minutes = Math.floor((tenths % 36000) / 600);
  const secs = ((tenths % 600) / 10).toFixed(1).padStart(4, "0");
  return hours ? `${hours}:${String(minutes).padStart(2, "0")}:${secs}` : `${String(minutes).padStart(2, "0")}:${secs}`;
}

/** One line per sentence unit: `#12 01:02.4-01:06.1 text`. */
export function buildUnitTranscript(units: { id: number; start: number; end: number; text: string }[]) {
  return units.map((unit) => `#${unit.id} ${formatUnitStamp(unit.start)}-${formatUnitStamp(unit.end)} ${unit.text}`).join("\n");
}
