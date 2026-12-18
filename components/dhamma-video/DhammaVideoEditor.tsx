"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { Input, Select, SelectOption, Textarea, useFilePicker } from "@geckoui/geckoui";
import { Copy, Download, ExternalLink, ImagePlus, RefreshCw, Sparkles, Upload } from "lucide-react";
import { showTranscriptImport } from "@/components/TranscriptImportDialog";
import { Button, LinkButton, LoadingButton } from "@/components/ui/Button";
import { YOUTUBE_TRANSCRIPT_SOURCE } from "@/lib/constants/transcript-sources";
import { copyText } from "@/lib/copy";
import { cleanDhammaTranscript, DHAMMA_PROMPT_LIMIT, DHAMMA_TRANSCRIPT_LIMIT, validSceneTimes, type DhammaScene } from "@/lib/dhamma-video";
import { exportDhammaVideo, prepareDhammaImage } from "@/lib/dhamma-video-export";
import { buildDhammaImagePrompt } from "@/lib/dhamma-video-prompt";
import { formatBytes, formatDuration } from "@/lib/movie-recap";
import { useWrite } from "@/lib/spoosh";
import { readTranslateVideo } from "@/lib/translate-upload";
import { listVisualStyles } from "@/lib/visual-styles";
import { useDhammaPlan } from "./DhammaCliPanel";
import { DhammaPreview } from "./DhammaPreview";

type Scene = DhammaScene & { image?: Blob; imageUrl?: string };
type Source = { file: File; url: string; durationS: number };
const styles = listVisualStyles();

function errorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback;
}

export function DhammaVideoEditor() {
  const [source, setSource] = useState<Source | null>(null);
  const [transcript, setTranscript] = useState("");
  const [styleId, setStyleId] = useState("sacred-historical-drama");
  const [scenes, setScenes] = useState<Scene[]>([]);
  const [error, setError] = useState("");
  const [sourceError, setSourceError] = useState("");
  const [imageIndex, setImageIndex] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  const [outputUrl, setOutputUrl] = useState("");
  const sourceVideo = useRef<HTMLVideoElement>(null);
  const illustrationVideo = useRef<HTMLVideoElement>(null);
  const replacementIndex = useRef(0);
  const exportAbort = useRef<AbortController | null>(null);
  const urls = useRef(new Set<string>());
  const { buildPlan: requestPlan, planning } = useDhammaPlan();
  const { trigger: generate } = useWrite((api) => api("dhamma-video/image").POST());

  useEffect(() => {
    const activeUrls = urls.current;
    return () => {
      exportAbort.current?.abort();
      activeUrls.forEach((url) => URL.revokeObjectURL(url));
      activeUrls.clear();
    };
  }, []);

  function makeUrl(blob: Blob) {
    const url = URL.createObjectURL(blob);
    urls.current.add(url);
    return url;
  }

  function releaseUrl(url?: string) {
    if (url && urls.current.delete(url)) URL.revokeObjectURL(url);
  }

  function clearOutput() {
    releaseUrl(outputUrl);
    setOutputUrl("");
  }

  function setImage(index: number, image: Blob) {
    releaseUrl(scenes[index].imageUrl);
    const imageUrl = makeUrl(image);
    setScenes((current) => current.map((scene, i) => i === index ? { ...scene, image, imageUrl } : scene));
    clearOutput();
  }

  const { dropzoneRef, dragging, loading: openingSource, openFilePicker: openSourcePicker } = useFilePicker<HTMLDivElement>({
    accept: "video/*",
    onChange: async (_selection, files) => {
      files.forEach((file) => URL.revokeObjectURL(file.preview));
      const file = files[0];
      if (!file || planning) return;
      setSourceError("");
      try {
        const { duration } = await readTranslateVideo(file);
        releaseUrl(source?.url);
        scenes.forEach((scene) => releaseUrl(scene.imageUrl));
        setSource({ file, url: makeUrl(file), durationS: duration });
        setScenes([]);
        clearOutput();
        setError("");
      } catch (error) {
        setSourceError(errorMessage(error, "Could not open the source video."));
      }
    },
  });

  const imagePicker = useFilePicker<HTMLDivElement>({
    accept: "image/*",
    onChange: async (_selection, files) => {
      const file = files[0];
      if (!file) return;
      URL.revokeObjectURL(file.preview);
      const index = replacementIndex.current;
      setError("");
      try {
        setImage(index, await prepareDhammaImage(file));
      } catch {
        setError("Could not open the replacement image.");
      }
    },
  });

  const busy = openingSource || imagePicker.loading || planning || exporting || imageIndex !== null;
  const timingValid = source ? validSceneTimes(scenes, source.durationS) : false;
  const missingImages = scenes.filter((scene) => !scene.image).length;
  const canExport = timingValid && missingImages === 0;

  async function buildPlan() {
    if (!source) return;
    setError("");
    const result = await requestPlan({ transcript, durationS: source.durationS });
    if (!result.scenes) {
      setError(result.error);
      return;
    }
    scenes.forEach((scene) => releaseUrl(scene.imageUrl));
    setScenes(result.scenes);
    clearOutput();
  }

  async function generateImages(indices: number[]) {
    setError("");
    try {
      for (const index of indices) {
        setImageIndex(index);
        const result = await generate({ body: { prompt: scenes[index].prompt, styleId }, invalidate: false });
        if (!result.data) throw Error(result.error?.error ?? "Could not generate the image.");
        const bytes = Uint8Array.from(atob(result.data.pngBase64), (character) => character.charCodeAt(0));
        setImage(index, await prepareDhammaImage(new Blob([bytes], { type: "image/png" })));
      }
    } catch (error) {
      setError(errorMessage(error, "Could not generate the image."));
    } finally {
      setImageIndex(null);
    }
  }

  async function exportVideo() {
    if (!source || !canExport) return;
    const controller = new AbortController();
    exportAbort.current = controller;
    setExporting(true);
    setError("");
    try {
      const frames = scenes.flatMap(({ startS, image }) => image ? [{ startS, image }] : []);
      const output = await exportDhammaVideo(source.file, source.durationS, frames, controller.signal);
      clearOutput();
      setOutputUrl(makeUrl(output));
    } catch (error) {
      if (!controller.signal.aborted) setError(errorMessage(error, "Could not export the video."));
    } finally {
      exportAbort.current = null;
      setExporting(false);
    }
  }

  function editScene(index: number, patch: Partial<DhammaScene>) {
    setScenes((current) => current.map((scene, i) => i === index ? { ...scene, ...patch } : scene));
    if (patch.startS !== undefined) clearOutput();
  }

  return (
    <div className="space-y-6">
      <section aria-labelledby="dhamma-source-title" className="space-y-3">
        <h2 id="dhamma-source-title" className="text-lg font-semibold">Source video</h2>
        {source ? (
          <>
            <div className="overflow-hidden rounded-xl border border-line bg-sunken">
              <video ref={sourceVideo} aria-label="Source video preview" src={source.url} controls playsInline preload="metadata" className="max-h-[520px] w-full bg-sunken" onPlay={() => illustrationVideo.current?.pause()} />
            </div>
            <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-line bg-panel-2 p-4">
              <dl className="grid min-w-0 flex-1 grid-cols-2 gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-6">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  <dt className="text-xs text-fg-3">Filename</dt>
                  <dd className="mt-1 truncate text-sm" title={source.file.name}>{source.file.name}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">File size</dt>
                  <dd className="mt-1 text-sm">{formatBytes(source.file.size)}</dd>
                </div>
                <div>
                  <dt className="text-xs text-fg-3">Duration</dt>
                  <dd className="mt-1 text-sm">{formatDuration(source.durationS)}</dd>
                </div>
              </dl>
              <LoadingButton className="shrink-0" loading={openingSource} loadingText="Opening video…" disabled={busy} onClick={() => openSourcePicker({ multiple: false })}>
                <RefreshCw size={15} /> Replace video
              </LoadingButton>
            </div>
          </>
        ) : (
          <div ref={dropzoneRef} className={`flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed p-6 text-center sm:min-h-[300px] sm:p-8 ${dragging ? "border-accent bg-accent-dim" : "border-line-2 bg-panel-2"}`}>
            <Upload size={30} className="mb-3 text-fg-3" />
            <p className="mb-1 font-medium">Drop a playable video here</p>
            <p className="mb-5 text-sm text-fg-3">The browser must be able to preview the selected file.</p>
            <LoadingButton variant="primary" loading={openingSource} loadingText="Opening video…" disabled={busy} onClick={() => openSourcePicker({ multiple: false })}>Choose video</LoadingButton>
          </div>
        )}
        {sourceError && <p role="alert" className="text-sm text-danger">{sourceError}</p>}
      </section>

      <section className="space-y-4 rounded-xl border border-line bg-panel-2 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label htmlFor="dhamma-transcript" className="text-sm font-medium">Transcript</label>
          <div className="flex flex-wrap items-center gap-2">
            <LinkButton href={YOUTUBE_TRANSCRIPT_SOURCE.href} target="_blank" rel="noreferrer" variant="ghost">
              {YOUTUBE_TRANSCRIPT_SOURCE.label} <ExternalLink size={14} />
            </LinkButton>
            <Button disabled={busy} onClick={() => showTranscriptImport({
              title: "Import transcript",
              description: "Choose a .txt transcript. Timestamps are optional.",
              onImport: (raw) => {
                const text = cleanDhammaTranscript(raw).trim();
                if (!text) return "The transcript file is empty.";
                if (text.length > DHAMMA_TRANSCRIPT_LIMIT) return `The transcript must be ${
                  DHAMMA_TRANSCRIPT_LIMIT.toLocaleString("en-US")
                } characters or fewer.`;
                setTranscript(text);
              },
            })}>Import .txt</Button>
          </div>
        </div>
        <Textarea
          id="dhamma-transcript"
          className="w-full"
          rows={12}
          placeholder="Paste the transcript here. Include timestamps when available."
          value={transcript}
          maxLength={DHAMMA_TRANSCRIPT_LIMIT}
          disabled={busy}
          onChange={(event) => setTranscript(event.target.value)}
          onPaste={(event) => {
            const pasted = event.clipboardData.getData("text/plain");
            const text = cleanDhammaTranscript(pasted);
            if (text === pasted) return;
            event.preventDefault();
            const target = event.currentTarget;
            const { selectionStart, selectionEnd, value } = target;
            const available = DHAMMA_TRANSCRIPT_LIMIT - value.length + selectionEnd - selectionStart;
            if (!text || available <= 0) return;
            target.setRangeText(text.slice(0, available), selectionStart, selectionEnd, "end");
            setTranscript(target.value);
          }}
        />
        <LoadingButton variant="primary" loading={planning} disabled={busy || !source || !transcript.trim()} onClick={() => void buildPlan()}>
          <Sparkles size={16} /> {scenes.length ? "Rebuild visual plan" : "Build visual plan"}
        </LoadingButton>
      </section>

      {error && <p role="alert" className="rounded-lg border border-danger-border px-3 py-2 text-sm text-danger">{error}</p>}

      {source && scenes.length > 0 && (
        <div className="grid gap-6 lg:grid-cols-2">
          <section className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="mr-auto font-medium">Visual plan</h2>
              <Select aria-label="Visual style" value={styleId} onChange={setStyleId} disabled={busy}>
                {styles.map(({ id, name }) => <SelectOption key={id} value={id} label={name} />)}
              </Select>
              <Button disabled={busy || missingImages === 0 || scenes.some((scene) => !scene.image && !scene.prompt.trim())} onClick={() => void generateImages(scenes.flatMap((scene, index) => scene.image ? [] : [index]))}>
                Generate missing images ({missingImages})
              </Button>
            </div>
            {!timingValid && <p className="text-sm text-danger">Start times must increase and stay inside the source video.</p>}
            {scenes.map((scene, index) => (
              <article key={index} className="space-y-3 rounded-xl border border-line bg-panel-2 p-4">
                <div className="flex flex-wrap items-center gap-3">
                  <h3 className="mr-auto text-sm font-medium">Scene {index + 1}</h3>
                  <label htmlFor={`dhamma-start-${index}`} className="text-xs text-fg-2">Start (seconds)</label>
                  <Input id={`dhamma-start-${index}`} className="w-24" type="number" step="0.001" min={0} value={Number.isFinite(scene.startS) ? scene.startS : ""} disabled={busy || index === 0} onChange={(event) => editScene(index, { startS: event.target.valueAsNumber })} />
                </div>
                {scene.imageUrl && <div className="relative aspect-video overflow-hidden rounded-lg"><Image src={scene.imageUrl} alt={`Scene ${index + 1} illustration`} fill unoptimized className="object-cover" /></div>}
                <Textarea aria-label={`Scene ${index + 1} image prompt`} rows={3} maxLength={DHAMMA_PROMPT_LIMIT} value={scene.prompt} disabled={busy} onChange={(event) => editScene(index, { prompt: event.target.value })} />
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" disabled={!scene.prompt.trim()} onClick={() => void copyText(buildDhammaImagePrompt(scene.prompt, styleId))}>
                    <Copy size={14} aria-hidden="true" /> Copy prompt
                  </Button>
                  <LoadingButton size="sm" loading={imageIndex === index} disabled={busy || !scene.prompt.trim()} onClick={() => void generateImages([index])}>
                    <Sparkles size={14} /> {scene.image ? "Regenerate" : "Generate image"}
                  </LoadingButton>
                  <Button size="sm" disabled={busy} onClick={() => { replacementIndex.current = index; imagePicker.openFilePicker({ multiple: false }); }}>
                    <ImagePlus size={14} /> {scene.image ? "Replace image" : "Choose image"}
                  </Button>
                </div>
              </article>
            ))}
          </section>
          <div className="space-y-4 self-start rounded-xl border border-line bg-panel-2 p-4 lg:sticky lg:top-0">
            <DhammaPreview key={source.url} video={illustrationVideo} source={source.url} durationS={source.durationS} scenes={scenes} onPlay={() => sourceVideo.current?.pause()} onError={setError} />
            <div className="flex flex-wrap gap-2">
              <LoadingButton variant="primary" loading={exporting} disabled={busy || !canExport} onClick={() => void exportVideo()}>Export MP4</LoadingButton>
              {exporting && <Button onClick={() => exportAbort.current?.abort()}>Cancel export</Button>}
              {outputUrl && <LinkButton href={outputUrl} prefetch={false} download={`${source.file.name.replace(/\.[^.]+$/, "")}-dhamma.mp4`}><Download size={16} /> Download MP4</LinkButton>}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
