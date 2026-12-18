"use client";

import { Snowflake, Play } from "lucide-react";
import type { RefObject } from "react";
import { Button } from "@/components/ui/Button";
import { useRead } from "@/lib/spoosh";
import { formatDuration } from "@/lib/movie-recap";

function timestamp(seconds: number) {
  const centiseconds = Math.round(seconds * 100);
  return `${formatDuration(Math.floor(centiseconds / 100))}.${String(centiseconds % 100).padStart(2, "0")}`;
}

export function MovieRecapFreezeReport({ projectId, episodeId, videoUrl, videoSection, advance }: {
  projectId: string;
  episodeId?: string;
  videoUrl: string;
  videoSection: RefObject<HTMLDivElement | null>;
  advance: boolean;
}) {
  const { data, loading } = useRead(api => api("movie-recaps/:id/freeze-report").GET({ params: { id: projectId }, query: { episodeId, version: videoUrl } }), { staleTime: 0 });
  const report = data?.report;
  if (!report && (!advance || loading)) return null;

  function seek(seconds: number) {
    const video = videoSection.current?.querySelector("video");
    if (!video) return;
    const apply = () => { video.currentTime = seconds; void video.play().catch(() => undefined); };
    if (video.readyState) apply();
    else video.addEventListener("loadedmetadata", apply, { once: true });
    video.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  return <section className="min-w-0 w-full rounded-xl border border-line bg-panel p-3 space-y-2 lg:w-[360px] lg:shrink-0 xl:w-[420px]">
    <div className="flex items-center gap-2">
      <Snowflake size={16} className="text-accent" />
      <h3 className="text-sm font-semibold">Advance freeze frames{report ? ` (${report.freezes.length})` : ""}</h3>
    </div>
    {report?.source === "reconstructed" && <p className="text-xs text-fg-3">Reconstructed from the matching render cache.</p>}
    {!report ? <p className="text-xs text-fg-3">No saved freeze report for this export. New Advance renders include the report.</p> : !report.freezes.length ? <p className="text-xs text-fg-3">No freeze frames were applied in this export.</p> : <div className="max-h-80 space-y-1.5 overflow-y-auto pr-1 lg:max-h-[360px]">
      {report.freezes.map(freeze => {
        const narrative = freeze.beats.map(beat => `#${beat.number} ${beat.text}`).join(" ");
        return <div key={freeze.shot} className="flex min-w-0 items-start gap-2 rounded-lg border border-line bg-panel-2 p-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-xs font-semibold tabular-nums">{timestamp(freeze.startS)} – {timestamp(freeze.endS)}</span>
              <span className="rounded-md bg-accent-dim px-1.5 py-0.5 text-xs font-medium text-accent tabular-nums">{(freeze.endS - freeze.startS).toFixed(2)}s</span>
            </div>
            <p title={narrative} className="line-clamp-2 text-xs leading-relaxed text-fg-2">{narrative}</p>
          </div>
          <Button variant="ghost" size="sm" className="!h-8 !w-8 !p-0 shrink-0" aria-label={`Play freeze at ${timestamp(freeze.startS)}`} title="Play moment" onClick={() => seek(freeze.startS)}><Play size={15} /></Button>
        </div>;
      })}
    </div>}
  </section>;
}
