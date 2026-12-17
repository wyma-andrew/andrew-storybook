import { Alert } from "@geckoui/geckoui";
import { Info } from "lucide-react";
import { formatTranscriptStamp } from "@/lib/movie-recap-source-transcript";
import { parseTimestampedBlocks } from "@/lib/movie-recap-manual-script";

const UNREAD_SAMPLE = 3;

function formatGap(seconds: number) {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
}

/** How far a source transcript reaches, and what its last import or paste left out. */
export function TranscriptInfoBar({ text, durationS, unreadLines }: {
  text: string;
  durationS: number;
  unreadLines: string[];
}) {
  if (!text.trim() && !unreadLines.length) return null;
  const lineCount = text.split("\n").filter((line) => line.trim()).length;
  const lastStart = parseTimestampedBlocks(text, Infinity).at(-1)?.startS;
  const comparable = lastStart !== undefined && durationS > 0;
  const gapS = comparable ? durationS - lastStart : 0;

  return (
    <div className="mb-3 space-y-2">
      <div className="rounded-lg border border-line-2 bg-panel px-3 py-2.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 text-xs text-fg-3">
          <Info size={14} className="-mr-2 shrink-0 text-accent" aria-hidden="true" />
          <span><span className="text-sm font-semibold text-fg tabular-nums">{lineCount.toLocaleString("en-US")}</span> {lineCount === 1 ? "line" : "lines"}</span>
          <span>Last line <span className="text-sm font-semibold text-fg tabular-nums">{lastStart === undefined ? "—" : formatTranscriptStamp(lastStart)}</span></span>
          {durationS > 0 && <span>Video <span className="text-sm font-semibold text-fg tabular-nums">{formatTranscriptStamp(durationS)}</span></span>}
          {comparable && (
            <span className="rounded-full bg-accent-dim px-2.5 py-0.5 text-sm font-semibold text-accent tabular-nums">
              {gapS >= 0 ? `${formatGap(gapS)} after last line` : `${formatGap(-gapS)} past video end`}
            </span>
          )}
        </div>
        {comparable && (
          <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-line-2" aria-hidden="true">
            <div className="h-full bg-accent" style={{ width: `${Math.min(100, (lastStart / durationS) * 100)}%` }} />
          </div>
        )}
      </div>
      {unreadLines.length > 0 && (
        <Alert
          variant="warning"
          condensed
          title={`${unreadLines.length.toLocaleString("en-US")} ${unreadLines.length === 1 ? "line was" : "lines were"} left out because the timestamp could not be read`}
          description={(
            <ul className="space-y-0.5">
              {unreadLines.slice(0, UNREAD_SAMPLE).map((line, index) => <li key={index} className="truncate">{line}</li>)}
              {unreadLines.length > UNREAD_SAMPLE && <li>…</li>}
            </ul>
          )}
        />
      )}
    </div>
  );
}
