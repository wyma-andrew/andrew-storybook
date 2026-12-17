import { Alert } from "@geckoui/geckoui";
import { TriangleAlert } from "lucide-react";
import { parseTimestampedBlocks } from "@/lib/movie-recap-manual-script";

const UNREAD_SAMPLE = 3;

function formatGap(seconds: number) {
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  return minutes ? `${minutes}m ${total % 60}s` : `${total}s`;
}

export function TranscriptGapBadge({ text, durationS }: { text: string; durationS: number }) {
  const lastStart = parseTimestampedBlocks(text, Infinity).at(-1)?.startS;
  if (lastStart === undefined || durationS <= 0) return null;
  const gapS = durationS - lastStart;

  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm font-semibold tabular-nums ${gapS > 60 ? "border-danger bg-danger/20 text-danger" : gapS > 15 ? "border-warn bg-warn/20 text-warn" : "border-transparent bg-accent-dim text-accent"}`}>
      {gapS > 15 && <TriangleAlert size={14} aria-hidden="true" />}
      {gapS >= 0 ? `${formatGap(gapS)} gap` : `${formatGap(-gapS)} over`}
    </span>
  );
}

export function TranscriptUnreadWarning({ unreadLines }: { unreadLines: string[] }) {
  if (!unreadLines.length) return null;
  return (
    <div className="mb-3">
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
    </div>
  );
}
