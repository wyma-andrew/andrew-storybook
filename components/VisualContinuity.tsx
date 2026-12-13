"use client";
import { useRef, useState, type ReactNode } from "react";
import { Input, Switch } from "@geckoui/geckoui";
import { Activity, ArrowRight, CheckCircle2, Clock3, Download, TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";
import type { ContinuityReport } from "@/lib/visual-continuity-types";

function timestamp(ms: number) {
  return new Date(ms).toISOString().slice(11, 23);
}

function downloadReport(report: ContinuityReport, runId: string) {
  const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `visual-continuity-${runId}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function VisualContinuity({ variant, projectId, episodeId, videoUrl, children }: {
  variant: "v1" | "v2"; projectId: string; episodeId?: string; videoUrl: string | null; children: ReactNode;
}) {
  const root = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState("");
  const params = { variant, id: projectId };
  const query = { episode: episodeId ?? "", version: videoUrl ?? "" };
  const { data, error } = useRead(api => api("visual-continuity/:variant/:id").GET({ params, query }), { pollingInterval: ({ data }) => data?.run && ["queued", "running"].includes(data.run.status) ? 10000 : false });
  const start = useWrite(api => api("visual-continuity/:variant/:id").POST());
  const save = useWrite(api => api("visual-continuity/:variant/:id").PATCH());
  const run = data?.run;
  const busy = run?.status === "queued" || run?.status === "running";
  const report = run?.report;
  async function settings(auto: boolean) {
    await save.trigger({ params, query, body: { auto_analysis: auto, warning_seconds: Number(duration || data?.warning_seconds || 4.5) } });
  }
  function seek(ms: number) {
    const video = root.current?.querySelector("video");
    if (!video) return;
    const apply = () => { video.currentTime = ms / 1000; };
    if (video.readyState) apply();
    else video.addEventListener("loadedmetadata", apply, { once: true });
  }
  return <div ref={root}>
    {children}
    <section className="mt-5 min-w-0 overflow-hidden rounded-xl border border-line bg-panel">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line p-4 sm:p-5">
        <div className="flex min-w-0 items-start gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel-3 text-accent"><Activity size={18} /></span>
          <div>
            <h3 className="text-sm font-semibold text-fg">Visual continuity</h3>
            <p className="mt-1 text-xs text-fg-3">Review extended camera views in this video</p>
          </div>
        </div>
        {videoUrl && <Button size="sm" variant="primary" disabled={busy || start.loading || save.loading || !data} onClick={() => void start.trigger({ params, query, body: {} })}>
          {run?.status === "failed" ? "Retry analysis" : report ? "Analyze again" : "Analyze Visual Continuity"}
        </Button>}
      </div>
      <div className="flex flex-wrap items-center gap-x-8 gap-y-4 px-4 py-4 sm:px-5">
        <label className="flex items-center gap-3 text-sm text-fg-2">
          <Switch checked={data?.auto_analysis ?? false} disabled={!data || save.loading} onChange={value => void settings(value)} />
          Auto analysis after rendering
        </label>
        <label className="flex items-center gap-3 text-sm text-fg-2">
          Warning duration
          <Input className="!w-24" type="number" min="0.001" max="3600" step="0.1" value={duration || String(data?.warning_seconds ?? 4.5)} onChange={event => setDuration(event.target.value)} onBlur={() => void settings(data?.auto_analysis ?? false)} />
          <span className="text-xs text-fg-3">seconds</span>
        </label>
      </div>
      {run && <div className="flex items-center gap-2 border-t border-line px-4 py-3 text-xs text-fg-2 sm:px-5" role="status">
        {run.status === "done" ? <CheckCircle2 size={14} className="text-accent" /> : <Clock3 size={14} />}
        <span>{run.status === "done" ? "Analysis complete" : run.stage}{run.progress !== null && busy ? ` · ${Math.round(run.progress * 100)}%` : busy ? " · Processing…" : ""}</span>
      </div>}
      {(error || start.error || save.error || run?.error) && <p role="alert" className="text-sm text-danger">{run?.error || error?.error || start.error?.error || save.error?.error}</p>}
      {report && <div className="min-w-0 border-t border-line px-4 py-4 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h4 className="text-sm font-semibold text-fg">Analysis report</h4>
            <span className="text-xs text-fg-3">Warning duration {run?.warning_seconds} s</span>
          </div>
          {run?.status === "done" && (
            <Button type="button" size="sm" onClick={() => downloadReport(report, run.id)}>
              <Download size={15} aria-hidden />
              Download report
            </Button>
          )}
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {[
            ["Warnings", String(report.summary.warning_count)],
            ["Longest view", `${(report.summary.longest_continuity_ms / 1000).toFixed(3)} s`],
            ["Segments", String(report.summary.continuity_segment_count)],
            ["Video duration", timestamp(report.summary.video_duration_ms)],
          ].map(([label, value]) => <div key={label} className="min-w-0 rounded-lg border border-line bg-panel-2 px-3 py-2.5">
            <p className="text-xs text-fg-3">{label}</p>
            <p className="mt-1 truncate text-sm font-semibold tabular-nums text-fg">{value}</p>
          </div>)}
        </div>
        {report.warnings.length > 0 && <div className="mt-5 min-w-0">
          <div className="mb-2 flex items-center justify-between gap-3">
            <h4 className="flex items-center gap-2 text-sm font-medium text-fg"><TriangleAlert size={15} className="text-accent" /> Warnings</h4>
            <span className="text-xs text-fg-3">Select a time to jump to the video</span>
          </div>
          <div className="flex max-w-full gap-2 overflow-x-auto pb-2 [scrollbar-color:var(--gecko-ui-scrollbar-thumb)_transparent] [scrollbar-width:thin]" aria-label="Visual continuity warnings">
          {report.warnings.map(warning => <Button
            key={warning.start_ms}
            variant="secondary"
            className="!h-auto shrink-0 !flex-col !items-start !gap-2 !px-3 !py-3 text-left"
            onClick={() => seek(warning.start_ms)}
          >
            <span className="flex items-center gap-2 whitespace-nowrap font-medium tabular-nums">{timestamp(warning.start_ms)} <ArrowRight size={13} className="text-fg-3" /> {timestamp(warning.end_ms)}</span>
            <span className="whitespace-nowrap text-xs text-fg-3">{(warning.duration_ms / 1000).toFixed(3)} s · Extended visual continuity</span>
          </Button>)}
          </div>
        </div>}
      </div>}
    </section>
  </div>;
}
