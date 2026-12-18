"use client";

import { useState } from "react";
import { Select, SelectOption } from "@geckoui/geckoui";
import { Activity, Play } from "lucide-react";
import { LoadingButton } from "@/components/ui/Button";
import { apiClient, useRead } from "@/lib/spoosh";
import type { MovieRecapEpisode, MovieRecapNarrationSegment } from "@/lib/api/types";
import { formatDuration } from "@/lib/movie-recap";
import type { FreezeLabAnalysis, FreezeLabRecommendation, FreezeLabResult, FreezeLabScope } from "@/lib/freeze-frame-lab";

const beatSelectClass = "[&>div:first-child]:min-w-0 [&>div:first-child]:flex-nowrap [&>div:first-child]:overflow-hidden [&_[data-selected]]:block [&_[data-selected]]:min-w-0 [&_[data-selected]]:flex-1 [&_[data-selected]]:truncate";

type SavedAnalysis = { scope: FreezeLabScope; analysis: FreezeLabAnalysis };
type PreviewState = { status: "queued" } | { status: "rendering"; jobId: string } | { status: "done"; result: FreezeLabResult } | { status: "error"; error: string };

function readSavedAnalysis(key: string, beatCount: number): SavedAnalysis | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const saved: SavedAnalysis = JSON.parse(raw);
    const { scope, analysis } = saved;
    if (!Number.isInteger(scope.startBeat) || !Number.isInteger(scope.endBeat) || scope.startBeat < 1 || scope.endBeat < scope.startBeat || scope.endBeat > beatCount || ![2, 2.5, 3].includes(scope.duration)) return null;
    if (typeof analysis.analysisId !== "string" || !Array.isArray(analysis.recommendations) || !Array.isArray(analysis.continuities)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function FreezeFrameLab({ projectId, episode, beats }: { projectId: string; episode: MovieRecapEpisode | null; beats: MovieRecapNarrationSegment[] }) {
  const storageKey = `movie-recap:freeze-lab:v2:${projectId}:${episode?.id ?? "default"}`;
  const [saved] = useState(() => readSavedAnalysis(storageKey, beats.length));
  const [start, setStart] = useState(saved?.scope.startBeat ?? 1);
  const [end, setEnd] = useState(() => {
    if (saved) return saved.scope.endBeat;
    let seconds = 0;
    const beyond = beats.findIndex(beat => (seconds += beat.audioS ?? 0) > 60);
    return Math.max(1, beyond < 0 ? beats.length : beyond);
  });
  const [duration, setDuration] = useState(String(saved?.scope.duration ?? 2.5));
  const [analyzing, setAnalyzing] = useState(false);
  const [renderingAll, setRenderingAll] = useState(false);
  const [previews, setPreviews] = useState<Record<number, PreviewState>>({});
  const [analysis, setAnalysis] = useState<FreezeLabAnalysis | null>(saved?.analysis ?? null);
  const [error, setError] = useState("");
  const renderingCount = Object.values(previews).filter(preview => preview.status === "rendering").length;
  const queuedCount = Object.values(previews).filter(preview => preview.status === "queued").length;
  const loading = analyzing || renderingAll || renderingCount > 0;
  const pending = analysis?.recommendations.filter(item => previews[item.shot]?.status !== "done") ?? [];
  const selectedDuration = beats.slice(start - 1, end).reduce((sum, beat) => sum + (beat.audioS ?? 0), 0);
  const scope = { startBeat: start, endBeat: end, duration: Number(duration), episodeId: episode?.id };

  function resetAnalysis() {
    setAnalysis(null);
    setPreviews({});
    setError("");
  }

  async function analyze() {
    setAnalyzing(true);
    resetAnalysis();
    try {
      const response = await apiClient("movie-recaps/:id/freeze-lab/analyze").POST({ params: { id: projectId }, body: scope });
      if (response.data) {
        setAnalysis(response.data);
        try {
          const record: SavedAnalysis = { scope, analysis: response.data };
          window.localStorage.setItem(storageKey, JSON.stringify(record));
        } catch {
          // Analysis remains available in this session if browser storage is disabled or full.
        }
      } else setError(response.error?.error ?? "Analysis failed.");
    } catch {
      setError("Could not analyze the narrative.");
    } finally {
      setAnalyzing(false);
    }
  }

  async function render(recommendation: FreezeLabRecommendation) {
    if (!analysis || previews[recommendation.shot]?.status === "rendering") return;
    const shot = recommendation.shot;
    const jobId = crypto.randomUUID();
    setPreviews(current => ({ ...current, [shot]: { status: "rendering", jobId } }));
    try {
      const response = await apiClient("movie-recaps/:id/freeze-lab").POST({ params: { id: projectId }, body: { ...scope, shot, reason: recommendation.reason, analysisId: analysis.analysisId, jobId } });
      const next: PreviewState = response.data
        ? { status: "done", result: response.data }
        : { status: "error", error: response.error?.error ?? "Preview failed." };
      setPreviews(current => ({ ...current, [shot]: next }));
    } catch {
      setPreviews(current => ({ ...current, [shot]: { status: "error", error: "Could not render the preview." } }));
    }
  }

  async function renderAll() {
    if (loading || !pending.length) return;
    setRenderingAll(true);
    setPreviews(current => ({ ...current, ...Object.fromEntries(pending.map(item => [item.shot, { status: "queued" } as PreviewState])) }));
    let next = 0;
    async function worker() {
      while (next < pending.length) {
        const item = pending[next++];
        await render(item);
      }
    }
    try {
      await Promise.all(Array.from({ length: Math.min(3, pending.length) }, () => worker()));
    } finally {
      setRenderingAll(false);
    }
  }

  return <section className="mt-5 rounded-xl border border-line bg-panel-2 p-4 space-y-4">
    <div>
      <h3 className="text-sm font-medium">Freeze Frame Lab</h3>
      <p className="mt-1 text-xs text-fg-3">Detect continuous camera views and match them to narrative beats. Choose a detected moment for a 30-second A/B preview.</p>
    </div>
    <div className="grid gap-3 sm:grid-cols-3">
      <div className="min-w-0"><label className="mb-1 block text-xs text-fg-2">Start beat</label><Select className={beatSelectClass} value={String(start)} onChange={value => { const next = Number(value); setStart(next); setEnd(current => Math.max(current, next)); resetAnalysis(); }} disabled={loading}>{beats.map((beat, i) => <SelectOption key={i} value={String(i + 1)} label={`#${i + 1} ${beat.text}`} />)}</Select></div>
      <div className="min-w-0"><label className="mb-1 block text-xs text-fg-2">End beat</label><Select className={beatSelectClass} value={String(end)} onChange={value => { setEnd(Number(value)); resetAnalysis(); }} disabled={loading}>{beats.map((beat, i) => i + 1 >= start && <SelectOption key={i} value={String(i + 1)} label={`#${i + 1} ${beat.text}`} />)}</Select></div>
      <div><label className="mb-1 block text-xs text-fg-2">Max freeze duration</label><Select value={duration} onChange={value => { setDuration(value); resetAnalysis(); }} disabled={loading}>{["2", "2.5", "3"].map(value => <SelectOption key={value} value={value} label={`${value}s`} />)}</Select></div>
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <LoadingButton loading={analyzing} variant="primary" disabled={loading || !beats.length || selectedDuration <= 0} onClick={() => void analyze()}><Activity size={15} /> Analyze</LoadingButton>
      <span className="text-xs text-fg-3">{formatDuration(selectedDuration)} narrative</span>
    </div>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    {analysis && <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-medium">Continuous camera views ({analysis.continuities.length})</h4>
        <LoadingButton variant="primary" loading={renderingAll} disabled={loading || !pending.length} onClick={() => void renderAll()}><Play size={14} /> Render All Previews</LoadingButton>
      </div>
      <p className="text-xs text-fg-3">{analysis.detection === "saved-report" ? "Existing Visual Continuity report" : "Selected range · PySceneDetect"} · {analysis.recommendations.length} preview candidates</p>
      {!analysis.continuities.length && <p className="text-sm text-fg-3">No extended camera views were found in this narrative range.</p>}
      {(renderingCount > 0 || queuedCount > 0) && <p className="text-xs text-fg-3">Rendering {renderingCount} {renderingCount === 1 ? "preview" : "previews"}{queuedCount > 0 ? ` · ${queuedCount} queued` : ""}…</p>}
      {analysis.continuities.map(view => {
        const item = analysis.recommendations.find(item => item.shot === view.shot);
        const preview = item ? previews[item.shot] : undefined;
        return <div key={`${view.startS}-${view.endS}`} className="space-y-3 rounded-lg border border-line p-3">
          <div className="flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <p className="text-sm font-medium tabular-nums">{formatDuration(view.startS)} – {formatDuration(view.endS)} · {(view.endS - view.startS).toFixed(2)}s continuous view</p>
              {view.beats.map(beat => <p key={beat} className="text-sm text-fg-2"><span className="text-xs text-fg-3">#{beat} </span>{beats[beat - 1]?.text}</p>)}
              {item ? <p className="text-xs text-fg-3">Shot {item.shot} · {formatDuration(item.at)} · {item.holdS.toFixed(2)}s freeze</p> : <p className="text-xs text-fg-3">No eligible freeze slot inside this view.</p>}
            </div>
            {item && <LoadingButton loading={preview?.status === "rendering"} disabled={analyzing || preview?.status === "rendering" || preview?.status === "queued" || renderingAll} onClick={() => void render(item)}><Play size={14} /> {preview?.status === "queued" ? "Queued" : preview?.status === "done" ? "Render again" : "Preview this moment"}</LoadingButton>}
          </div>
          {preview?.status === "rendering" && <PreviewProgress key={preview.jobId} projectId={projectId} jobId={preview.jobId} />}
          {preview?.status === "error" && <p role="alert" className="text-sm text-danger">{preview.error}</p>}
          {preview?.status === "done" && <PreviewComparison result={preview.result} />}
        </div>;
      })}
    </div>}
  </section>;
}


function PreviewProgress({ projectId, jobId }: { projectId: string; jobId: string }) {
  const { data } = useRead(api => api("movie-recaps/:id/freeze-lab/progress/:jobId").GET({ params: { id: projectId, jobId } }), {
    pollingInterval: 1500,
    staleTime: 0,
  });
  const progress = data?.progress;
  const percent = progress?.total ? Math.round(progress.completed / progress.total * 100) : 0;
  const label = progress?.segment ? `Rendering segment ${progress.segment.current} / ${progress.segment.total}` : progress?.stage ?? "Preparing preview";
  return <div role="progressbar" aria-label="Preview render progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-valuetext={label}>
    <div className="mb-1 flex justify-between gap-2 text-xs text-fg-2"><span>{label}</span><span className="tabular-nums">{percent}%</span></div>
    <div className="h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${percent}%` }} /></div>
  </div>;
}

function PreviewComparison({ result }: { result: FreezeLabResult }) {
  return <>
    <div className="grid gap-4 sm:grid-cols-2">
      <div><p className="mb-2 text-sm font-medium">Before</p><video controls preload="metadata" src={result.beforeUrl} className="max-h-[65vh] w-full rounded-lg bg-panel" /></div>
      <div><p className="mb-2 text-sm font-medium">After</p><video controls preload="metadata" src={result.afterUrl} className="max-h-[65vh] w-full rounded-lg bg-panel" /></div>
    </div>
    <ul className="space-y-1 text-xs text-fg-2">{result.choices.map(choice => <li key={choice.shot}>Shot {choice.shot} · {choice.at.toFixed(2)}s · {choice.holdS.toFixed(2)}s freeze — {choice.reason}</li>)}</ul>
  </>;
}
