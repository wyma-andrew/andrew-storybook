"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, AudioLines, Clock, Copy, FileText, Gauge, Loader2, MoreHorizontal, Pause, Play, RefreshCw, Square, Trash2, Undo2, X } from "lucide-react";
import { ConfirmDialog, Dialog, Menu, MenuItem, MenuTrigger, Textarea, toast } from "@geckoui/geckoui";
import { Button, LoadingButton } from "@/components/ui/Button";
import type { RecapV2Project } from "@/lib/api/types";
import type { RecapV2SceneTimingPlan } from "@/lib/recap-v2-scene-plan";
import { RECAP_V2_MAX_NARRATION_LINE_CHARS, RECAP_V2_NARRATION_PRELOAD_BEATS } from "@/lib/constants/recap-v2";
import { formatDuration } from "@/lib/recap-v2";
import { apiClient } from "@/lib/spoosh";
import { audioUrlFromBase64 } from "@/lib/tts/audio-url";
import { resolveMovieRecapVoice } from "@/lib/tts/voices";

function showTimingDetails({
  narrationS,
  unmeasured,
  ready,
  plan,
  measured,
}: {
  narrationS: number;
  unmeasured: number;
  ready: boolean;
  plan: RecapV2SceneTimingPlan | null;
  measured: boolean;
}) {
  Dialog.show({
    className: "!max-w-2xl",
    content: ({ dismiss }) => (
      <div className="space-y-4 text-sm">
        <div>
          <h2 className="text-base font-semibold">Timing details</h2>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-fg-2 tabular-nums">
            <span>
              <span className="font-medium text-fg">{formatHms(narrationS)}</span> of narration{unmeasured > 0 ? " so far" : ""}
            </span>
            {ready ? <span className="font-medium text-ok">Narration timeline ready</span> : <span className="text-fg-3">Some beats need Re Build</span>}
          </div>
        </div>
        {plan ? (
          <div className="rounded-lg border border-line bg-panel-2 p-3 text-xs">
            <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-fg-2 tabular-nums">
              <span className="font-medium text-fg">Scene timing plan</span>
              <span>{plan.groups.length} scene groups</span>
              <span>Narration {plan.narrationS.toFixed(2)}s</span>
              <span>Final {plan.finalS.toFixed(2)}s</span>
              <span>Video {plan.videoSpeed.toFixed(2)}x</span>
              <span className={measured ? "text-ok" : "text-fg-3"}>{measured ? "Measured narration" : "Estimated narration"}</span>
            </div>
            <div className="max-h-96 space-y-1.5 overflow-y-auto">
              {plan.groups.map((group) => (
                <div key={group.index} className="grid grid-cols-[auto_1fr_auto] items-center gap-2 text-fg-2">
                  <span className="font-medium text-fg">Scene {group.index + 1}</span>
                  <span>
                    Beat {group.beatIndices.map((index) => index + 1).join(", ")} · source {formatDuration(group.sourceStartS)}–{formatDuration(group.sourceEndS)}
                  </span>
                  <span className="tabular-nums">
                    {group.videoSpeed.toFixed(2)}x · {group.freezeS > 0.01 ? `freeze ${group.freezeS.toFixed(2)}s` : `trim ${group.trimS.toFixed(2)}s`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <p className="text-xs text-fg-3">The scene timing plan is still loading.</p>
        )}
        <div className="flex justify-end">
          <Button onClick={dismiss}>Close</Button>
        </div>
      </div>
    ),
  });
}

function formatHms(seconds: number) {
  const total = Math.round(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  return [hours && `${hours}h`, (hours || minutes) && `${minutes}m`, `${secs}s`].filter(Boolean).join(" ");
}
import { RecapV2RenderProgress } from "./RecapV2RenderProgress";

/**
 * The narration timeline, measured once and cached per beat. Editing and
 * rebuilding a line replaces only that beat plus the combined narration master;
 * it never moves the selected scenes or rebuilds unrelated beats.
 */
export function RecapV2Script({
  project,
  episodeId,
  busyMessage,
  onBuild,
  onRevoice,
  onDelete,
  onSave,
  onRebuildAll,
  rebuildingAll,
  onStopBeat,
  stoppingRebuild,
  onStopRebuild,
  onCancel,
  onDirtyChange,
  onApplyBeats,
  applyingBeats,
  building,
  checking,
  savingBeats,
  cancelling,
}: {
  project: RecapV2Project;
  /** Set when `project.renderScript` is that episode's beats. */
  episodeId?: string;
  /** Another script holds the project's one script run. */
  busyMessage?: string | null;
  onBuild: () => void;
  onRevoice: () => void;
  onDelete: () => Promise<void>;
  /** Rebuilds audio and timing from the current saved beats without reading the Transcript story. */
  /** Rebuilds this beat's audio and the combined narration master. */
  onSave: (index: number, text: string) => void;
  /** Rebuilds every listed beat with one narration master update per batch. */
  onRebuildAll: (edits: { index: number; text: string }[]) => void;
  rebuildingAll: boolean;
  /** Stops this beat's Re Build, queued or running; its saved line is kept. */
  onStopBeat: (index: number) => void;
  stoppingRebuild: boolean;
  /** Aborts the batch in flight and skips the rest. */
  onStopRebuild: () => void;
  onCancel: () => void;
  /** How many beats have unsaved edits, so the wizard can guard leaving the step. */
  onDirtyChange: (count: number) => void;
  /** Writes several beats back at once; resolves with how many actually changed. */
  onApplyBeats: (edits: { index: number; text: string }[]) => Promise<number>;
  applyingBeats: boolean;
  building: boolean;
  /** Beats being re-spoken right now. */
  checking: ReadonlySet<number>;
  savingBeats: ReadonlySet<number>;
  cancelling: boolean;
}) {
  const script = project.renderScript ?? [];
  const serverTexts = script.map((beat) => beat.text);
  const [texts, setTexts] = useState(serverTexts);
  // Reconciled against the server line by line, not wholesale. Saving one beat
  // returns the WHOLE script, so replacing the draft with it would throw away
  // every other beat the user had started editing — and a beat is saved one at a
  // time precisely so the others can be left alone. A line the server changed
  // wins (that is the save, or a fresh script run); a line it did not keeps
  // whatever is in the box.
  //
  // Done during render rather than in an effect: an effect would paint the stale
  // draft once before replacing it.
  const [lastServer, setLastServer] = useState(serverTexts);
  if (lastServer.length !== serverTexts.length || lastServer.some((text, i) => text !== serverTexts[i])) {
    setTexts(serverTexts.map((text, i) => (text === lastServer[i] ? (texts[i] ?? text) : text)));
    setLastServer(serverTexts);
  }

  const running = project.scriptStatus === "running";
  const busy = running || project.renderStatus === "running" || Boolean(busyMessage);
  const stale = script.filter((beat) => beat.audioStale).length;
  const failedBeats = script.flatMap((beat, index) => (beat.voiceError ? [index] : []));
  const builtVoiceIds = [...new Set(script.map((beat) => beat.voiceId).filter((id): id is string => Boolean(id)))];
  const builtVoiceName = builtVoiceIds.length === 1 ? resolveMovieRecapVoice(builtVoiceIds[0]).name : null;
  const voiceName = resolveMovieRecapVoice(project.voiceProfileId).name;
  const voiceChanged = builtVoiceIds.length > 1 || (builtVoiceIds.length === 1 && builtVoiceIds[0] !== project.voiceProfileId);
  const totalAudioS = script.reduce((total, beat) => total + (beat.audioS ?? 0), 0);
  // A beat with no measurement is not a beat that fits. A script left by an
  // older render has none at all, and reading `beatOverrunS` alone made the
  // summary claim every line fitted when not one had been spoken.
  const unmeasured = script.filter((beat) => typeof beat.audioS !== "number").length;
  const dirtyCount = texts.reduce((total, text, index) => total + (text !== serverTexts[index] ? 1 : 0), 0);
  const dirty = dirtyCount > 0;
  // Reported up rather than lifted: the drafts belong to this component, and the
  // wizard only needs to know whether leaving the step would lose any.
  // The SAVED lines that no longer match what the script run first wrote. Offered
  // as one button because a paste changes many beats at once, and undoing it beat
  // by beat is not undoing it.
  const rebuildable = script.flatMap((beat, index) => {
    const text = texts[index]?.trim() ?? "";
    return text && text.length <= RECAP_V2_MAX_NARRATION_LINE_CHARS && (text !== beat.text || beat.audioStale) ? [{ index, text }] : [];
  });
  const restorableAll = script
    .map((beat, index) => ({ index, text: beat.originalText ?? "" }))
    .filter((entry) => entry.text && entry.text !== script[entry.index].text);

  useEffect(() => {
    onDirtyChange(dirtyCount);
  }, [dirtyCount, onDirtyChange]);

  useEffect(() => () => onDirtyChange(0), [onDirtyChange]);

  const audioRef = useRef<HTMLAudioElement>(null);
  const previewUrls = useRef(new Map<string, string>());
  const previewPromises = useRef(new Map<string, Promise<string | null>>());
  const autoPlay = useRef(false);
  const playingBeatRef = useRef<number | null>(null);
  const [playingBeat, setPlayingBeat] = useState<number | null>(null);
  const [activeBeat, setActiveBeat] = useState<number | null>(null);
  const beatRefs = useRef(new Map<number, HTMLDivElement>());
  const [previewingBeat, setPreviewingBeat] = useState<number | null>(null);
  const [scenePlan, setScenePlan] = useState<RecapV2SceneTimingPlan | null>(null);
  const [scenePlanMeasured, setScenePlanMeasured] = useState(true);
  const autoPlanKey = useRef<string | null>(null);
  const scriptSignature = script.map((beat) => `${beat.text}:${beat.audioS ?? ""}:${beat.audioStale ? "stale" : ""}`).join("\u0001");
  const previousScriptSignature = useRef(scriptSignature);

  useEffect(() => {
    if (previousScriptSignature.current !== scriptSignature) {
      previousScriptSignature.current = scriptSignature;
      setScenePlan(null);
    }
  }, [scriptSignature]);

  const hasFailedBanner = failedBeats.length > 0 && !running;
  useEffect(() => {
    const urls = previewUrls.current;
    const promises = previewPromises.current;
    return () => {
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
      promises.clear();
    };
  }, []);

  function previewKey(index: number) {
    const beat = script[index];
    return beat ? `${project.voiceProfileId}:${episodeId ?? ""}:${index}:${beat.text}` : null;
  }

  async function loadBeatPreview(index: number, reportError: boolean) {
    const key = previewKey(index);
    if (!key || texts[index] !== serverTexts[index] || script[index]?.audioStale) return null;
    const cached = previewUrls.current.get(key);
    if (cached) return cached;
    const pending = previewPromises.current.get(key);
    if (pending) return pending;

    const request = (async () => {
      const result = await apiClient("recap-v2-projects/:id/script/beat/preview").POST({
        params: { id: project.id },
        body: { index, episodeId },
      });
      if (result.error || !result.data) {
        if (reportError) toast.error(result.error?.error ?? "Could not prepare that beat preview.");
        return null;
      }
      const src = audioUrlFromBase64(result.data.audioBase64, result.data.contentType);
      previewUrls.current.set(key, src);
      return src;
    })().finally(() => previewPromises.current.delete(key));
    previewPromises.current.set(key, request);
    return request;
  }

  function prefetchFollowingBeats(index: number) {
    const next = Array.from({ length: RECAP_V2_NARRATION_PRELOAD_BEATS }, (_, offset) => index + offset + 1)
      .filter(
        (candidate) =>
          candidate < script.length && texts[candidate] === serverTexts[candidate] && !script[candidate]?.audioStale
      );
    void Promise.allSettled(next.map((candidate) => loadBeatPreview(candidate, false)));
  }

  async function playBeatPreview(index: number) {
    const audio = audioRef.current;
    if (!audio) return false;
    setPreviewingBeat(index);
    const src = await loadBeatPreview(index, true);
    setPreviewingBeat(null);
    if (!src) return false;

    audio.pause();
    audio.src = src;
    try {
      await audio.play();
      playingBeatRef.current = index;
      setPlayingBeat(index);
      setActiveBeat(index);
      prefetchFollowingBeats(index);
      return true;
    } catch {
      playingBeatRef.current = null;
      setPlayingBeat(null);
      setActiveBeat(null);
      toast.error("That beat preview could not be played.");
      return false;
    }
  }

  async function toggleBeatPreview(index: number) {
    const audio = audioRef.current;
    if (!audio) return;
    if (playingBeat === index && !audio.paused) {
      autoPlay.current = false;
      audio.pause();
      playingBeatRef.current = null;
      setPlayingBeat(null);
      return;
    }
    autoPlay.current = true;
    if (activeBeat === index && audio.paused && audio.currentTime > 0 && !audio.ended) {
      try {
        await audio.play();
        playingBeatRef.current = index;
        setPlayingBeat(index);
        return;
      } catch {}
    }
    if (!(await playBeatPreview(index))) autoPlay.current = false;
  }

  useEffect(() => {
    if (playingBeat === null) return;
    beatRefs.current.get(playingBeat)?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [playingBeat]);

  async function continueToNextBeat() {
    const finished = playingBeatRef.current;
    playingBeatRef.current = null;
    setPlayingBeat(null);
    if (!autoPlay.current || finished === null) return;
    const next = finished + 1;
    if (next >= script.length || texts[next] !== serverTexts[next] || script[next]?.audioStale) {
      autoPlay.current = false;
      setActiveBeat(null);
      return;
    }
    if (!(await playBeatPreview(next))) autoPlay.current = false;
  }

  useEffect(() => {
    if (!script.length) return;
    const key = `${project.id}:${episodeId ?? ""}:${scriptSignature}`;
    if (autoPlanKey.current === key) return;
    autoPlanKey.current = key;
    void apiClient("recap-v2-projects/:id/script/scene-plan")
      .POST({ params: { id: project.id }, body: { episodeId } })
      .then((result) => {
        if (!result.error && result.data) {
          setScenePlan(result.data.plan);
          setScenePlanMeasured(result.data.measured);
        }
      });
  }, [project.id, episodeId, script.length, scriptSignature]);

  return (
    <>
      <audio ref={audioRef} className="hidden" onEnded={() => void continueToNextBeat()} />
      <div className="mt-4 rounded-xl border border-line bg-panel-2 p-4">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
          <div className="flex items-center gap-2">
            <FileText size={16} className="text-fg-3" />
            <span className="text-sm font-medium">Narration script</span>
            {script.length > 0 && <span className="text-xs text-fg-3">{script.length} beats</span>}
            {unmeasured < script.length && (
              <span
                className="inline-flex items-center gap-1 rounded-full border border-accent/40 bg-accent-dim px-2 py-0.5 text-xs font-medium tabular-nums text-accent"
                title={unmeasured > 0 ? "Narration length so far; some beats are not spoken yet" : "Total narration length"}
              >
                <Clock size={12} />
                {formatHms(totalAudioS)}
                {unmeasured > 0 && <span className="font-normal opacity-70">so far</span>}
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {rebuildingAll ? (
              <LoadingButton variant="danger" loading={stoppingRebuild} loadingText="Stopping…" onClick={onStopRebuild}>
                <Square size={14} /> Stop
              </LoadingButton>
            ) : rebuildable.length > 1 && (
              <Button variant="primary" disabled={busy || savingBeats.size > 0} onClick={() => onRebuildAll(rebuildable)}>
                <RefreshCw size={14} /> Re Build {rebuildable.length} beats
              </Button>
            )}
            {restorableAll.length > 0 && (
              <LoadingButton loading={applyingBeats} disabled={busy || savingBeats.size > 0} onClick={() => void onApplyBeats(restorableAll)}>
                <Undo2 size={14} /> Restore {restorableAll.length} original
                {restorableAll.length === 1 ? "" : "s"}
              </LoadingButton>
            )}
            {script.length > 0 && (
              <Menu menuClassName="min-w-[220px] p-0" placement="bottom-end">
                <MenuTrigger>
                  {({ toggleMenu }) => (
                    <Button
                      className="!h-8 !w-8 !px-0"
                      disabled={busy || building || savingBeats.size > 0}
                      onClick={toggleMenu}
                    >
                      <MoreHorizontal size={16} />
                    </Button>
                  )}
                </MenuTrigger>
                <MenuItem
                  onClick={() =>
                    showTimingDetails({
                      narrationS: totalAudioS,
                      unmeasured,
                      ready: unmeasured === 0 && failedBeats.length === 0,
                      plan: scenePlan,
                      measured: scenePlanMeasured,
                    })
                  }
                >
                  <span className="flex items-center gap-2"><Gauge size={14} /> Timing details</span>
                </MenuItem>
                <MenuItem disabled={busy || savingBeats.size > 0} onClick={() => confirmRevoice(onRevoice, resolveMovieRecapVoice(project.voiceProfileId).name)}>
                  <span className="flex items-center gap-2"><AudioLines size={14} /> Re-voice with {resolveMovieRecapVoice(project.voiceProfileId).name}</span>
                </MenuItem>
                <MenuItem
                  disabled={busy || savingBeats.size > 0 || !project.transcriptStory?.trim()}
                  onClick={() => confirmResync(onBuild, dirtyCount)}
                >
                  <span className="text-danger">Resync with Main Script</span>
                </MenuItem>
                <MenuItem disabled={busy || savingBeats.size > 0} onClick={() => confirmDeleteScript(onDelete, Boolean(episodeId))}>
                  <span className="flex items-center gap-2 text-danger"><Trash2 size={14} /> Delete script</span>
                </MenuItem>
              </Menu>
            )}
          </div>
        </div>

        {busyMessage && (
          <div className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-panel p-3 text-sm text-fg-2">
            <Loader2 size={15} className="shrink-0 animate-spin text-fg-3" />
            {busyMessage}
          </div>
        )}
        {voiceChanged && !running && (
          <div className="mb-4 flex flex-wrap items-center gap-3 rounded-lg border border-line bg-panel p-3">
            <AlertTriangle size={16} className="shrink-0 text-warn" />
            <span className="min-w-0 flex-1 text-sm text-fg-2">
              {builtVoiceName ? `This script was built with ${builtVoiceName}.` : "This script mixes voices."} Re-voice it to use {voiceName}.
            </span>
            <Button disabled={busy || savingBeats.size > 0} onClick={() => confirmRevoice(onRevoice, voiceName)}>
              <AudioLines size={14} /> Re-voice
            </Button>
          </div>
        )}
        {running && (
          <div className="mb-4 rounded-lg border border-line bg-panel p-3">
            <RecapV2RenderProgress project={project} phase="script" />
          </div>
        )}
        {hasFailedBanner && (
          // Negative top cancels RecapV2Wizard's scroll-container padding, which
          // would otherwise leave a gap above the stuck banner.
          <div className="sticky -top-5 z-10 mb-4 flex flex-wrap items-center gap-2 rounded-lg border border-danger-border bg-danger-bg px-3 py-2 shadow-lg md:-top-8">
            <span
              className="flex items-center gap-2 text-sm text-danger"
              title="These beats could not be voiced and are silent. Fix each line and Re Build it before rendering."
            >
              <AlertTriangle size={16} className="shrink-0" />
              {failedBeats.length} silent
            </span>
            {failedBeats.map((index) => (
              <Button
                key={index}
                className="!h-7 !px-2 text-xs"
                disabled={savingBeats.has(index)}
                onClick={() => beatRefs.current.get(index)?.scrollIntoView({ behavior: "smooth", block: "center" })}
              >
                {savingBeats.has(index) && <Loader2 size={12} className="animate-spin" />}
                Beat {index + 1}
              </Button>
            ))}
          </div>
        )}
        {project.scriptStatus === "failed" && project.scriptError && (
          <p className="mb-4 text-sm text-danger">{project.scriptError}</p>
        )}

        {script.length > 0 && (unmeasured > 0 || failedBeats.length > 0 || stale > 0 || dirty) && (
          <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg border border-line bg-panel px-3 py-2.5 text-xs">
            {unmeasured > 0 && (
              <span className="flex items-center gap-1 font-medium text-fg-2 tabular-nums">
                <AlertTriangle size={12} /> {unmeasured} beat
                {unmeasured === 1 ? "" : "s"} never spoken — rebuild {unmeasured === 1 ? "it" : "them"}
              </span>
            )}
            {failedBeats.length > 0 && <span className="font-medium text-danger">{failedBeats.length} silent</span>}
            {stale > 0 && <span className="text-fg-3">{stale} need rebuilding</span>}
            {dirty && (
              <span className="ml-auto text-fg-3">
                Re Build {dirtyCount} edited beat
                {dirtyCount === 1 ? "" : "s"} first
              </span>
            )}
          </div>
        )}

        {script.length > 0 && (
          <div className="space-y-3">
            {script.map((beat, index) => {
              const changed = texts[index] !== serverTexts[index];
              // Offered against the BOX, so it disappears the moment the original
              // is back in it — whether that came from this button or by hand.
              const restorable = Boolean(beat.originalText) && texts[index] !== beat.originalText;
              const length = (texts[index] ?? "").trim().length;
              const tooLong = length > RECAP_V2_MAX_NARRATION_LINE_CHARS;
              const timing = scenePlan?.groups.find((group) => group.firstBeatIndex === index);
              return (
                <div
                  key={index}
                  ref={(element) => {
                    if (element) beatRefs.current.set(index, element);
                    else beatRefs.current.delete(index);
                  }}
                  className={`rounded-lg border bg-panel p-3 ${beat.voiceError ? "border-danger-border" : activeBeat === index ? "border-ok" : "border-line"}`}
                >
                  <div className="mb-2 flex flex-wrap items-center gap-2 text-xs text-fg-3">
                    <span className="font-medium text-fg-2">Beat {index + 1}</span>
                    <span>{formatDuration(beat.shots[0]?.sourceStartS ?? 0)}</span>
                    <span>
                      · {beat.shots.length} shot
                      {beat.shots.length === 1 ? "" : "s"}
                    </span>
                    <span className="tabular-nums">
                      {typeof beat.audioS === "number" && `· ${beat.audioS.toFixed(1)}s narration`}
                    </span>
                    <Button
                      className="!h-7 !w-7 !px-0"
                      disabled={busy || savingBeats.has(index) || changed || Boolean(beat.audioStale) || previewingBeat !== null}
                      aria-label={playingBeat === index ? `Pause beat ${index + 1}` : `Play beat ${index + 1} at configured speed`}
                      title={changed || beat.audioStale ? "Re Build this beat before previewing it" : "Play at configured narration speed"}
                      onClick={() => void toggleBeatPreview(index)}
                    >
                      {previewingBeat === index ? (
                        <Loader2 size={13} className="animate-spin" />
                      ) : playingBeat === index ? (
                        <Pause size={13} />
                      ) : (
                        <Play size={13} />
                      )}
                    </Button>
                    {beat.audioStale && !changed && !beat.voiceError && <span className="text-fg-2">· audio needs rebuilding</span>}
                    {changed && !savingBeats.has(index) && <span className="text-fg-2">· edited, unsaved</span>}
                    {timing?.warning && !changed && !beat.audioStale && (
                      <span className={`inline-flex items-center gap-1 ${timing.warning === "warning" ? "text-warn" : "text-fg-3"}`} title="Consider shortening the narration line or choosing a different timestamp.">
                        {timing.warning === "warning" && <AlertTriangle size={12} />}
                        {timing.warning === "warning" ? "Warning" : "Hint"}: {timing.videoSpeed.toFixed(2)}x{timing.freezeS > 0.01 ? ` · hold ${timing.freezeS.toFixed(1)}s` : ""}
                      </span>
                    )}
                  </div>
                  {beat.voiceError && !savingBeats.has(index) && (
                    <p className="mb-2 flex items-start gap-1.5 text-xs text-danger">
                      <AlertTriangle size={12} className="mt-0.5 shrink-0" />
                      <span>No audio: {beat.voiceError} ({beat.text.length} characters)</span>
                    </p>
                  )}
                  <Textarea
                    rows={2}
                    value={texts[index] ?? ""}
                    disabled={busy || savingBeats.has(index)}
                    onChange={(event) => setTexts(texts.map((text, i) => (i === index ? event.target.value : text)))}
                  />
                  <p className={`mt-1 text-right text-xs tabular-nums ${tooLong ? "text-danger" : "text-fg-3"}`}>
                    {length}/{RECAP_V2_MAX_NARRATION_LINE_CHARS} characters{tooLong ? " · too long for the voice, shorten it before Re Build" : ""}
                  </p>
                  {(changed || restorable || beat.audioStale) && (
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      {changed && !savingBeats.has(index) && (
                        <Button
                          disabled={savingBeats.has(index)}
                          onClick={() =>
                            setTexts(texts.map((text, i) => (i === index ? serverTexts[index] : text)))
                          }
                        >
                          <X size={14} /> Cancel
                        </Button>
                      )}
                      {restorable && !savingBeats.has(index) && (
                        // Puts the original back in the BOX, not in the row: the
                        // restore is reviewed and then saved like any other edit,
                        // so it costs nothing until it is wanted.
                        <Button
                          disabled={savingBeats.has(index)}
                          onClick={() => setTexts(texts.map((text, i) => (i === index ? beat.originalText! : text)))}
                        >
                          <Undo2 size={14} /> Restore original
                        </Button>
                      )}
                      {(changed || beat.audioStale) && (
                        <LoadingButton
                          variant="primary"
                          loading={savingBeats.has(index)}
                          loadingText={checking.has(index) ? "Rebuilding…" : "Queued…"}
                          disabled={busy || !texts[index]?.trim() || tooLong || savingBeats.has(index)}
                          onClick={() => onSave(index, texts[index])}
                        >
                          <RefreshCw size={14} /> Re Build this beat
                        </LoadingButton>
                      )}
                      {savingBeats.has(index) && !rebuildingAll && (
                        <Button onClick={() => onStopBeat(index)}>
                          <Square size={14} /> Stop
                        </Button>
                      )}
                      {!savingBeats.has(index) && tooLong && (
                        <Button onClick={() => void copyShortenPrompt(texts[index] ?? "")}>
                          <Copy size={14} aria-hidden="true" /> Copy shorten prompt
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {script.length === 0 && !busyMessage && (
            <LoadingButton
              variant="primary"
              loading={building}
              disabled={busy || !project.transcriptStory?.trim()}
              onClick={onBuild}
            >
              Build script
            </LoadingButton>
          )}
          {running && (
            <LoadingButton variant="danger" loading={cancelling} onClick={onCancel}>
              Cancel
            </LoadingButton>
          )}
          {dirty && <span className="text-xs text-fg-3">Save every edited beat before rendering.</span>}
          {!dirty && stale > 0 && (
            <span className="text-xs text-fg-3">
              Re Build {stale} beat{stale === 1 ? "" : "s"} to refresh their audio and timing.
            </span>
          )}
        </div>
      </div>
    </>
  );
}

// Rebuilding goes back to the Transcript step's text, so every beat edited here
// is lost. Normal work — rebuilding one line — reads the beats below
// and never touches the transcript, which is why only this one asks.
// Target sits under the hard cap because models overshoot a character budget.
function buildShortenPrompt(text: string) {
  return `Rewrite this Burmese movie-recap narration line so it is at most 500 characters (the hard limit is ${RECAP_V2_MAX_NARRATION_LINE_CHARS}; it is ${text.length} now).

RULES
1. Keep every event, name, and the order they happen in. Drop repetition, filler, and side detail.
2. Keep the same storytelling tone and spoken Burmese style.
3. At most 6 clauses separated by "၊". End with "။".
4. Output one line only: the rewritten narration. No timestamp, no quotes, no explanation.

LINE
${text}`;
}

async function copyShortenPrompt(text: string) {
  try {
    await navigator.clipboard.writeText(buildShortenPrompt(text));
    toast.success("Shorten prompt copied.");
  } catch {
    toast.error("Could not copy the shorten prompt.");
  }
}

function confirmRevoice(run: () => void, voiceName: string) {
  ConfirmDialog.show({
    title: `Re-voice with ${voiceName}?`,
    content: `Every beat keeps its text and footage; only the narration is spoken again with ${voiceName} and the timings are measured again. Use this after changing the voice.`,
    confirmButtonLabel: "Re-voice",
    cancelButtonLabel: "Cancel",
    onConfirm: ({ dismiss }) => {
      dismiss();
      run();
    },
  });
}

function confirmDeleteScript(run: () => Promise<void>, episode: boolean) {
  ConfirmDialog.show({
    title: "Delete script",
    content:
      `This deletes every beat${episode ? " of this episode" : ""}, its edits and its narration audio. ` +
      "The Transcript, the source video and rendered videos stay. Build again to make a new script.",
    confirmButtonLabel: "Delete",
    cancelButtonLabel: "Cancel",
    onConfirm: run,
  });
}

function confirmResync(run: () => void, dirtyCount: number) {
  ConfirmDialog.show({
    title: "Resync with Main Script",
    content:
      "This rebuilds every beat from the Burmese story at the Transcript step: scenes are detected again, the story is divided again, and every line is spoken again. Every beat here is replaced by what the transcript says." +
      // Named and counted, because this is the one button still enabled while
      // beats are unsaved — the others wait for the edits, so it is the one that
      // gets clicked by someone trying to make progress.
      (dirtyCount > 0
        ? ` ${dirtyCount} beat${dirtyCount === 1 ? " has" : "s have"} unsaved edits right now, and those go too.`
        : ""),
    confirmButtonLabel: "Resync",
    cancelButtonLabel: "Cancel",
    // Swallowed on purpose: handing the promise to ConfirmDialog holds the
    // dialog open for the whole run, over the progress it should be showing.
    onConfirm: () => {
      run();
    },
  });
}
