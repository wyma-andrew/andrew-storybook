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

  return <section className="mt-5 rounded-xl border border-line bg-panel p-4 space-y-3">
    <div className="flex items-center gap-2">
      <Snowflake size={16} className="text-accent" />
      <h3 className="text-sm font-semibold">Advance freeze frames{report ? ` (${report.freezes.length})` : ""}</h3>
    </div>
    {report?.source === "reconstructed" && <p className="text-xs text-fg-3">Reconstructed from the matching render cache.</p>}
    {!report ? <p className="text-xs text-fg-3">No saved freeze report for this export. New Advance renders include the report.</p> : !report.freezes.length ? <p className="text-xs text-fg-3">No freeze frames were applied in this export.</p> : <div className="max-h-[420px] space-y-2 overflow-y-auto">
      {report.freezes.map(freeze => <div key={freeze.shot} className="rounded-lg border border-line bg-panel-2 p-3 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="text-sm font-medium tabular-nums">{timestamp(freeze.startS)} – {timestamp(freeze.endS)} <span className="text-xs text-fg-3">· {(freeze.endS - freeze.startS).toFixed(2)}s freeze</span></div>
          <Button variant="ghost" size="sm" onClick={() => seek(freeze.startS)}><Play size={14} /> Play moment</Button>
        </div>
        {freeze.beats.map(beat => <p key={beat.number} className="text-sm text-fg-2"><span className="text-xs text-fg-3">#{beat.number} </span>{beat.text}</p>)}
      </div>)}
    </div>}
  </section>;
}
