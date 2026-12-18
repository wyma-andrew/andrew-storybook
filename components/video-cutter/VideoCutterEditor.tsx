"use client";

import { useEffect, useRef, useState } from "react";
import { Noto_Sans_Myanmar } from "next/font/google";
import { ChevronLeft, Download, FolderOpen, Loader2, LocateFixed, Pause, Play, Scissors, Trash2, X } from "lucide-react";
import { ConfirmDialog, Input, Select, SelectOption, Switch, toast } from "@geckoui/geckoui";
import { OverlayHandle } from "@/components/splitter/OverlayHandle";
import { MOVIE_RECAP_SUBTITLE_LINE_EM, MOVIE_RECAP_SUBTITLE_PRESETS } from "@/lib/constants/movie-recap";
import { Button, LinkButton } from "@/components/ui/Button";
import { TranslateTimeline } from "@/components/translate/TranslateTimeline";
import { Body, TopBar, Wrap } from "@/components/ui/Layout";
import { formatBytes } from "@/lib/movie-recap";
import { apiClient, useRead as serverRead, useWrite as serverWrite } from "@/lib/spoosh";
import { isLocalCutterId, localCutterClient, localCutterHooks } from "@/lib/spoosh-local-cutter";
import { formatCueTime, formatTimecode, frameIndex, frameTime, nearestFrameRate, parseCueTime } from "@/lib/translate";
import { CUTTER_STALE_JOB_MS, type CutterPatch, type CutterProject } from "@/lib/video-cutter";

const textFont = Noto_Sans_Myanmar({ subsets: ["myanmar"], weight: ["700"] });
const TEXT_SIZES = [2, 3, 4, 5, 6, 8, 10];
const OPACITIES = [0.3, 0.5, 0.7, 0.85, 1];

function formatLength(seconds: number) {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor(seconds / 60) % 60;
  const rest = (seconds % 60).toFixed(1);
  return [hours ? `${hours} hr` : "", hours || minutes ? `${minutes} min` : "", `${rest} s`].filter(Boolean).join(" ");
}

export function VideoCutterEditor({ projectId }: { projectId: string }) {
  const local = isLocalCutterId(projectId);
  // projectId never changes for a mounted editor, so the hook set is stable across renders.
  const { useRead, useWrite } = (local ? localCutterHooks : { useRead: serverRead, useWrite: serverWrite }) as { useRead: typeof serverRead; useWrite: typeof serverWrite };
  const { trigger: relinkRequest, loading: relinking } = localCutterHooks.useWrite((api) => api("cutter-projects/:id/relink").POST());
  const { data, error } = useRead((api) => api("cutter-projects/:id").GET({ params: { id: projectId } }));
  const { trigger: poll } = useRead((api) => api("cutter-projects/:id").GET({ params: { id: projectId } }), { enabled: false });
  const { trigger: pollProgress } = useRead((api) => api("cutter-projects/:id/progress").GET({ params: { id: projectId } }), { enabled: false });
  const { trigger: patch, loading: saving } = useWrite((api) => api("cutter-projects/:id").PATCH());
  const { trigger: cutRequest } = useWrite((api) => api("cutter-projects/:id/cut").POST());
  const { trigger: removeOutput } = useWrite((api) => api("cutter-projects/:id/output").DELETE());
  const { trigger: cancelRequest } = useWrite((api) => api("cutter-projects/:id/cancel").POST());
  const [server, setServer] = useState<CutterProject | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [startText, setStartText] = useState<string | null>(null);
  const [endText, setEndText] = useState<string | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [fps, setFps] = useState(30);
  const [fpsMeasured, setFpsMeasured] = useState(false);
  const [textEdits, setTextEdits] = useState<CutterPatch>({});
  const [videoSize, setVideoSize] = useState<{ width: number; height: number } | null>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const rangeRef = useRef<{ start: number; end: number } | null>(null);
  const [frameHeight, setFrameHeight] = useState(0);

  const base = server ?? data ?? null;
  const project = base ? { ...base, ...textEdits } : null;
  const running = project?.jobStatus === "running";
  const sourceUrl = project?.sourceUrl ?? null;
  const duration = project?.sourceDurationSeconds ?? 0;
  const start = startText ?? formatCueTime(project?.cutStart ?? 0);
  const end = endText ?? formatCueTime(project?.cutEnd ?? duration);

  useEffect(() => {
    if (!running) return;
    const interval = window.setInterval(async () => {
      const { data: progress } = await pollProgress({ force: true });
      if (!progress) return;
      if (progress.jobStatus !== "running") {
        const result = await poll({ force: true });
        if (result.data) setServer(result.data);
        return;
      }
      if (Date.now() - Date.parse(progress.updatedAt) >= CUTTER_STALE_JOB_MS) window.clearInterval(interval);
      setServer((current) => {
        const latest = current ?? data ?? null;
        return latest?.jobStatus === "running" ? { ...latest, ...progress } : current;
      });
    }, 3000);
    return () => window.clearInterval(interval);
  }, [running, data, poll, pollProgress]);

  useEffect(() => {
    const element = frameRef.current;
    if (!element) return;
    const update = () => setFrameHeight(element.clientHeight);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [videoSize]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !sourceUrl || !("requestVideoFrameCallback" in video)) return;
    let first: { frames: number; time: number } | null = null;
    let last = 0;
    let handle = 0;
    const onFrame: VideoFrameRequestCallback = (_now, frame) => {
      if (!first || frame.mediaTime < last || frame.mediaTime - last > 0.25) first = { frames: frame.presentedFrames, time: frame.mediaTime };
      last = frame.mediaTime;
      if (frame.mediaTime - first.time >= 2) {
        setFps(nearestFrameRate((frame.presentedFrames - first.frames) / (frame.mediaTime - first.time)));
        setFpsMeasured(true);
        return;
      }
      handle = video.requestVideoFrameCallback(onFrame);
    };
    handle = video.requestVideoFrameCallback(onFrame);
    return () => video.cancelVideoFrameCallback(handle);
  }, [sourceUrl]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=dialog], [role=slider]")) return;
      const video = videoRef.current;
      if (!video) return;
      event.preventDefault();
      const frames = (event.key === "ArrowLeft" ? -1 : 1) * (event.shiftKey ? Math.round(fps) : 1);
      const seconds = Math.min(duration, frameTime(frameIndex(video.currentTime, fps) + frames, fps));
      video.pause();
      video.currentTime = seconds;
      setCurrentTime(seconds);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [fps, duration]);

  useEffect(() => {
    const from = parseCueTime(startText ?? formatCueTime(project?.cutStart ?? 0));
    const to = parseCueTime(endText ?? formatCueTime(project?.cutEnd ?? duration));
    rangeRef.current = !Number.isNaN(from) && !Number.isNaN(to) && to > from ? { start: from, end: to } : null;
  }, [startText, endText, project?.cutStart, project?.cutEnd, duration]);

  // timeupdate fires a few times a second, which would overshoot the end.
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    const tick = () => {
      const video = videoRef.current;
      const range = rangeRef.current;
      if (video && range && video.currentTime >= range.end) {
        video.pause();
        video.currentTime = range.end;
        setCurrentTime(range.end);
        return;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [playing]);

  if (error) return <Body><Wrap><p className="text-danger">{error.error}</p></Wrap></Body>;
  if (!project) return <Body><Wrap><p className="text-fg-3">Loading project…</p></Wrap></Body>;

  const rangeStart = parseCueTime(start);
  const rangeEnd = parseCueTime(end);
  const rangeValid = !Number.isNaN(rangeStart) && !Number.isNaN(rangeEnd) && rangeEnd > rangeStart;
  const uploaded = project.sourceUploadStatus === "ready" && sourceUrl;

  async function relink() {
    const result = await relinkRequest({ params: { id: projectId } });
    if (result.data) { setServer(result.data); setStartText(null); setEndText(null); }
    else if (result.error?.error !== "Cancelled.") toast.error(result.error?.error ?? "Could not relink the video.");
  }

  function markFromPlayhead(which: "start" | "end") {
    const at = videoRef.current?.currentTime ?? currentTime;
    if (which === "start") setStartText(formatCueTime(at));
    else setEndText(formatCueTime(at));
  }

  function togglePlay() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      const range = rangeRef.current;
      if (range && (video.currentTime < range.start - 0.05 || video.currentTime >= range.end - 0.05)) {
        video.currentTime = range.start;
        setCurrentTime(range.start);
      }
      void video.play().catch(() => setPlaying(false));
    }
    else video.pause();
  }

  function seekTo(seconds: number) {
    if (videoRef.current) videoRef.current.currentTime = seconds;
    setCurrentTime(seconds);
  }

  async function retimeRange(_index: number, from: number, to: number) {
    setStartText(formatCueTime(from));
    setEndText(formatCueTime(to));
    return true;
  }

  async function cut() {
    if (!rangeValid) {
      toast.error(Number.isNaN(rangeStart) || Number.isNaN(rangeEnd) ? "Use times like 1:30.00 or 1:02:30.50." : "End must be after start.");
      return;
    }
    const saved = await patch({ params: { id: projectId }, body: { cutStart: rangeStart, cutEnd: rangeEnd, ...textEdits } });
    if (!saved.data) { toast.error(saved.error?.error ?? "Could not save."); return; }
    setServer({ ...saved.data, jobStatus: "running", jobStage: null, jobProgress: 0, jobError: null });
    setStartText(null);
    setEndText(null);
    setTextEdits({});
    const result = await cutRequest({ params: { id: projectId } });
    if (result.data) {
      setServer(result.data);
      toast.success("Cut ready.");
      await download();
    } else {
      if (result.error?.error === "Cancelled.") toast.info("Cancelled.");
      else toast.error(result.error?.error ?? "The cut failed.");
      const latest = await poll({ force: true });
      if (latest.data) setServer(latest.data);
    }
  }

  function confirmDeleteCut() {
    ConfirmDialog.show({
      title: "Delete the last cut?",
      content: "The stored cut will be permanently deleted. The original video is not touched.",
      confirmButtonLabel: "Delete cut",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const result = await removeOutput({ params: { id: projectId } });
        if (result.data) { setServer(result.data); dismiss(); toast.success("Cut deleted."); }
        else toast.error(result.error?.error ?? "Could not delete the cut.");
      },
    });
  }

  async function cancel() {
    const result = await cancelRequest({ params: { id: projectId } });
    if (result.error) toast.error(result.error.error);
  }

  async function download() {
    const result = await (local ? localCutterClient : apiClient)("cutter-projects/:id/download").GET({ params: { id: projectId } });
    if (!result.data) { toast.error(result.error?.error ?? "Download unavailable."); return; }
    const anchor = document.createElement("a");
    anchor.href = result.data.url;
    anchor.click();
  }

  return <>
    <TopBar><LinkButton variant="ghost" href="/video-cutter"><ChevronLeft size={16} /> Video Cutter</LinkButton><span className="text-fg-3">/</span><span className="min-w-0 truncate font-medium">{project.name}</span></TopBar>
    {!uploaded ? <Body><Wrap>{local
      ? <div className="space-y-3"><p className="text-sm text-fg-3">Source file missing: {project.sourceFileName} was moved or deleted on this Mac.</p><Button variant="primary" disabled={relinking} onClick={() => void relink()}><FolderOpen size={16} /> Choose the video again</Button></div>
      : <p className="text-sm text-fg-3">The upload is not finished. Go back and create the project again to upload the video.</p>}</Wrap></Body> : <>
      <Body><Wrap wide>
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="min-w-0">
  <div
    ref={frameRef}
    className="relative mx-auto w-full overflow-hidden rounded-md bg-sunken"
    style={videoSize ? { aspectRatio: `${videoSize.width} / ${videoSize.height}`, maxWidth: `${Math.round(480 * videoSize.width / videoSize.height)}px` } : undefined}
  >
    <video
      ref={videoRef}
      src={sourceUrl}
      preload="metadata"
      playsInline
      className={`cursor-pointer ${videoSize ? "absolute inset-0 h-full w-full" : "max-h-[480px] w-full"}`}
      onClick={togglePlay}
      onPlay={() => setPlaying(true)}
      onPause={() => setPlaying(false)}
      onEnded={() => setPlaying(false)}
      onTimeUpdate={(event) => setCurrentTime(event.currentTarget.currentTime)}
      onLoadedMetadata={(event) => setVideoSize({ width: event.currentTarget.videoWidth, height: event.currentTarget.videoHeight })}
    />
    {project.textValue.trim() && videoSize && <OverlayHandle x={project.textX} y={project.textY} onMove={(x, y) => setTextEdits((current) => ({ ...current, textX: x, textY: y }))}>
      <div
        className={`whitespace-pre text-center ${textFont.className} ${project.textBox ? "rounded-lg bg-black/50 px-3 py-1" : ""}`}
        style={{
          fontSize: `${(frameHeight * project.textSize / 100).toFixed(2)}px`, lineHeight: MOVIE_RECAP_SUBTITLE_LINE_EM, color: "var(--color-video-subtitle)", opacity: project.textOpacity,
          WebkitTextStrokeWidth: project.textBox ? 0 : `${Math.max(1, frameHeight * project.textSize / 100 * 0.08).toFixed(2)}px`,
          WebkitTextStrokeColor: MOVIE_RECAP_SUBTITLE_PRESETS[0].outlineColor, paintOrder: "stroke fill",
        } as React.CSSProperties}
      >{project.textValue}</div>
    </OverlayHandle>}
  </div>
          </div>
          <aside className="space-y-4 lg:self-start">
            <section className="space-y-3 rounded-xl border border-line bg-panel p-3">
              <h2 className="text-sm font-semibold">Cut</h2>
              <div className="space-y-3">
                <div>
                  <div className="mb-1.5 text-xs font-medium text-fg-2">Start</div>
                  <div className="flex gap-2">
                    <Input value={start} onChange={(event) => setStartText(event.target.value)} className="tabular-nums" />
                    <Button className="inline-flex shrink-0 items-center gap-1.5" title="Set start to the playhead" onClick={() => markFromPlayhead("start")}><LocateFixed size={14} aria-hidden="true" />Playhead</Button>
                  </div>
                </div>
                <div>
                  <div className="mb-1.5 text-xs font-medium text-fg-2">End</div>
                  <div className="flex gap-2">
                    <Input value={end} onChange={(event) => setEndText(event.target.value)} className="tabular-nums" />
                    <Button className="inline-flex shrink-0 items-center gap-1.5" title="Set end to the playhead" onClick={() => markFromPlayhead("end")}><LocateFixed size={14} aria-hidden="true" />Playhead</Button>
                  </div>
                </div>
              </div>
              {project.jobStatus === "failed" && project.jobError && <p className="text-sm text-danger">{project.jobError}</p>}
            </section>
            <section className="space-y-3 rounded-xl border border-line bg-panel p-3">
                  <h2 className="text-sm font-semibold">Text</h2>
                  <div>
                    <div className="mb-1.5 text-xs font-medium text-fg-2">Text on the video (optional)</div>
                    <Input value={project.textValue} maxLength={300} placeholder="e.g. အပိုင်း ၂" onChange={(event) => setTextEdits((current) => ({ ...current, textValue: event.target.value }))} />
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-fg-2">Size</div>
                      <Select value={String(project.textSize)} onChange={(value) => setTextEdits((current) => ({ ...current, textSize: Number(value) }))}>
                        {TEXT_SIZES.map((size) => <SelectOption key={size} value={String(size)} label={`${size}%`} />)}
                      </Select>
                    </div>
                    <div>
                      <div className="mb-1.5 text-xs font-medium text-fg-2">Opacity</div>
                      <Select value={String(project.textOpacity)} onChange={(value) => setTextEdits((current) => ({ ...current, textOpacity: Number(value) }))}>
                        {OPACITIES.map((opacity) => <SelectOption key={opacity} value={String(opacity)} label={`${Math.round(opacity * 100)}%`} />)}
                      </Select>
                    </div>
                  </div>
                  {project.textValue.trim() && <>
                    <label className="flex items-center justify-between gap-3 text-sm">Dark box<Switch checked={project.textBox} onChange={(checked) => setTextEdits((current) => ({ ...current, textBox: checked }))} /></label>
                    <p className="text-xs text-fg-3">Drag the text on the video to place it. With text, the video is re-encoded: the start is frame-exact but the cut is no longer lossless.</p>
                  </>}
            </section>
          </aside>
        </div>
      </Wrap></Body>
      <div className="shrink-0 border-t border-line bg-panel px-4 pt-1 pb-3 md:px-6">
  <TranslateTimeline
    duration={duration}
    currentTime={currentTime}
    fps={fps}
    cues={rangeValid ? [{ start: rangeStart, end: rangeEnd, text: "Cut range" }] : []}
    activeIndex={rangeValid && currentTime >= rangeStart && currentTime < rangeEnd ? 0 : -1}
    editable={!running}
    rangeEdit
    onSeek={seekTo}
    onRetime={retimeRange}
    onEdit={() => undefined}
    toolbar={<>
      <Button className="!h-8 !w-8 shrink-0 !rounded-full !p-0" aria-label={playing ? "Pause" : "Play"} onClick={togglePlay}>
        {playing ? <Pause size={14} /> : <Play size={14} />}
      </Button>
      <span className="min-w-0 truncate font-mono text-xs tabular-nums text-fg-3" title={fpsMeasured ? `${fps} fps` : "Frame rate assumed 30 fps until the video plays"}>
        {formatTimecode(currentTime, fps)} / {formatTimecode(duration, fps)}
      </span>
      <span className="h-5 w-px shrink-0 bg-line-2" aria-hidden="true" />
      <span className="ml-auto" />
      {!running && project.outputUrl && <Button variant="secondary" className="inline-flex shrink-0 items-center gap-1.5" title={`${project.outputStart != null && project.outputEnd != null ? `${formatCueTime(project.outputStart)} – ${formatCueTime(project.outputEnd)} · ` : ""}${project.outputSizeBytes != null ? formatBytes(project.outputSizeBytes) : ""}`} onClick={() => void download()}><Download size={14} aria-hidden="true" />Last cut</Button>}
      {!running && project.outputUrl && <Button variant="danger" className="!h-9 !w-9 shrink-0 !p-0" aria-label="Delete the last cut" title="Delete the last cut" onClick={confirmDeleteCut}><Trash2 size={14} aria-hidden="true" /></Button>}
      {running && <Button variant="ghost" className="inline-flex shrink-0 items-center gap-1.5" onClick={() => void cancel()}><X size={14} aria-hidden="true" />Cancel</Button>}
      <Button variant="primary" disabled={!rangeValid || saving} className={`relative inline-flex min-w-[220px] shrink-0 items-center justify-center gap-2 overflow-hidden ${running ? "!cursor-default !border-accent/40 !bg-accent/20 !text-fg" : ""}`} onClick={() => { if (!running) void cut(); }}>
        {running && <span className={`absolute inset-y-0 left-0 bg-accent/70 transition-[width] duration-1000 ease-linear ${project.jobProgress == null ? "animate-pulse" : ""}`} style={{ width: `${Math.round((project.jobProgress ?? 0.85) * 100)}%` }} />}
        <span className="relative inline-flex items-center gap-2">
          {running ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Scissors size={15} aria-hidden="true" />}
          {running
            ? `${project.jobStage ?? "Starting"}${project.jobProgress != null ? ` · ${Math.round(project.jobProgress * 100)}%` : ""}`
            : <>Cut{rangeValid && <span className="font-semibold tabular-nums">· {formatLength(rangeEnd - rangeStart)}</span>}</>}
        </span>
      </Button>
    </>}
  />
      </div>
    </>}
  </>;
}
