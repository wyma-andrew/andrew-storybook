"use client";

import { useCallback, useEffect, useEffectEvent, useMemo, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import { Check, ArrowLeft, CheckCircle2, CircleAlert, Download as DownloadIcon, ImageIcon, ChevronLeft, ChevronRight, ChevronDown, ChevronUp, Loader2, Pencil, Rotate3d, RefreshCw, Sparkles, Square, Copy as CopyIcon, Upload as UploadIcon } from "lucide-react";
import { ConfirmDialog, Dialog, Input, Textarea, Select, SelectOption, Switch, useFilePicker, toast } from "@geckoui/geckoui";
import { useQueue, useWrite } from "@/lib/spoosh";
import { PARALLEL_LOCATION_JOBS } from "@/lib/terminal-cli";
import { Button, MiniButton, LinkButton } from "@/components/ui/Button";
import { SectionHead } from "@/components/ui/SectionHead";
import { MobileNavButton } from "@/components/MobileNav";
import { ShotDiagnosis } from "@/components/visual-continuity/ShotDiagnosis";
import { ShotThumbnail } from "@/components/visual-continuity/ShotThumbnail";
import { NarrativeEditor } from "@/components/visual-continuity/NarrativeEditor";
import { showPlaceViewer } from "@/components/visual-continuity/PlaceViewer";
import { showRenameDialog } from "@/components/RenameDialog";
import { useDhammaPlan } from "@/components/dhamma-video/DhammaCliPanel";
import { productionFrom, workspaceFrom, PRODUCTION_STEPS, POSES, SHOT_TYPES, type ProductionStep, type ImageRef, type Production, type Shot, type Scene, type Version, type PropAsset } from "@/lib/production-3d/model";
import { wishText } from "@/lib/production-3d/camera-rules.js";
import { manualCamera } from "@/lib/production-3d/repair";
import { activeVersion, buildSource, missingCarryover, needsBuild } from "@/lib/production-3d/prop-associations";
import type { BlockingProject } from "@/lib/3d-blocking-project";
import { locationSheetPrompt, usesDesignSheet } from "@/lib/production-3d/design-sheet.js";
import { shotPrompt, characterPrompt, shotAttachments, keyObjectPrompt, missingCharacters, reviewReasons, referenceFileName, shotStatus, unreferencedCharacters } from "@/lib/production-3d/prompts.js";
import { periodOf } from "@/lib/production-3d/period-guide.js";
import { locationPhotoPrompt, placeCamera, placeFrameName, PHOTO_VIEWS } from "@/lib/production-3d/place-views.js";
import { renderShot } from "@/lib/production-3d/render.js";
import { semanticColorsForShot, semanticColorLegend } from "@/lib/production-3d/semantic-colors";
import { locationWarnings } from "@/lib/production-3d/space.js";
import { acceptable, observedIssues, shotReview } from "@/lib/production-3d/acceptance";
import { checks, mustFix, type Issue } from "@/lib/production-3d/review-issues";
import { createZip, type ZipEntry } from "@/lib/zip";
import { HELD_SHAPES, HOLDS, GRIPS } from "@/lib/production-3d/pose-contacts.js";
import { handConflicts, planWarnings } from "@/lib/production-3d/continuity.js";
import { resolveShot, sceneForShot, lightingForScene } from "@/lib/production-3d/shot.js";

const panel = "rounded-lg border border-line-2 bg-panel p-4 space-y-3";
const STATUS_COLOR: Record<string, string> = { "Needs review": "text-warn", "Final ready": "text-ok" };
type Run = (action: string, details?: Record<string, unknown>) => Promise<boolean>;
function copyPrompt(value: string) {
  void navigator.clipboard.writeText(value).then(() => toast.success("Prompt copied"), () => toast.error("Could not copy the prompt"));
}
function Copy({ value, label = "Copy prompt", prominent = false }: { value: string; label?: string; prominent?: boolean }) {
  return <Button variant={prominent ? "primary" : "secondary"} size={prominent ? "md" : "sm"} className={prominent ? "min-w-0 flex-1" : ""} disabled={!value} onClick={() => copyPrompt(value)}><CopyIcon size={13} /> {label}</Button>;
}
function CopyName({ name, label = "name" }: { name: string; label?: string }) {
  return <MiniButton ghost className="shrink-0 !h-auto !p-1" aria-label={`Copy ${name}`} title={`Copy ${label}`} onClick={() => void navigator.clipboard.writeText(name).then(() => toast.success(`Copied ${name}`), () => toast.error(`Could not copy ${label}`))}><CopyIcon size={13} /></MiniButton>;
}
function CardTitle({ name }: { name: string }) {
  return <div className="flex items-start gap-1"><h3 className="min-w-0 break-words font-semibold">{name}</h3><CopyName name={fileName(name)} label="file name" /></div>;
}
function viewPrompt(prompt: string, shotName: string) {
  Dialog.show({
    className: "w-[90vw] !max-w-2xl",
    content: ({ dismiss }) => <div className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Final image prompt</h2>
        <p className="mt-1 text-sm text-fg-2">{shotName}</p>
      </div>
      <p className="max-h-[60vh] overflow-y-auto whitespace-pre-wrap break-words rounded-md border border-line bg-sunken p-3 text-xs leading-relaxed text-fg-2">{prompt}</p>
      <div className="flex justify-end gap-2">
        <Button onClick={dismiss}>Close</Button>
        <Button variant="primary" onClick={() => copyPrompt(prompt)}><CopyIcon size={13} /> Copy prompt</Button>
      </div>
    </div>,
  });
}
function base64Bytes(value: string) {
  return Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
}
function fileName(value: string) {
  return referenceFileName(value);
}
function startDownload(url: string, name: string) {
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
}
function downloadZip(entries: ZipEntry[], name: string) {
  const url = URL.createObjectURL(new Blob([createZip(entries)], { type: "application/zip" }));
  startDownload(url, name);
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

function Download({ png, name }: { png: string; name: string }) {
  return <MiniButton ghost disabled={!png} aria-label="Download 3D preview" title="Download 3D preview" onClick={() => startDownload(png, name)}><DownloadIcon size={14} /></MiniButton>;
}

async function jpeg(file: File) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale); canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext("2d");
  if (!context) throw Error("Could not read image.");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

function Upload({ label, disabled, onUpload, area = false }: { label: string; disabled: boolean; onUpload: (image: string) => Promise<unknown>; area?: boolean }) {
  const [error, setError] = useState("");
  const uploading = useRef(false);
  const { dropzoneRef, dragging, loading, openFilePicker } = useFilePicker<HTMLDivElement>({
    accept: "image/*",
    onError: error => setError(error.message),
    onChange: async (_files, files) => {
      files.forEach(({ preview }) => URL.revokeObjectURL(preview));
      if (disabled || uploading.current || !files.length) return;
      if (files.length > 1) { setError("Drop one image at a time."); return; }
      uploading.current = true;
      setError("");
      try {
        const result = await onUpload(await jpeg(files[0]));
        if (result === false) setError("Upload did not complete. Try again.");
      } catch (error) { setError(error instanceof Error ? error.message : String(error)); }
      finally { uploading.current = false; }
    },
  });
  const active = dragging && !disabled && !loading;
  return <div ref={dropzoneRef} className="w-full min-w-0 basis-full">
    {area ? <Button type="button" variant="ghost" disabled={disabled || loading} onClick={() => void openFilePicker({ multiple: false })}
      className={`!flex !h-auto min-h-32 w-full !flex-col !items-center !justify-center !gap-1 !rounded-lg !border !border-dashed !p-5 text-center ${active ? "!border-accent !bg-accent-dim" : "!border-line-2 !bg-sunken hover:!border-fg-3"}`}>
      {loading ? <Loader2 size={20} className="animate-spin text-fg-2" /> : <UploadIcon size={20} className={active ? "text-accent" : "text-fg-3"} />}
      <span className="mt-1 text-sm font-medium text-fg">{loading ? "Uploading…" : active ? "Drop image here" : label}</span>
      <span className="text-xs font-normal text-fg-3">or click to choose a file</span>
    </Button> : <Button type="button" size="sm" variant="secondary" disabled={disabled || loading}
      onClick={() => void openFilePicker({ multiple: false })}
      className={`w-full !h-auto !justify-between !gap-2 !border !border-dashed !px-3 !py-2 ${active ? "!border-accent !bg-accent-dim !text-fg" : "!border-line-2"}`}>
      <span className="flex items-center justify-center gap-1.5">{loading ? <Loader2 size={14} className="animate-spin" /> : <UploadIcon size={14} />} {label}</span>
      <span className="shrink-0 text-[10px] font-normal opacity-75">{loading ? "Uploading…" : active ? "Drop image here" : "or drag and drop"}</span>
    </Button>}
    {error && <p role="alert" className="mt-1 text-xs text-danger">{error}</p>}
  </div>;
}

function Reference({ image, project, label, description, large = false, downloadName }: { image: ImageRef; project: BlockingProject; label: string; description?: string; large?: boolean; downloadName?: string }) {
  const { trigger } = useWrite((api) => api("visual-continuity/production").POST());
  const { trigger: signDownload, loading: downloading } = useWrite((api) => api("visual-continuity/production").POST());
  const [url, setUrl] = useState("");
  useEffect(() => {
    let active = true;
    void trigger({ body: { projectId: project.id, revision: project.revision, action: "image-url", path: image.path }, invalidate: false }).then(({ data }) => {
      if (active && data?.url) setUrl(data.url);
    });
    return () => { active = false; };
  }, [image.path, project.id, project.revision, trigger]);
  const name = `${fileName(downloadName ?? label)}.jpg`;
  async function downloadImage() {
    const { data, error } = await signDownload({ body: { projectId: project.id, revision: project.revision, action: "image-url", path: image.path, downloadName: name }, invalidate: false });
    if (data?.url) startDownload(data.url, name);
    else toast.error(error?.error ?? "Could not download image.");
  }
  const downloadButton = <MiniButton ghost disabled={downloading} aria-label={`Download ${label}`} title="Download image" onClick={() => void downloadImage()}>{downloading ? <Loader2 size={14} className="animate-spin" /> : <DownloadIcon size={14} />}</MiniButton>;
  if (large) return <div className="relative">
    {url ? <a href={url} target="_blank" rel="noreferrer" className="block"><Image unoptimized src={url} alt={label} width={1280} height={720} className="aspect-video w-full rounded object-contain" /></a> : <div className="grid aspect-video place-items-center bg-sunken text-sm text-fg-2">Loading image…</div>}
    <div className="absolute right-2 top-2 rounded-md border border-line bg-panel">{downloadButton}</div>
  </div>;
  if (description) return <div className="flex min-w-0 items-center gap-2">
    <a href={url || undefined} target={url ? "_blank" : undefined} rel="noreferrer" className="shrink-0">
      {url ? <Image unoptimized src={url} alt={label} width={160} height={96} className="aspect-video w-18 shrink-0 rounded border border-line object-contain bg-sunken" /> : <span className="grid aspect-video w-18 shrink-0 place-items-center rounded bg-sunken"><ImageIcon size={16} className="text-fg-3" /></span>}
    </a>
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-1">
        <p className="min-w-0 break-words text-xs font-medium text-fg">{name}</p>
        <CopyName name={name} label="file name" />
      </div>
      <p className="mt-1 text-xs text-fg-2">{description}</p>
    </div>
    {downloadButton}
  </div>;
  return <div className="relative max-w-fit">
    {url ? <a href={url} target="_blank" rel="noreferrer" className="block text-xs text-fg-2"><Image unoptimized src={url} alt={label} width={160} height={96} className="h-28 w-auto rounded border border-line object-contain" />{label}</a> : <p className="text-sm text-fg-2">{label}</p>}
    <div className="absolute right-1 top-1 rounded border border-line bg-panel">{downloadButton}</div>
  </div>;
}

function Section({ title, notice, children }: { title: string; notice?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="space-y-3 border-b border-line p-4 last:border-b-0">
    <h3><Button variant="ghost" aria-expanded={open} className="w-full !h-auto !justify-between !px-0 !py-0 !text-sm !font-semibold !text-fg hover:!bg-transparent" onClick={() => setOpen((value) => !value)}>
      {title} {open ? <ChevronUp size={16} className="text-fg-2" /> : <ChevronDown size={16} className="text-fg-2" />}
    </Button></h3>
    {notice}
    {open && children}
  </div>;
}

type FrameObservation = ReturnType<typeof renderShot>["observation"];

function HandheldReference({ prop, project, busy, run }: { prop: PropAsset; project: BlockingProject; busy: boolean; run: Run }) {
  const { handheld, reference: asset } = prop;
  const [open, setOpen] = useState(false);
  const save = (change: Record<string, unknown> | null) => void run("edit-prop", { propId: prop.id, handheld: change && { ...handheld, ...change } });
  return <div className="space-y-3">
    <Button variant="ghost" size="sm" aria-expanded={open} className="w-full !h-auto !justify-between !rounded-md !bg-sunken !px-3 !py-2 !text-xs !font-medium !text-fg-2 hover:!bg-raised" onClick={() => setOpen((value) => !value)}>
      <span className="min-w-0 text-left">{handheld ? `Handheld: ${HELD_SHAPES[handheld.shape].label}, ${handheld.grip}, ${handheld.size} m` : "Not handheld"}</span> {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
    </Button>
    {open && <>
      <label className="block text-xs text-fg-2">Handheld form
        <Select value={handheld?.shape ?? "none"} disabled={busy} onChange={(shape) => { if (shape !== (handheld?.shape ?? "none")) save(shape === "none" ? null : { shape, size: 0 }); }}>
          <SelectOption value="none" label="Not handheld" />
          {Object.entries(HELD_SHAPES).map(([shape, { label }]) => <SelectOption key={shape} value={shape} label={label} />)}
        </Select>
      </label>
      {handheld && <>
        {prop.handheldSource === "ai" && <p className="text-xs text-fg-2">AI estimate. Edit any value to override it.</p>}
        <div className="grid grid-cols-2 gap-2">
          <label className="min-w-0 text-xs text-fg-2">Grip<Select value={handheld.grip} disabled={busy} onChange={(grip) => save({ grip })}>{GRIPS.map((grip) => <SelectOption key={grip} value={grip} label={grip} />)}</Select></label>
          <label className="min-w-0 text-xs text-fg-2">Longest side (m)<Input type="number" step={0.01} key={handheld.size} defaultValue={handheld.size} disabled={busy} onBlur={(event) => { const size = Number(event.target.value); if (size > 0 && size !== handheld.size) save({ size }); }} /></label>
        </div>
      </>}
    </>}
    {handheld && <>
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-fg-2">Handheld reference · all locations</p>
        <span className={asset?.approved ? "text-xs text-ok" : "text-xs text-fg-2"}>{asset?.approved ? "In use" : asset ? "Not used" : "Reference needed"}</span>
      </div>
      {asset && <Reference image={asset.image} project={project} label={prop.name} description="Object reference" />}
      <div className="flex flex-wrap items-center gap-2">
        {asset && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run("approve-key-object", { propId: prop.id, approved: !asset.approved })}>{asset.approved ? "Don't use" : "Use image"}</Button>}
        <Upload disabled={busy} label={asset ? "Replace image" : "Upload image"} onUpload={image => run("upload-key-object", { propId: prop.id, image })} />
      </div>
    </>}
  </div>;
}

function PropReferenceCard({ prop, production, project, busy, run }: { prop: PropAsset; production: Production; project: BlockingProject; busy: boolean; run: Run }) {
  const hasLocationVersion = production.locations.some(location => location.versions.length > 0);
  const matchMessage = prop.associationWarning === "Multiple possible 3D objects; association needs review."
    ? "ကိုက်ညီနိုင်တဲ့ 3D ပစ္စည်း တစ်ခုထက်ပိုပြီး တွေ့ပါတယ်။ ဘယ်ပစ္စည်းနဲ့ ချိတ်ရမလဲ ပြန်စစ်ဖို့ လိုပါတယ်။"
    : "3D နေရာတွေမှာ ဒီပစ္စည်းနဲ့ ကိုက်ညီတဲ့ 3D ပစ္စည်း မတွေ့သေးပါဘူး။";
  const bindings = production.locations.flatMap(location => location.versions.flatMap((version, index) => {
    const rootIds = prop.id ? version.propAssociations?.[prop.id] : undefined;
    return rootIds?.length ? [{ location, version, index, rootIds }] : [];
  }));
  return <article className="flex flex-col gap-3 rounded-lg border border-line bg-panel p-4">
    <CardTitle name={prop.name} />
    <p className="text-sm text-fg-2">{prop.description}</p>
    {!bindings.length && !prop.handheld && hasLocationVersion && <p className="text-xs text-warn">{matchMessage}</p>}
    {!bindings.length && (prop.handheld || hasLocationVersion) && <div className="flex"><Copy value={`Photorealistic isolated reference of ${prop.name}: ${prop.description}. Plain neutral background.`} prominent /></div>}
    {prop.id && prop.source !== "location" && <HandheldReference prop={prop} project={project} busy={busy} run={run} />}
    {bindings.map(({ location, version, index, rootIds }) => {
      const asset = prop.id ? version.keyObjects?.[prop.id] : undefined;
      const details = { locationId: location.id, versionId: version.id, propId: prop.id };
      return <div key={version.id} className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs text-fg-2">{location.name} · v{index + 1} · {rootIds.length} {rootIds.length === 1 ? "object" : "shared instances"}</p>
          <span className={asset?.approved ? "text-xs text-ok" : "text-xs text-fg-2"}>{asset?.approved ? "In use" : asset ? "Not used" : "Reference needed"}</span>
        </div>
        {version.references[0] && <Reference image={version.references[0]} project={project} label="Master Location" description="Object design source" downloadName={`${location.name}-${version.references[0].direction}`} />}
        {asset && <Reference image={asset.image} project={project} label={prop.name} description="Object reference" downloadName={`${location.name}-${prop.name}`} />}
        <div className="flex flex-wrap items-center gap-2">
          <Copy value={keyObjectPrompt(version, rootIds, prop)} label="Copy object prompt" prominent />
          {asset && <Button size="sm" variant="secondary" disabled={busy} onClick={() => void run("approve-key-object", { ...details, approved: !asset.approved })}>{asset.approved ? "Don't use" : "Use image"}</Button>}
          <Upload disabled={busy} label={asset ? "Replace image" : "Upload image"} onUpload={image => run("upload-key-object", { ...details, image })} />
        </div>
      </div>;
    })}
  </article>;
}

function IssueCard({ level, issue }: { level: "Must fix" | "Check" | "Accepted"; issue: Issue }) {
  const blocking = level === "Must fix";
  const rows = [["Expected", issue.expected], ["Actual", issue.actual], ["Fix", issue.fix]].filter(([, text]) => text);
  return <li className={`rounded-md border p-3 text-xs ${blocking ? "border-danger-border bg-danger-bg" : "border-line bg-panel"}`}>
    <p className="break-words font-semibold"><span className={blocking ? "text-danger" : level === "Accepted" ? "text-fg-2" : "text-warn"}>{level}</span> · {issue.title}</p>
    <dl className="mt-2 grid grid-cols-[4rem_minmax(0,1fr)] gap-x-2 gap-y-1">
      {rows.map(([label, text]) => <div key={label} className="contents"><dt className="text-fg-2">{label}</dt><dd className="break-words">{text}</dd></div>)}
    </dl>
  </li>;
}

function AcceptedIssues({ issues, busy, onUndo }: { issues: Issue[]; busy: boolean; onUndo: () => void }) {
  const [open, setOpen] = useState(false);
  return <div className="space-y-2 rounded-md border border-line bg-sunken p-3 text-xs">
    <div className="flex items-center justify-between gap-2">
      <p className="flex items-center gap-1.5 font-semibold"><Check size={14} /> Accepted by user</p>
      <Button variant="ghost" size="sm" disabled={busy} onClick={onUndo}>Undo</Button>
    </div>
    <Button variant="ghost" size="sm" aria-expanded={open} className="!h-auto !px-0 !py-0 !text-fg-2 hover:!bg-transparent" onClick={() => setOpen((value) => !value)}>
      Known problems ({issues.length}) {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
    </Button>
    {open && <ul className="space-y-2">{issues.map((issue, index) => <IssueCard key={index} level="Accepted" issue={issue} />)}</ul>}
  </div>;
}

function CheckList({ issues }: { issues: Issue[] }) {
  const [open, setOpen] = useState(false);
  if (!issues.length) return null;
  return <div role="status" className="mt-3">
    <Button variant="ghost" size="sm" aria-expanded={open} className="!h-auto !px-0 !py-0 !font-semibold !text-warn hover:!bg-transparent" onClick={() => setOpen((value) => !value)}>
      Check ({issues.length}) {open ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
    </Button>
    {open && <ul className="mt-2 space-y-2">{issues.map((issue, index) => <IssueCard key={index} level="Check" issue={issue} />)}</ul>}
  </div>;
}

function Preview({ version, scene, shot, characters, props, review = [], blocking, onFrame, downloadable = false, view, onSeen, semanticProduction }: { version: Version; scene?: Scene; shot?: Shot; characters: Production["characters"]; props?: Production["props"]; review?: string[]; blocking?: Issue[]; downloadable?: boolean; view?: string; onSeen?: (view: string, objects: FrameObservation["objects"]) => void; semanticProduction?: Production; onFrame?: (png: string, observation: FrameObservation | null, shotId: string, semantic: boolean, legend: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [previewPng, setPreviewPng] = useState("");
  const [error, setError] = useState("");
  useEffect(() => {
    if (!container.current) return;
    try {
      const resolved = scene && shot ? resolveShot(version.space, scene, shot, characters, props) : { actors: [], camera: placeCamera(version.space, view ?? "Front"), warnings: [] };
      const semanticColors = semanticProduction && scene ? semanticColorsForShot(semanticProduction, version, scene) : undefined;
      const result = renderShot(container.current, version.space, resolved.actors, resolved.camera, scene ? lightingForScene(version.space, scene) : null, 1280, Boolean(scene && shot || onSeen), semanticColors);
      if (downloadable) setPreviewPng(result.png);
      onSeen?.(view ?? "Front", result.observation.objects);
      setWarnings([...locationWarnings(version.space), ...resolved.warnings, ...result.observation.actors.filter((actor: { inFrame: boolean; missing?: boolean }) => !actor.inFrame && !actor.missing).map((actor: { name: string }) => actor.name + " is outside the frame.")]);
      if (scene && shot) onFrame?.(result.png, result.observation, shot.id, Boolean(semanticColors), semanticColors ? semanticColorLegend(semanticColors, result.observation, result.markerColors) : "");
      setError("");
    } catch (error) {
      setPreviewPng("");
      if (shot) onFrame?.("", null, shot.id, Boolean(semanticProduction), "");
      setError(error instanceof Error ? error.message : String(error));
    }
  }, [version, scene, shot, characters, props, onFrame, downloadable, view, onSeen, semanticProduction]);
  return <><div className="relative"><div ref={container} className="overflow-hidden rounded bg-panel [&>img]:block [&>img]:w-full [&>img]:h-auto" />{downloadable && previewPng && <div className="absolute right-2 top-2 rounded-md border border-line bg-panel"><Download png={previewPng} name={placeFrameName(version.space, view ?? "Front")} /></div>}</div>{error && <p className="text-danger">{error}</p>}<CheckList issues={checks([...review, ...warnings], blocking)} /></>;
}

type Seen = Record<string, FrameObservation["objects"]>;

/** A place beside its photo. One built from the script has two photos, and the 3D frame shows the view of the chosen one. */
function PlacePanels({ version, period, situation, label, warn, project, characters, busy, master, onPhoto }: { version: Version; period: string; situation?: string; label: string; warn: boolean; project: BlockingProject; characters: Production["characters"]; busy: boolean; master?: ImageRef; onPhoto?: (view: string, image: string) => Promise<unknown> }) {
  const [view, setView] = useState("Front");
  const [seen, setSeen] = useState<Seen>({});
  const onSeen = useCallback((name: string, objects: FrameObservation["objects"]) => setSeen((previous) => ({ ...previous, [name]: objects })), []);
  const otherView = PHOTO_VIEWS.find((name) => name !== view)!;
  const photo = version.designed ? version.references.find((ref) => ref.direction === view) : master;
  return <div className="grid items-start gap-3 md:grid-cols-2">
    <div className="min-w-0 space-y-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-sm font-medium">3D location</h3>
        <span className={warn ? "text-xs text-warn" : "text-xs text-fg-2"}>{label}</span>
      </div>
      <div className="overflow-hidden rounded-md border border-line bg-sunken"><Preview version={version} characters={characters} downloadable view={view} onSeen={version.designed ? onSeen : undefined} /></div>
      <Button variant="secondary" size="sm" onClick={() => showPlaceViewer(version.space)}><Rotate3d size={14} /> Look around</Button>
    </div>
    <div className="min-w-0 space-y-2">
      <div className="flex min-h-8 items-center justify-between gap-2">
        <h3 className="text-sm font-medium">{version.designed ? "Location photo" : "Master image"}</h3>
        {photo && <span className="text-xs text-fg-2">{photo.direction}</span>}
      </div>
      <div className="overflow-hidden rounded-md border border-line bg-sunken">
        {photo ? <Reference key={photo.path} image={photo} project={project} label="Location photo" downloadName={`${version.space.name}-${photo.direction}`} large /> :
          <div className="grid aspect-video place-items-center p-4 text-center text-sm text-fg-2">{version.designed ? `No ${view.toLowerCase()} photo yet.` : "No master image."}</div>}
      </div>
      {onPhoto && <>
        <p className="text-xs text-fg-2">Download this 3D view, attach it with the prompt, then upload the photo. It sets materials and style and never changes the 3D.</p>
        <div className="flex flex-wrap items-center gap-2">
          <Copy value={seen[view] ? locationPhotoPrompt(version, view, seen[view], period, situation) : ""} label="Copy photo prompt" />
          <Upload disabled={busy} label={photo ? "Replace photo" : "Upload photo"} onUpload={(image) => onPhoto(view, image)} />
          <Button variant="ghost" size="sm" onClick={() => setView(otherView)}>Go to {otherView.toLowerCase()} photo</Button>
        </div>
      </>}
    </div>
  </div>;
}

const cameraFields = [
  { key: "yaw", label: "Yaw (°)", step: 1 },
  { key: "height", label: "Height offset (m)", step: 0.1 },
  { key: "distance", label: "Distance (×)", step: 0.1 },
  { key: "fov", label: "FOV (0 = auto)", step: 1 },
] as const;

function PartEditor({ version, busy, onSave }: { version: Version; busy: boolean; onSave: (details: Record<string, unknown>) => Promise<unknown> }) {
  const [expanded, setExpanded] = useState(false);
  const [partId, setPartId] = useState("");
  const part = version.space.parts.find((item: { id: string }) => item.id === partId);
  const [position, setPosition] = useState<number[]>([]);
  const [dimensions, setDimensions] = useState<number[]>([]);
  const [yawDeg, setYawDeg] = useState(0);
  const [usable, setUsable] = useState("blocked");
  function choose(id: string) {
    setPartId(id);
    const selected = version.space.parts.find((item: { id: string }) => item.id === id);
    if (selected) { setPosition([...selected.position]); setDimensions([...selected.dimensions]); setYawDeg(selected.yawDeg); setUsable(selected.usable); }
  }
  return <div className="space-y-2 border-t border-line-2 pt-2">
    <Button variant="ghost" size="sm" aria-expanded={expanded} className="!text-fg-2" onClick={() => setExpanded((value) => !value)}>
      Advanced geometry {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
    </Button>
    {expanded && <>
    <Select value={partId} onChange={choose} placeholder="Edit location part">{version.space.parts.map((item: { id: string; name: string }) => <SelectOption key={item.id} value={item.id} label={item.name} />)}</Select>
    {part && <>
      <div className="grid grid-cols-3 gap-2">{[["Position", position, setPosition], ["Size", dimensions, setDimensions]].map(([label, values, setter]) => (values as number[]).map((value, index) => <label key={String(label) + index} className="text-sm">{String(label)} {["X", "Y", "Z"][index]}<Input type="number" step={0.1} value={value} disabled={busy} onChange={(event) => (setter as (value: number[]) => void)((values as number[]).map((item, i) => i === index ? Number(event.target.value) : item))} /></label>))}</div>
      <label className="text-sm">Yaw <Input type="number" value={yawDeg} onChange={(event) => setYawDeg(Number(event.target.value))} /></label>
      <Select value={usable} onChange={setUsable}>{["stand", "sit", "blocked", "passable"].map((value) => <SelectOption key={value} value={value} label={value} />)}</Select>
      <Button disabled={busy} onClick={() => void onSave({ partId, position, dimensions, yawDeg, usable })}>Save part to draft</Button>
    </>}
    </>}
  </div>;
}

type ShotView = { shotId: string; previewTab: "blocking" | "final" };
const shotViewKey = (projectId: string) => `visual-continuity:shot-view:${projectId}`;

function savedShotView(projectId: string): ShotView | null {
  try {
    const view = JSON.parse(window.localStorage.getItem(shotViewKey(projectId)) ?? "null");
    return typeof view?.shotId === "string" ? { shotId: view.shotId, previewTab: view.previewTab === "final" ? "final" : "blocking" } : null;
  } catch { return null; }
}

export function ProductionEditor({ project: initial, legacy }: { project: BlockingProject; legacy?: React.ReactNode }) {
  const [project, setProject] = useState(initial);
  const projectRef = useRef(initial);
  const { trigger: rename } = useWrite((api) => api("visual-continuity/projects/:id").PATCH());
  const busyRef = useRef(false);
  const [script, setScript] = useState(productionFrom(initial.state).script);
  const production = useMemo(() => productionFrom(project.state), [project.state]);
  const [step, setStep] = useState<ProductionStep>(workspaceFrom(production).step);
  const [error, setError] = useState("");
  const [directions, setDirections] = useState<Record<string, string>>({});
  const [{ shotId: selected, previewTab }, setShotView] = useState<ShotView>(() => {
    const { shotId = "", previewTab = "blocking" } = workspaceFrom(production);
    return savedShotView(initial.id) ?? { shotId, previewTab };
  });
  const [showLegacy, setShowLegacy] = useState(false);
  const [semanticColor, setSemanticColor] = useState(true);
  const [frame, setFrame] = useState({ png: "", observation: null as FrameObservation | null, shotId: "", semantic: false, legend: "" });
  const [batchProgress, setBatchProgress] = useState<{ current: number; total: number } | null>(null);
  const [runningAction, setRunningAction] = useState<{ action: string; locationId?: string } | null>(null);
  const { trigger, loading, abort } = useWrite((api) => api("visual-continuity/production").POST());
  const analyses = useQueue((api) => api("visual-continuity/production").POST(), { concurrency: PARALLEL_LOCATION_JOBS });
  const { logTerminalEvent } = useDhammaPlan();
  const { trigger: readImage } = useWrite((api) => api("visual-continuity/production").POST());
  const [zipProgress, setZipProgress] = useState<{ current: number; total: number } | null>(null);
  const [zippingReferences, setZippingReferences] = useState(false);
  const busy = loading || batchProgress !== null || zipProgress !== null || zippingReferences || runningAction !== null;
  function showShot(view: ShotView) {
    setShotView(view);
    try { window.localStorage.setItem(shotViewKey(initial.id), JSON.stringify(view)); } catch {}
  }
  function logAnalysis(saved: Production, locationId: unknown) {
    const analyzed = saved.locations.find((item) => item.id === locationId);
    const result = analyzed?.candidate ?? activeVersion(analyzed);
    logTerminalEvent(`3D location compiled (${analyzed?.name ?? "location"}): ${result?.space.parts.length ?? 0} parts, ${result ? locationWarnings(result.space).length : 0} warnings. ${analyzed?.candidate ? "Needs review before use." : `Version ${analyzed?.versions.length} is active.`}`);
  }
  const run: Run = async (action, details = {}) => {
    if (busyRef.current) return false;
    busyRef.current = true;
    setRunningAction({ action, locationId: typeof details.locationId === "string" ? details.locationId : undefined });
    setError("");
    const currentProject = projectRef.current;
    const source = productionFrom(currentProject.state);
    const analyzedLocation = source.locations.find((item) => item.id === details.locationId);
    const job = action === "assets" ? "Extracting characters, locations and props" :
      action === "analyze" ? `Analyzing ${analyzedLocation?.references.length ?? 0} master image(s) for ${analyzedLocation?.name ?? "location"}` :
      action === "design" ? `Building ${analyzedLocation?.name ?? "location"} in 3D from the script` :
      action === "scenes" ? "Generating scenes and shots" : null;
    if (job) logTerminalEvent(`${job} with Terminal CLI…`);
    try {
      const { data, error, aborted } = await trigger({ body: { projectId: currentProject.id, revision: currentProject.revision, action, ...details }, invalidate: ["visual-continuity/projects", `visual-continuity/projects/${currentProject.id}`] });
      if (aborted) {
        if (job) logTerminalEvent(`Stopped: ${analyzedLocation?.name ?? action}. Nothing was saved for it.`);
        return false;
      }
      if (!data?.project) throw Error(error?.error ?? "Operation failed.");
      projectRef.current = data.project;
      setProject(data.project);
      const saved = productionFrom(data.project.state);
      if (action === "assets") {
        logTerminalEvent(`Assets extracted: ${saved.characters.length} characters, ${saved.locations.length} locations, ${saved.props.length} props.`);
        setStep("Assets");
      }
      if (action === "analyze" || action === "design") logAnalysis(saved, details.locationId);
      if (action === "scenes") {
        logTerminalEvent(`Storyboard saved: ${saved.scenes.length} scenes, ${saved.scenes.reduce((count, scene) => count + scene.shots.length, 0)} shots.`);
        setStep("Storyboard");
      }
      if (action === "workspace" || action === "scenes" || action === "upload-result") {
        const workspace = workspaceFrom(saved);
        setStep(workspace.step);
        if (action !== "workspace") showShot({ shotId: workspace.shotId ?? "", previewTab: workspace.previewTab ?? "blocking" });
      }
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      setError(message);
      if (job) logTerminalEvent(`Failed: ${message}`);
      return false;
    } finally { busyRef.current = false; setRunningAction(null); }
  };
  const saveScriptDraft = useEffectEvent(() => { void run("save-script", { script }); });
  useEffect(() => {
    if (step !== "Script" || busy || error || script === production.script) return;
    const timer = window.setTimeout(() => saveScriptDraft(), 800);
    return () => window.clearTimeout(timer);
  }, [step, busy, error, script, production.script]);
  const shots = production.scenes.flatMap((scene) => scene.shots.map((shot) => ({ scene, shot })));
  const current = shots.find(({ shot }) => shot.id === selected) ?? shots[0];
  const location = production.locations.find((item) => item.id === current?.scene.locationId);
  const version = location?.versions.find((item) => item.id === current?.scene.versionId);
  const frameCallback = useCallback((png: string, observation: FrameObservation | null, shotId: string, semantic: boolean, legend: string) => setFrame({ png, observation, shotId, semantic, legend }), []);
  const [reviews, setReviews] = useState<Record<string, string[] | null>>({});
  const reviewCallback = useCallback((shotId: string, issues: string[] | null) => setReviews((known) => JSON.stringify(known[shotId]) === JSON.stringify(issues) ? known : { ...known, [shotId]: issues }), []);
  const frameDrawn = frame.shotId === current?.shot.id && frame.semantic === semanticColor;
  const activeFrame = frameDrawn ? frame : { png: "", observation: null, legend: "" };
  const currentIndex = shots.findIndex(({ shot }) => shot.id === current?.shot.id);
  const labelFor = (scene: Scene, shot: Shot) => `Scene-${production.scenes.indexOf(scene) + 1}-Shot-${scene.shots.indexOf(shot) + 1}`;
  const frameNameFor = (scene: Scene, shot: Shot) => `3D-blocking-frame-${labelFor(scene, shot)}.png`;
  const finalNameFor = (scene: Scene, shot: Shot) => `Final-Flow-shot-${labelFor(scene, shot)}`;
  const frameFileName = current ? frameNameFor(current.scene, current.shot).replace(/\.png$/, semanticColor ? "-Semantic-Color.png" : ".png") : "";
  const attachments = current && version && activeFrame.observation ? shotAttachments({
    version, scene: current.scene, shot: current.shot, characters: production.characters, characterImages: production.characterImages, props: production.props,
    observation: activeFrame.observation, blockingFilename: frameFileName,
  }) : [];
  const conflicts = current ? handConflicts(production, current.scene, current.shot) : [];
  const currentReview = current && shotReview(production, current.scene, current.shot, frameDrawn ? observedIssues(activeFrame.observation) : undefined);
  const accepted = Boolean(currentReview?.accepted);
  const directorWishes = current && wishText(current.shot.camera, (id) => production.characters.find((item) => item.id === id)?.name ?? version?.space.parts.find((part: { id: string; name: string }) => part.id === id)?.name ?? id);
  const prompt = current && version && activeFrame.observation ? shotPrompt({
    shot: current.shot, space: { ...version.space, lightingNote: current.scene.lighting }, observation: activeFrame.observation, attachments,
    colorLegend: activeFrame.legend, props: production.props, conflicts, accepted, period: periodOf(production), life: current.scene.life,
    situation: production.locations.find((item) => item.id === current.scene.locationId)?.situation,
  }) : "";
  const handheldProps = production.props.filter(prop => prop.handheld);
  const locationProps = production.props.filter(prop => !prop.handheld);
  const propWarnings = production.locations.flatMap(location => location.versions.flatMap(version => (version.associationWarnings ?? []).map(warning => `${location.name}: ${warning}`)));
  const missing = activeFrame.observation ? missingCharacters(activeFrame.observation) : [];
  const blocking = mustFix({ failed: Boolean(version) && frameDrawn && !activeFrame.observation, missing, reasons: [...(activeFrame.observation ? reviewReasons(activeFrame.observation) : []), ...conflicts] });
  const status = shotStatus({ located: Boolean(version), review: currentReview?.review, accepted, final: Boolean(current?.shot.result) });
  const sceneNeedsReview = Boolean(current && version) && (blocking.length > 0 || current.scene.shots.some((shot) => shotReview(production, current.scene, shot, reviews[shot.id]).review));
  const unreferenced = current && activeFrame.observation ? unreferencedCharacters(current.scene, activeFrame.observation, production.characterImages) : [];
  const pendingLocations = production.locations.filter(needsBuild);
  const locationsReady = production.locations.length > 0 && production.locations.every((item) => item.versions.length && !pendingLocations.includes(item));
  const building = runningAction?.action === "analyze" || runningAction?.action === "design";
  const analyzing = batchProgress !== null || building;
  const analyzingIds = new Set<unknown>(batchProgress ? analyses.tasks.filter((task) => task.status === "running").map((task) => (task.input?.body as { locationId?: string } | undefined)?.locationId) : building ? [runningAction?.locationId] : []);
  const generatingScenes = runningAction?.action === "scenes";
  const reanalyzing = !pendingLocations.length && production.locations.length > 0;
  async function changeStep(next: ProductionStep) {
    if (next === step || busy) return;
    await run("workspace", { step: next, ...(step === "Script" && script !== production.script ? { script } : {}) });
  }
  function selectShot(shotId: string) {
    if (shotId === current?.shot.id || busy) return;
    showShot({ shotId, previewTab: "blocking" });
  }
  function changePreview(next: "blocking" | "final") {
    if (previewTab === next || !current || busy) return;
    showShot({ shotId: current.shot.id, previewTab: next });
  }
  async function analyzeAll() {
    const targets = reanalyzing ? production.locations : pendingLocations;
    if (busyRef.current || busy || !targets.length) return;
    const label = reanalyzing ? "Rebuild all" : "Build all";
    const waiting = [...targets];
    const failures: string[] = [];
    let done = 0, stopped = false;
    const analyzeNext = async () => {
      for (let item = waiting.shift(); item && !stopped; item = waiting.shift()) {
        const { id: projectId, revision } = projectRef.current;
        const { data, error, aborted } = await analyses.trigger({ body: { projectId, revision, action: buildSource(item), locationId: item.id } });
        if (!data?.project) {
          // A failure often has a shared cause, such as sign-in or a usage limit. Running ones may finish, waiting ones do not start.
          stopped = true;
          if (aborted) return;
          failures.push(`${item.name}: ${error?.error ?? "Operation failed."}`);
          logTerminalEvent(`Failed: ${failures.at(-1)}`);
          return;
        }
        // Responses can arrive out of order. The newest revision holds every location saved so far.
        if (data.project.revision > projectRef.current.revision) {
          projectRef.current = data.project;
          setProject(data.project);
        }
        logAnalysis(productionFrom(data.project.state), item.id);
        setBatchProgress({ current: ++done, total: targets.length });
      }
    };
    busyRef.current = true;
    setError("");
    setBatchProgress({ current: 0, total: targets.length });
    logTerminalEvent(`${label}: ${targets.length} locations, up to ${PARALLEL_LOCATION_JOBS} at a time.`);
    analyses.removeSettled();
    try {
      await Promise.all(Array.from({ length: PARALLEL_LOCATION_JOBS }, analyzeNext));
      if (failures.length) setError(failures.join(" "));
      logTerminalEvent(done === targets.length ? `${label} complete: ${done} locations built.`
        : `${label} stopped after ${done} of ${targets.length} locations. ${reanalyzing ? "Rebuild the remaining locations individually." : "Retry to continue."}`);
    } finally {
      busyRef.current = false;
      setBatchProgress(null);
    }
  }
  function stopAnalysis() {
    abort();
    analyses.abort();
  }
  function generateScenes() {
    if (!production.scenes.length) return void run("scenes");
    ConfirmDialog.show({
      title: "Generate scenes & shots again?",
      content: `Runs one AI request and replaces all ${production.scenes.length} scenes and ${shots.length} shots, including staging edits, camera edits and uploaded final images.`,
      confirmButtonLabel: "Replace scenes & shots",
      cancelButtonLabel: "Cancel",
      onConfirm: ({ dismiss }) => {
        dismiss();
        void run("scenes");
      },
    });
  }
  function confirmReanalyzeAll() {
    ConfirmDialog.show({
      title: "Rebuild all locations?",
      content: `Runs one AI request for each of ${production.locations.length} location(s), each from the same source as now: the script or its master images. Complete results become active and unsaved 3D drafts are replaced. Earlier versions are kept, and existing scenes do not change.`,
      confirmButtonLabel: "Rebuild all",
      cancelButtonLabel: "Cancel",
      onConfirm: ({ dismiss }) => {
        dismiss();
        void analyzeAll();
      },
    });
  }
  async function downloadAllShots() {
    if (busy || !shots.length) return;
    setZipProgress({ current: 0, total: shots.length });
    const entries: ZipEntry[] = [];
    const missing: string[] = [], unresolved: string[] = [], conflicting: string[] = [], misplaced: string[] = [];
    try {
      for (const [index, { scene, shot }] of shots.entries()) {
        setZipProgress({ current: index + 1, total: shots.length });
        // Rendering blocks the main thread; yield so the progress label can paint.
        await new Promise((resolve) => window.setTimeout(resolve));
        let accepted = false;
        try {
          const shotVersion = production.locations.find((item) => item.id === scene.locationId)?.versions.find((item) => item.id === scene.versionId);
          if (!shotVersion) throw Error("Location version not found.");
          const { actors, camera } = resolveShot(shotVersion.space, scene, shot, production.characters, production.props);
          const { png, observation } = renderShot(document.createElement("div"), shotVersion.space, actors, camera, lightingForScene(shotVersion.space, scene), 1280);
          accepted = shotReview(production, scene, shot, observedIssues(observation)).accepted;
          if (!accepted && missingCharacters(observation).length) unresolved.push(labelFor(scene, shot));
          if (!accepted && reviewReasons(observation).length) misplaced.push(labelFor(scene, shot));
          entries.push({ name: `3D-frames/${frameNameFor(scene, shot)}`, bytes: base64Bytes(png.split(",")[1]) });
        } catch {
          missing.push(`${labelFor(scene, shot)} 3D frame`);
        }
        if (!accepted && handConflicts(production, scene, shot).length) conflicting.push(labelFor(scene, shot));
        if (shot.result) {
          const { data } = await readImage({ body: { projectId: project.id, revision: project.revision, action: "image-data", path: shot.result.path }, invalidate: false });
          if (data?.imageBase64) entries.push({ name: `Final-images/${finalNameFor(scene, shot)}.jpg`, bytes: base64Bytes(data.imageBase64) });
          else missing.push(`${labelFor(scene, shot)} final image`);
        }
      }
      if (entries.length) downloadZip(entries, `${fileName(project.name)}-shots.zip`);
      if (missing.length) toast.error(`Not in the ZIP: ${missing.join(", ")}`);
      if (unresolved.length) toast.error(`Needs review, a required character is hidden: ${unresolved.join(", ")}`);
      if (misplaced.length) toast.error(`Needs review, a character or prop is misplaced or not clearly visible: ${misplaced.join(", ")}`);
      if (conflicting.length) toast.error(`Needs review, the action conflicts with the held prop or is not checked against it: ${conflicting.join(", ")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the ZIP.");
    } finally {
      setZipProgress(null);
    }
  }
  async function downloadReferences() {
    if (busy || !current || !activeFrame.png) return;
    setZippingReferences(true);
    const entries: ZipEntry[] = [];
    const missing: string[] = [];
    try {
      for (const { role, image, filename } of attachments) {
        if (role === "blocking") {
          entries.push({ name: filename, bytes: base64Bytes(activeFrame.png.split(",")[1]) });
          continue;
        }
        if (!image) continue;
        const { data } = await readImage({ body: { projectId: project.id, revision: project.revision, action: "image-data", path: image.path }, invalidate: false });
        if (data?.imageBase64) entries.push({ name: filename, bytes: base64Bytes(data.imageBase64) });
        else missing.push(filename);
      }
      downloadZip(entries, `${fileName(project.name)}-${labelFor(current.scene, current.shot)}-references.zip`);
      if (missing.length) toast.error(`Not in the ZIP: ${missing.join(", ")}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create the ZIP.");
    } finally {
      setZippingReferences(false);
    }
  }
  async function renameStory(name: string) {
    const { data, error } = await rename({ params: { id: project.id }, body: { name }, invalidate: ["visual-continuity/projects", `visual-continuity/projects/${project.id}`] });
    if (!data) {
      toast.error(error?.error ?? "Could not rename the story.");
      return false;
    }
    projectRef.current = { ...projectRef.current, name: data.name };
    setProject((current) => ({ ...current, name: data.name }));
  }
  function openRenameDialog() {
    showRenameDialog({ heading: "Rename story", currentTitle: project.name, placeholder: "Story title", maxLength: 120, onSave: renameStory });
  }
  async function analyzeScript() {
    if (busy || !script.trim()) return;
    if (script !== production.script && !await run("save-script", { script })) return;
    await run("assets");
  }
  if (showLegacy && legacy) return <div className="min-h-0 flex-1 overflow-auto"><div className="flex items-center gap-2 p-3"><MobileNavButton /><LinkButton href="/visual-continuity" variant="ghost">Projects</LinkButton><Button variant="secondary" size="sm" onClick={() => setShowLegacy(false)}>Generic 3D Studio</Button></div>{legacy}</div>;
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col">
    <header className="grid shrink-0 grid-cols-[1fr_auto] items-center gap-2 border-b border-line px-3 py-3 md:grid-cols-[1fr_auto_1fr] md:gap-4 md:px-5 md:py-3.5">
      <div className="flex min-w-0 items-center gap-2 text-[16px] font-medium">
        <MobileNavButton className="-ml-1" />
        <LinkButton variant="ghost" className="!h-auto !p-1" href="/visual-continuity" aria-label="Back to Buddha Stories"><ArrowLeft size={20} /></LinkButton>
        <span className="min-w-0 truncate">{project.name}</span>
        <MiniButton ghost onClick={openRenameDialog} aria-label="Rename story"><Pencil size={13} /></MiniButton>
        {error && script !== production.script ? <CircleAlert size={15} className="shrink-0 text-danger" aria-label="Save failed" /> : busy || script !== production.script ? <Loader2 size={15} className="shrink-0 animate-spin text-fg-3" aria-label="Saving" /> : <CheckCircle2 size={15} className="shrink-0 text-ok" aria-label="Saved" />}
      </div>
      <nav className="col-span-2 flex min-w-0 justify-self-stretch gap-1 overflow-x-auto rounded-full border border-line bg-panel-3 p-1 md:col-span-1 md:justify-self-center" aria-label="Production workflow">
        {PRODUCTION_STEPS.map((item, index) => <Button key={item} variant="ghost" size="sm" disabled={busy} className={`!h-auto !grow !rounded-full !px-2 !py-1 !text-[11px] !font-medium !whitespace-nowrap md:!grow-0 md:!px-4 md:!py-1.5 md:!text-sm ${item === step ? "!bg-accent !text-on-accent" : "!text-fg-2 hover:!bg-hover hover:!text-fg"}`} aria-current={item === step ? "step" : undefined} onClick={() => void changeStep(item)}>{index + 1}. {item === "Locations" ? "3D Locations" : item}</Button>)}
      </nav>
      <div className="col-start-2 row-start-1 flex shrink-0 items-center justify-end gap-2 whitespace-nowrap md:col-start-3">
        {legacy && <Button variant="secondary" size="sm" onClick={() => setShowLegacy(true)}>Legacy</Button>}
        {step === "Assets" && <>
          <Button variant="primary" size="sm" disabled={busy || !script.trim()} title={production.extractedScript ? "Re-extract assets" : "Extract assets"} onClick={() => void analyzeScript()}>{production.extractedScript ? <RefreshCw size={13} /> : <Sparkles size={13} />} {production.extractedScript ? "Re-extract" : "Extract"}</Button>
        </>}
        {step === "Locations" && <>
          <Button variant="primary" size="sm" disabled={busy || !production.locations.length} title={reanalyzing ? "Rebuild all locations" : "Build all locations"} onClick={() => reanalyzing ? confirmReanalyzeAll() : void analyzeAll()}>{batchProgress ? <Loader2 size={13} className="animate-spin" /> : reanalyzing ? <RefreshCw size={13} /> : <Sparkles size={13} />} {batchProgress ? `${batchProgress.current}/${batchProgress.total}` : reanalyzing ? `Rebuild (${production.locations.length})` : `Build (${pendingLocations.length})`}</Button>
          {analyzing && <Button variant="danger" size="sm" onClick={stopAnalysis}><Square size={13} /> Stop</Button>}
        </>}
        {step === "Storyboard" && <>
          <Button variant="primary" size="sm" disabled={busy || !locationsReady} title={production.scenes.length ? "Regenerate scenes & shots" : "Generate scenes & shots"} onClick={generateScenes}>{generatingScenes ? <Loader2 size={13} className="animate-spin" /> : production.scenes.length ? <RefreshCw size={13} /> : <Sparkles size={13} />} {generatingScenes ? "Generating…" : production.scenes.length ? "Regenerate" : "Generate"}</Button>
          {shots.length > 0 && <MiniButton ghost className="!h-8 !min-w-8 shrink-0 justify-center !px-2" disabled={busy} onClick={() => void downloadAllShots()} aria-label="Download all shots (ZIP)" title="Download all shots (ZIP)">
            {zipProgress ? <><Loader2 size={14} className="animate-spin" /> {zipProgress.current}/{zipProgress.total}</> : <DownloadIcon size={14} />}
          </MiniButton>}
        </>}
      </div>
    </header>
    {step === "Script" ? <NarrativeEditor initialNarrative={script} onChange={(value) => { setScript(value); if (error) setError(""); }} notice={<>
      {error && <p role="alert" className="mb-4 text-danger">{error}</p>}
      {production.extractedScript && production.extractedScript !== script && <p className="mb-4 text-sm text-fg-2">Narrative changed. Extract assets again before generating scenes.</p>}
    </>} /> : <div className={`min-h-0 flex-1 overflow-auto ${step === "Storyboard" ? "[container-type:size]" : ""}`}>
    <div className={step === "Storyboard" ? "p-3 sm:p-4" : "mx-auto max-w-[1180px] space-y-6 px-4 py-5 md:px-6 md:py-8"}>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {step === "Assets" && <div className="space-y-8">
      <section>
        <SectionHead title="Character Prompts" count={`${production.characters.length} detected`} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
          {production.characters.map((character) => <article key={character.id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-panel p-4">
            <div><CardTitle name={character.name} /><p className="mt-1 text-sm text-fg-2">{character.clothing}</p></div>
            <div className="flex min-h-36 items-center justify-center rounded-md border border-line bg-sunken p-2">
              {production.characterImages[character.id] ? <Reference image={production.characterImages[character.id]} project={project} label={character.name} /> : <div className="flex flex-col items-center gap-2 text-xs text-fg-2"><ImageIcon size={22} /> Reference image pending</div>}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Copy value={characterPrompt({ reference: [character.knownIdentity, character.age, character.facialFeatures, character.bodyProportions, character.hairstyle, character.skinTone, character.clothing].filter(Boolean).join(". ") })} prominent />
              <Upload disabled={busy} label={production.characterImages[character.id] ? "Replace image" : "Upload image"} onUpload={(image) => run("upload-character", { characterId: character.id, image })} />
            </div>
          </article>)}
        </div>
        {!production.characters.length && <p className="text-sm text-fg-2">Extract assets from the script to create character prompts.</p>}
      </section>
      <section>
        <SectionHead title="Location Prompts" count={`${production.locations.length} detected`} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(340px,1fr))]">
          {production.locations.map((item) => <article key={item.id} className="flex min-w-0 flex-col gap-3 rounded-lg border border-line bg-panel p-4">
            <div><CardTitle name={item.name} /><p className="mt-1 text-sm text-fg-2">{item.description}</p></div>
            <div className="min-h-36 rounded-md border border-line bg-sunken p-2">
              {item.references.length ? <div className="flex flex-wrap gap-3">{item.references.map((ref) => <div key={ref.path} className="min-w-0"><Reference image={ref} project={project} label={ref.direction} downloadName={`${item.name}-${ref.direction}`} /><Button variant="ghost" size="sm" disabled={busy} onClick={() => void run("remove-master", { locationId: item.id, path: ref.path })}>Remove</Button></div>)}</div> :
                <div className="flex min-h-32 flex-col items-center justify-center gap-2 text-xs text-fg-2"><ImageIcon size={22} /> No photo needed. 3D Locations builds this place from the script.</div>}
            </div>
            <div className="mt-auto flex flex-wrap items-center gap-2">
              <Copy value={`Photorealistic empty location reference, cinematic natural color. ${item.description}. ${item.situation ? `About this place: ${item.situation} ` : ""}Wide establishing view, clear physical architecture and layout, no people.`} prominent />
              <div className="w-25 shrink-0"><Select value={directions[item.id] ?? "Front"} onChange={(direction) => setDirections((previous) => ({ ...previous, [item.id]: direction }))}>{["Front", "Left", "Right", "Rear", "Elevated"].map((value) => <SelectOption key={value} value={value} label={value} />)}</Select></div>
              <Upload disabled={busy || item.references.length >= 4} label="Use my own photo" onUpload={(image) => run("upload-master", { locationId: item.id, image, direction: directions[item.id] ?? "Front" })} />
            </div>
          </article>)}
        </div>
      </section>
      {!!handheldProps.length && <section>
        <SectionHead title="Handheld Props" count={`${handheldProps.length} detected`} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
          {handheldProps.map(prop => <PropReferenceCard key={prop.id} prop={prop} production={production} project={project} busy={busy} run={run} />)}
        </div>
      </section>}
      {(!!locationProps.length || !!propWarnings.length) && <section>
        <SectionHead title="Location Objects" count={`${locationProps.length} detected`} sub={!production.locations.some(location => location.versions.length) && "ဒီပစ္စည်းတွေက နေရာတွေထဲမှာ ရှိတဲ့ပစ္စည်းတွေပါ။ 3D နေရာ တည်ဆောက်ပြီးမှ reference ပုံ တင်လို့ရပါမယ်။"} />
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-[repeat(auto-fill,minmax(300px,1fr))]">
          {locationProps.map(prop => <PropReferenceCard key={prop.id} prop={prop} production={production} project={project} busy={busy} run={run} />)}
          {propWarnings.map((warning, index) => <p key={index} className="text-xs text-warn">{warning}</p>)}
        </div>
      </section>}
    </div>}
    {step === "Locations" && <div className="space-y-4">
      <SectionHead title="3D Locations" count={`${production.locations.filter((item) => item.versions.length && !pendingLocations.includes(item)).length} / ${production.locations.length} ready`} />
      {!production.locations.length && <p className="text-sm text-fg-2">Extract locations in Assets first.</p>}
      {production.locations.map((item) => {
        const active = activeVersion(item);
        const candidate = item.candidate ?? active;
        const missingImages = item.candidate ? [] : missingCarryover(production, item);
        return <section className={panel} key={item.id}>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line pb-3">
            <div><h2 className="font-semibold">{item.name}</h2><p className="mt-1 text-xs text-fg-2">{item.references.length ? `${item.references.length} master images · ` : ""}{item.versions.length} {item.versions.length === 1 ? "version" : "versions"}</p></div>
            <div className="flex flex-wrap gap-2">
              {item.references.length > 0 && <Button variant="secondary" size="sm" disabled={busy} title="Build the 3D from the master images. Sides they do not show stay empty." onClick={() => void run("analyze", { locationId: item.id })}><ImageIcon size={14} /> Build from photo</Button>}
              <Button variant="secondary" size="sm" disabled={busy || !production.script.trim()} title="Build the whole place from the script, on every side" onClick={() => void run("design", { locationId: item.id })}>
                {analyzingIds.has(item.id) ? <><Loader2 size={14} className="animate-spin" /> Building…</> : <><Sparkles size={14} /> {candidate?.designed ? "Rebuild from script" : "Build from script"}</>}
              </Button>
            </div>
          </div>
          <label className="block text-xs text-fg-2">Situation of the place<Textarea key={item.id + (item.situation ?? "")} rows={2} maxLength={600} defaultValue={item.situation ?? ""} placeholder="What this place is in the story: wild or lived in, natural or made by people, how it feels. No people. Write in English." disabled={busy} onBlur={(event) => { if (event.target.value.trim() !== (item.situation ?? "")) void run("edit-situation", { locationId: item.id, situation: event.target.value }); }} /></label>
          {candidate ? <PlacePanels key={candidate.id} version={candidate} period={periodOf(production)} situation={item.situation} project={project} characters={production.characters} busy={busy} master={candidate.references[0] ?? item.references[0]}
            label={item.candidate ? item.candidate.space.incomplete ? "Needs review" : "Draft" : `Version ${item.versions.indexOf(candidate) + 1} · ${candidate.designed ? "From script" : "From photo"} · Active`} warn={Boolean(item.candidate?.space.incomplete)}
            onPhoto={candidate.designed && !item.candidate ? (direction, image) => run("upload-location-photo", { locationId: item.id, versionId: candidate.id, direction, image }) : undefined} /> :
            <p className="text-sm text-fg-2">Build the whole place in 3D from the script. You can look at it from every side before making scenes.</p>}
          {candidate && <>
            {item.candidate ? <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-3">
              <p className="text-xs text-fg-2">{item.candidate.space.incomplete ? "This result is incomplete. " : ""}{active ? `Version ${item.versions.indexOf(active) + 1} stays active until you use this one.` : "This location has no active version yet."}</p>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run("discard-candidate", { locationId: item.id })}>Discard</Button>
                <Button variant="primary" size="sm" disabled={busy} onClick={() => void run("approve", { locationId: item.id })}><CheckCircle2 size={14} /> {item.candidate.space.incomplete ? "Use anyway" : "Use this version"}</Button>
              </div>
            </div> :
              <div className="space-y-3 border-t border-line pt-3">
                {item.versions.length > 1 && <label className="block max-w-48 text-xs text-fg-2">Active version<Select value={candidate.id} onChange={(versionId) => void run("use-version", { locationId: item.id, versionId })} disabled={busy}>{item.versions.map((version, index) => <SelectOption key={version.id} value={version.id} label={`Version ${index + 1}`} />)}</Select></label>}
                {missingImages.map((message) => <p key={message} className="text-xs text-warn">{message}</p>)}
                <div className="flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold">{usesDesignSheet(candidate.space) ? "Building design sheet" : "Environment material sheet"}</h3><Copy value={locationSheetPrompt(candidate)} label="Copy prompt" /></div>
                {usesDesignSheet(candidate.space) && <p className="text-xs text-fg-2">{candidate.material && !candidate.material.design ? "The image below is an older material sheet. Make a design sheet and replace it to keep the building the same in every shot." : candidate.designed && !candidate.references.length ? "Make the location photo first and attach it when you generate the sheet." : "Attach the location photo when you generate the sheet."}</p>}
                {candidate.material && <div>
                  <Reference image={candidate.material} project={project} label={candidate.material.design ? "Building Design Reference" : "Environment Material Reference"} downloadName={`${item.name}-${candidate.material.design ? "design-sheet" : "materials"}`} />
                  <Button variant="ghost" size="sm" disabled={busy} onClick={() => void run("remove-material", { locationId: item.id, versionId: candidate.id })}>Remove</Button>
                </div>}
                <Upload disabled={busy} label={candidate.material ? "Replace image" : "Upload image"} onUpload={(image) => run("upload-material", { locationId: item.id, versionId: candidate.id, image })} />
              </div>}
            <PartEditor key={candidate.id} version={candidate} busy={loading} onSave={(details) => run("edit-location-part", { locationId: item.id, ...details })} />
          </>}
        </section>;
      })}

    </div>}
    {step === "Storyboard" && <div className="@container">
      <div className="grid min-w-0 items-start gap-3 @min-[740px]:grid-cols-[210px_minmax(0,1fr)] @min-[1080px]:grid-cols-[minmax(190px,240px)_minmax(0,1fr)_minmax(250px,300px)]">
        <aside className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line-2 bg-panel @min-[740px]:max-h-[max(20rem,calc(100cqh-2rem))] @min-[1080px]:sticky @min-[1080px]:top-3 @min-[1080px]:h-[max(20rem,calc(100cqh-2rem))]">
          <div className="border-b border-line px-3 py-3">
            <h2 className="text-sm font-semibold">Scenes & shots</h2>
            <p className="mt-0.5 text-xs text-fg-2">{production.scenes.length} scenes · {shots.length} shots</p>
          </div>
          <div className="max-h-[min(55vh,420px)] min-h-0 flex-1 overflow-y-auto @min-[740px]:max-h-none">
            {production.scenes.length === 0 && <p className="p-3 text-sm text-fg-2">{locationsReady ? "Generate scenes and shots from 3D locations." : "Every location needs an active 3D version first. Check 3D Locations."}</p>}
            {production.scenes.map((scene, sceneIndex) => {
              const sceneLocation = production.locations.find((item) => item.id === scene.locationId);
              const sceneVersion = sceneLocation?.versions.find((item) => item.id === scene.versionId);
              return <section key={scene.id} className="border-b border-line p-2 last:border-b-0">
                <div className="px-1 pb-2">
                  <div className="flex items-baseline justify-between gap-2">
                    <h3 className="min-w-0 text-xs font-semibold">Scene {sceneIndex + 1} · {sceneLocation?.name ?? "Location"}</h3>
                    <span className="shrink-0 rounded border border-line px-1.5 text-[10px] text-fg-2">{scene.shots.length}</span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs text-fg-2">{scene.action}</p>
                </div>
                <div className="space-y-1">
                  {scene.shots.map((shot, shotIndex) => {
                    const active = current?.shot.id === shot.id;
                    const status = shotStatus({ located: Boolean(sceneVersion), final: Boolean(shot.result), ...shotReview(production, scene, shot, reviews[shot.id]) });
                    return <Button key={shot.id} variant="ghost" aria-pressed={active} disabled={busy} className={`!h-auto !w-full !min-w-0 !justify-start !gap-2 !rounded-md !border !p-1.5 !text-left !whitespace-normal ${active ? "!border-accent !bg-accent-dim" : "!border-transparent hover:!bg-hover"}`} onClick={() => selectShot(shot.id)}>
                      <ShotThumbnail version={sceneVersion} scene={scene} shot={shot} characters={production.characters} props={production.props} semanticProduction={semanticColor ? production : undefined} onReview={reviewCallback} />
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-medium capitalize">{shotIndex + 1} · {shot.type.replaceAll("-", " ")}</span>
                        <span className={`mt-1 block text-[11px] ${STATUS_COLOR[status] ?? "text-fg-2"}`}>{status}</span>
                      </span>
                    </Button>;
                  })}
                </div>
              </section>;
            })}
          </div>
        </aside>
        {current && version && location ? <>
          <section className="min-w-0 overflow-hidden rounded-lg border border-line-2 bg-panel">
            <div className="border-b border-line px-4 py-3">
              <p className="text-xs text-fg-2">Scene {production.scenes.indexOf(current.scene) + 1} / Shot {current.scene.shots.indexOf(current.shot) + 1}</p>
              <h2 className="mt-1 text-sm font-semibold">{location.name}</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-3">
              <div role="group" aria-label="Preview" className="inline-flex gap-1 rounded-full border border-line bg-sunken p-1">
                {([["blocking", "3D Preview"], ["final", "Final image"]] as const).map(([tab, label]) => <Button key={tab} variant="ghost" size="sm" aria-pressed={previewTab === tab} disabled={busy} className={`!rounded-full !px-4 ${previewTab === tab ? "!bg-raised !text-fg" : "!text-fg-2"}`} onClick={() => changePreview(tab)}>{label}</Button>)}
              </div>
              <div className="ml-auto flex items-center gap-3">
                <span className={`text-xs ${STATUS_COLOR[status] ?? "text-fg-2"}`}>{status}</span>
                <div className="flex gap-1">
                  <Button variant="ghost" size="sm" className="!w-8 !px-0" aria-label="Previous shot" disabled={busy || currentIndex <= 0} onClick={() => selectShot(shots[currentIndex - 1].shot.id)}><ChevronLeft size={16} /></Button>
                  <Button variant="ghost" size="sm" className="!w-8 !px-0" aria-label="Next shot" disabled={busy || currentIndex >= shots.length - 1} onClick={() => selectShot(shots[currentIndex + 1].shot.id)}><ChevronRight size={16} /></Button>
                </div>
              </div>
            </div>
            <div className="border-b border-line bg-sunken p-4">
              <div className={previewTab === "blocking" ? "relative" : "hidden"}>
                <div role="group" aria-label="Blocking color mode" className="absolute left-3 top-3 z-10 inline-flex rounded-md bg-panel/60 p-0.5 shadow-md backdrop-blur-sm">
                  {([[false, "Original"], [true, "Semantic"]] as const).map(([semantic, label]) => <Button key={label} variant="ghost" size="sm" aria-pressed={semanticColor === semantic} disabled={busy} className={`!h-6 !rounded !px-2.5 !text-[11px] ${semanticColor === semantic ? "!bg-raised !text-fg" : "!bg-transparent !text-fg-2"}`} onClick={() => setSemanticColor(semantic)}>{label}</Button>)}
                </div>
                <Preview version={version} scene={current.scene} shot={current.shot} characters={production.characters} props={production.props} review={planWarnings(production, current.scene, current.shot)} blocking={blocking} onFrame={frameCallback} semanticProduction={semanticColor ? production : undefined} />
              </div>
              {previewTab === "final" && (current.shot.result ? <Reference key={current.shot.result.path} image={current.shot.result} project={project} label="Final Flow shot" downloadName={finalNameFor(current.scene, current.shot)} large /> : <div className="flex aspect-video flex-col items-center justify-center gap-2 rounded border border-line text-center text-fg-2"><ImageIcon size={24} /><p className="text-sm">Upload the final image from Flow production.</p></div>)}
              <div className="mt-3 flex items-center justify-between gap-2 text-xs text-fg-2">
                <span>{current.shot.type.replaceAll("-", " ")} · 16:9</span>
                <span className="rounded border border-line px-2 py-1">{location.name} · v{location.versions.indexOf(version) + 1}</span>
              </div>
            </div>
            <Section title="Camera">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button variant="secondary" size="sm" disabled={busy} onClick={() => void run("edit-shot", { sceneId: current.scene.id, shotId: current.shot.id, yaw: 0, height: 0, distance: 1, fov: 0 })}>Reset</Button>
                <Select wrapperClassName="!w-36" value={current.shot.type} disabled={busy} onChange={(type) => void run("edit-shot", { sceneId: current.scene.id, shotId: current.shot.id, type })}>
                  {SHOT_TYPES.map((type) => <SelectOption key={type} value={type} label={type.replaceAll("-", " ")} />)}
                </Select>
              </div>
              {directorWishes && <p className="text-xs text-fg-2">Director asked for: {directorWishes}{manualCamera(current.shot) && ". Not used while the camera is set by hand; Reset uses it again."}</p>}
              <div className="grid grid-cols-2 gap-2 @min-[1080px]:grid-cols-4">
                {cameraFields.map(({ key, label, step }) => <label key={key} className="min-w-0 text-xs text-fg-2">{label}<Input type="number" key={current.shot.id + key + current.shot[key]} defaultValue={current.shot[key]} disabled={busy} step={step} onBlur={(event) => { if (Number(event.target.value) !== current.shot[key]) void run("edit-shot", { sceneId: current.scene.id, shotId: current.shot.id, [key]: Number(event.target.value) }); }} /></label>)}
              </div>
            </Section>
            <Section title="Staging" notice={activeVersion(location)?.id !== version.id && <Button variant="secondary" disabled={busy} onClick={() => void run("restage", { sceneId: current.scene.id })}>Restage using active location</Button>}>
              {current.scene.actors.length === 0 && <p className="text-sm text-fg-2">No characters in this scene.</p>}
              {current.shot.staging && <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-line bg-sunken p-3 text-xs text-fg-2">
                <p>This shot has its own positions. Changing a part, placement or pose here affects this shot only.</p>
                <Button size="sm" disabled={busy} onClick={() => void run("use-scene-staging", { sceneId: current.scene.id, shotId: current.shot.id })}>Use scene positions</Button>
              </div>}
              {sceneForShot(current.scene, current.shot).actors.map((actor) => <div key={actor.characterId} className="space-y-2 rounded-md border border-line p-3">
                <p className="text-sm font-medium">{production.characters.find((item) => item.id === actor.characterId)?.name}</p>
                <label className="block text-xs text-fg-2">Location part
                  <Select value={actor.partId} onChange={(partId) => void run("edit-actor", { sceneId: current.scene.id, shotId: current.shot.id, characterId: actor.characterId, partId })} disabled={busy}>
                    {version.space.parts.map((part: { id: string; name: string }) => <SelectOption key={part.id} value={part.id} label={part.name} />)}
                  </Select>
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="min-w-0 text-xs text-fg-2">Placement<Select value={actor.placement} onChange={(placement) => void run("edit-actor", { sceneId: current.scene.id, shotId: current.shot.id, characterId: actor.characterId, placement })} disabled={busy}>{["on", "in-front", "left", "right", "behind"].map((value) => <SelectOption key={value} value={value} label={value} />)}</Select></label>
                  <label className="min-w-0 text-xs text-fg-2">Pose<Select value={actor.pose} onChange={(pose) => void run("edit-actor", { sceneId: current.scene.id, shotId: current.shot.id, characterId: actor.characterId, pose })} disabled={busy}>{POSES.map((pose) => <SelectOption key={pose} value={pose} label={pose} />)}</Select></label>
                  {production.props.some((prop) => prop.handheld) && <label className="min-w-0 text-xs text-fg-2">Holding<Select value={actor.held?.propId ?? "none"} onChange={(propId) => void run("edit-actor", { sceneId: current.scene.id, characterId: actor.characterId, held: propId === "none" ? null : { propId, hold: actor.held?.hold ?? HOLDS[0] } })} disabled={busy}><SelectOption value="none" label="Nothing" />{production.props.flatMap((prop) => prop.id && prop.handheld ? <SelectOption key={prop.id} value={prop.id} label={prop.name} /> : [])}</Select></label>}
                  {actor.held && <label className="min-w-0 text-xs text-fg-2">Hold<Select value={actor.held.hold} onChange={(hold) => void run("edit-actor", { sceneId: current.scene.id, characterId: actor.characterId, held: { propId: actor.held?.propId, hold } })} disabled={busy}>{HOLDS.map((hold) => <SelectOption key={hold} value={hold} label={hold} />)}</Select></label>}
                </div>
              </div>)}
            </Section>
            <Section title="Shot details">
              <label className="text-xs text-fg-2">Action<Textarea key={current.shot.id + current.shot.action} rows={3} defaultValue={current.shot.action} disabled={busy} onBlur={(event) => { if (event.target.value !== current.shot.action) void run("edit-shot", { sceneId: current.scene.id, shotId: current.shot.id, actionText: event.target.value }); }} /></label>
              {current.scene.dialogue && <div><p className="text-xs text-fg-2">Dialogue</p><p className="mt-1 text-sm">{current.scene.dialogue}</p></div>}
              <label className="text-xs text-fg-2">Scene lighting<Input key={current.scene.id + current.scene.lighting} defaultValue={current.scene.lighting} disabled={busy} onBlur={(event) => { if (event.target.value !== current.scene.lighting) void run("edit-lighting", { sceneId: current.scene.id, lighting: event.target.value }); }} /></label>
              <label className="text-xs text-fg-2">Life of the place (whole scene)<Textarea key={current.scene.id + (current.scene.life ?? "")} rows={4} defaultValue={current.scene.life ?? ""} placeholder="Other people, animals, smoke, mood. For an empty place, begin with: Nobody else is there. Write in English." disabled={busy} onBlur={(event) => { if (event.target.value.trim() !== (current.scene.life ?? "")) void run("edit-life", { sceneId: current.scene.id, life: event.target.value }); }} /></label>
            </Section>
          </section>
          <aside className="flex min-w-0 flex-col overflow-hidden rounded-lg border border-line-2 bg-panel @min-[740px]:col-start-2 @min-[1080px]:sticky @min-[1080px]:top-3 @min-[1080px]:col-start-auto @min-[1080px]:h-[max(20rem,calc(100cqh-2rem))]">
            <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
              <h2 className="text-sm font-semibold">Flow production</h2>
              <span className="rounded border border-line px-2 py-1 text-xs text-fg-2">Shot {current.scene.shots.indexOf(current.shot) + 1}</span>
            </div>
            <div className="space-y-4 p-4 @min-[1080px]:min-h-0 @min-[1080px]:flex-1 @min-[1080px]:overflow-y-auto">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">References</h3>
                  <Button variant="secondary" size="sm" disabled={busy || !attachments.length} title="Download all references of this shot as a ZIP" onClick={() => void downloadReferences()}>{zippingReferences ? <Loader2 size={13} className="animate-spin" /> : <DownloadIcon size={13} />} Download all</Button>
                </div>
                {attachments.map(attachment => attachment.role === "blocking" ? <div className="flex items-center gap-3" key={attachment.filename}>
                  <Image unoptimized src={activeFrame.png} alt={attachment.label} width={160} height={90} className="aspect-video w-20 shrink-0 rounded border border-line object-cover" />
                  <div className="min-w-0 flex-1"><div className="flex items-center gap-1"><p className="min-w-0 break-words text-xs font-medium">{attachment.filename}</p><CopyName name={attachment.filename} label="file name" /></div><p className="mt-1 text-xs text-fg-2">{attachment.description}</p></div>
                  <MiniButton ghost aria-label="Download 3D frame" title="Download 3D frame" onClick={() => startDownload(activeFrame.png, attachment.filename)}><DownloadIcon size={14} /></MiniButton>
                </div> : attachment.image && <div key={attachment.filename} className="border-t border-line pt-3"><Reference image={attachment.image} project={project} label={attachment.label} description={attachment.description} downloadName={attachment.filename.slice(0, -4)} /></div>)}
                {!attachments.length && <p className="text-xs text-fg-2">Waiting for blocking frame.</p>}
                <label className="flex items-center justify-between gap-2 border-t border-line pt-3">
                  <span className="text-xs text-fg-2">Master photo</span>
                  <Switch checked={current.shot.master} disabled={busy} onChange={(master) => void run("edit-shot", { sceneId: current.scene.id, shotId: current.shot.id, master })} />
                </label>
              </div>
              {blocking.length + unreferenced.length > 0 && <div className="space-y-2 border-t border-line pt-3">
                {accepted ? <AcceptedIssues key={current.shot.id} issues={blocking} busy={busy} onUndo={() => void run("undo-accept-shot", { sceneId: current.scene.id, shotId: current.shot.id })} />
                  : blocking.length > 0 && <ul role="alert" className="space-y-2">{blocking.map((issue, index) => <IssueCard key={index} level="Must fix" issue={issue} />)}</ul>}
                {!accepted && acceptable(currentReview?.issues) && <div className="space-y-2">
                  {current.shot.accepted && <p className="text-xs text-warn">You accepted this shot before, but the shot or its problems changed since then.</p>}
                  <Button variant="secondary" size="sm" className="w-full" disabled={busy} title="Keeps the shot as it is and removes the review warning from its prompt" onClick={() => void run("accept-shot", { sceneId: current.scene.id, shotId: current.shot.id, issues: currentReview?.issues })}><Check size={13} /> Accept as is</Button>
                </div>}
                {unreferenced.length > 0 && <p className="text-xs text-warn">No character reference image: {unreferenced.join(", ")}.</p>}
              </div>}
              {sceneNeedsReview && <ShotDiagnosis key={`${current.scene.id}-${project.revision}`} project={project} production={production} sceneId={current.scene.id} busy={busy} log={logTerminalEvent}
                onApprove={async (changes, shotIds) => {
                  const saved = await run("apply-repair", { sceneId: current.scene.id, changes, shotIds, approved: true });
                  if (saved) toast.success(shotIds.length === 1 ? "Repair saved for 1 shot" : `Repair saved for ${shotIds.length} shots`);
                  return saved;
                }} />}
              <div className="grid gap-2 border-t border-line pt-3">
                <Upload area disabled={busy} label={current.shot.result ? "Drop a new final image here to replace it" : "Drop final image here"} onUpload={(image) => run("upload-result", { sceneId: current.scene.id, shotId: current.shot.id, image })} />
                {current.shot.result && <Button variant="ghost" size="sm" disabled={busy} onClick={() => changePreview("final")}>View final image</Button>}
              </div>
            </div>
            <div className="flex items-center gap-2 border-t border-line px-4 py-3">
              <Button variant="secondary" disabled={!prompt} aria-label="View prompt" onClick={() => viewPrompt(prompt, labelFor(current.scene, current.shot).replaceAll("-", " "))}>View</Button>
              <Copy value={prompt} prominent />
            </div>
          </aside>
        </> : <section className="rounded-lg border border-line-2 bg-panel p-6 text-sm text-fg-2 @min-[740px]:col-span-1 @min-[1080px]:col-span-2">
          {current ? "This scene has no 3D location." : "Your storyboard will appear here once scenes and shots have been generated."}
        </section>}
      </div>
    </div>}
    </div>
    </div>}
  </div>;
}
