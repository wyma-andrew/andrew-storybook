"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Button, Switch, Textarea } from "@geckoui/geckoui";
import { Copy, Download } from "lucide-react";
import { createPreview } from "@/experiments/visual-continuity/scene";
import { palaceBlockingFilename, palaceCharacters, palaceReferenceAssets, palaceShotPrompt } from "@/experiments/visual-continuity/palace-references";
import { createPalaceLocation } from "@/experiments/visual-continuity/palace-environment";
import { useDhammaPlan } from "@/components/dhamma-video/DhammaCliPanel";
import { resolvePalaceDirectorShots } from "@/experiments/visual-continuity/palace-director";
import { requiredFrames } from "@/experiments/visual-continuity/director";
import { palaceDialogueCoverage } from "@/experiments/visual-continuity/palace";
import { useWrite } from "@/lib/spoosh";
import type { BlockingProject, BlockingProjectState } from "@/lib/3d-blocking-project";

export type PalacePreviewAdapter = {
  save: (state: BlockingProjectState) => Promise<string | null>;
  plan: () => Promise<void>;
  header?: ReactNode;
  missingCharacters: string;
};

export function PalacePreview({ project: loadedProject, lab = false, adapter }: { project: BlockingProject; lab?: boolean; adapter?: PalacePreviewAdapter }) {
  const [savedProject, setSavedProject] = useState(loadedProject);
  const project = savedProject.revision > loadedProject.revision ? savedProject : loadedProject;
  const palace = project.state.palace!;
  const spatialOnly = project.state.spatialDialogueApproved === true;
  const [selected, setSelected] = useState(0);
  const [directorMode, setDirectorMode] = useState(Boolean(project.state.palaceDirectorPlan));
  const [keyframe, setKeyframe] = useState<"start" | "end" | null>(null);
  const [planning, setPlanning] = useState(false);
  const { buildPalacePlan } = useDhammaPlan();
  const locationSpec = useMemo(() => project.state.locationSpec ?? createPalaceLocation(
    project.state.environmentMaterialApproved, project.state.palaceKeyObjectApprovals
  ), [project.state.locationSpec, project.state.environmentMaterialApproved, project.state.palaceKeyObjectApprovals]);
  const directorShots = useMemo(() => project.state.palaceDirectorPlan
    ? resolvePalaceDirectorShots(project.state.palaceDirectorPlan, locationSpec) : [], [project.state.palaceDirectorPlan, locationSpec]);
  const directorActive = directorMode && directorShots.length > 0;
  const locationReview = !lab && spatialOnly && !directorActive;
  const enhanced = spatialOnly || directorActive || project.state.palaceEnvironment === "enhanced";
  const renderLocation = enhanced ? locationSpec : null;
  const materialApproved = locationSpec.assets.materialReference.approved;
  const keyObjectApprovals = Object.fromEntries(locationSpec.assets.keyObjects.map((asset) => [asset.id, asset.approved]));
  const coverageReady = palace.coverage?.length === palaceDialogueCoverage.length &&
    palace.coverage.every((item, index) => {
      const expected = palaceDialogueCoverage[index];
      return item.name === expected.name && item.camera.fov === expected.camera.fov &&
        item.camera.position.join() === expected.camera.position.join() &&
        item.camera.target.join() === expected.camera.target.join();
    });
  const legacyShots = [palace.shot, ...(palace.coverage ?? [])];
  const directorShot = directorActive ? directorShots[selected] : null;
  const shots = directorActive ? directorShots : legacyShots;
  const shot = directorActive ? directorShot : legacyShots[selected] ?? legacyShots[0];
  const phases = directorShot ? requiredFrames(directorShot.frameStrategy) : [];
  const phase = keyframe && phases.includes(keyframe) ? keyframe : phases[0] ?? "start";
  const activeView = directorShot ? directorShot[phase] : { camera: legacyShots[selected]?.camera ?? palace.shot.camera, actors: palace.actors };
  const viewCamera = activeView.camera;
  const viewActors = activeView.actors;
  const viewport = useRef<HTMLDivElement>(null);
  const preview = useRef<ReturnType<typeof createPreview> | null>(null);
  const [frame, setFrame] = useState<{ shot: typeof shot; phase: string; location: typeof renderLocation; png: string; observation: ReturnType<ReturnType<typeof createPreview>["inspectPalace"]> } | null>(null);
  const currentFrame = frame && frame.shot === shot && frame.phase === phase && frame.location === renderLocation ? frame : null;
  const png = currentFrame?.png;
  const [error, setError] = useState("");
  const [section, setSection] = useState<"assets" | "shots">("shots");
  const [expandedPrompt, setExpandedPrompt] = useState<string | null>(null);
  const [copied, setCopied] = useState("");
  const [referenceModes, setReferenceModes] = useState<Record<string, boolean>>({});
  const [environmentAttached, setEnvironmentAttached] = useState<Record<number, boolean>>({});
  const characters = project.state.characters;
  const assets = palaceReferenceAssets(characters, locationSpec);
  const materialAttached = spatialOnly ? materialApproved && environmentAttached[selected] !== false : environmentAttached[selected] ?? (selected === 0 || materialApproved);
  const filename = directorShot ? `${spatialOnly ? (locationSpec.id === "bimbisara-royal-audience-chamber-candidate" ? "Bimbisara" : locationSpec.id) : "Palace"}-Director-Shot-${String(selected + 1).padStart(2, "0")}-${phase}-Blocking.png` : palaceBlockingFilename(selected, enhanced);
  const reference = !locationReview && characters.length === 2 && currentFrame
    ? palaceShotPrompt(selected, characters, currentFrame.observation, viewCamera, referenceModes, materialAttached, keyObjectApprovals, enhanced, locationSpec, filename)
    : null;
  const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
  const { trigger, loading: projectSaving } = useWrite((api) => api(lab ? "3d-blocking/projects/:id" : "visual-continuity/projects/:id").PATCH());
  const [adapterSaving, setAdapterSaving] = useState(false);
  const saving = projectSaving || adapterSaving;

  useEffect(() => {
    if (!viewport.current) return;
    const instance = createPreview(viewport.current, palace, renderLocation);
    preview.current = instance;
    return () => {
      preview.current = null;
      instance.dispose();
    };
  }, [palace, renderLocation]);

  useEffect(() => {
    const instance = preview.current;
    if (!instance) return;
    instance.applyPalaceActors(viewActors);
    instance.applyCamera(viewCamera);
    const observation = instance.inspectPalace();
    setFrame({ shot, phase, location: renderLocation, observation, png: instance.pngDataURL() });
  }, [palace, shot, phase, renderLocation, viewCamera, viewActors]);

  async function saveProject(state: BlockingProjectState) {
    setError("");
    const { environmentMaterialApproved, palaceKeyObjectApprovals, ...rest } = state;
    if (adapter) {
      setAdapterSaving(true);
      const message = await adapter.save({ ...rest, locationSpec: state.locationSpec ?? locationSpec });
      setAdapterSaving(false);
      if (message) setError(message);
      return;
    }
    const result = await trigger({
      params: { id: project.id },
      body: {
        revision: project.revision,
        state: { ...rest, locationSpec: state.locationSpec ?? locationSpec, palaceEnvironment: state.palaceEnvironment ?? "original" },
      },
      invalidate: [projectsPath, `${projectsPath}/${project.id}`],
    });
    if (result.data) setSavedProject(result.data);
    else setError(result.error?.error ?? "Could not save project.");
  }

  async function copy(text: string, key: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
    } catch {
      setError("Clipboard unavailable. Select and copy the prompt manually.");
    }
  }

  async function planDialogue() {
    setError("");
    setPlanning(true);
    try {
      if (adapter) await adapter.plan();
      else setSavedProject(await buildPalacePlan(project.id, project.revision, lab));
      setDirectorMode(true);
      setSelected(0);
      setKeyframe(null);
      setFrame(null);
      setCopied("");
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not plan Palace dialogue.");
    } finally {
      setPlanning(false);
    }
  }

  return <main className="mx-auto max-w-5xl px-4 py-5 sm:px-6">
    {adapter?.header}
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold sm:text-2xl">{project.name}</h1>
      <span className="text-xs text-fg-2">{planning ? "Planning…" : saving ? "Saving…" : "Saved"}</span>
    </header>
    {error && <p role="alert" className="mb-3 text-sm text-danger">{error}</p>}
    <nav aria-label="Project workflow" className="mb-5 grid grid-cols-2 gap-1 rounded-lg border border-line bg-panel p-1">
      <Button variant={section === "assets" ? "outlined" : "ghost"} onClick={() => setSection("assets")}>Assets ({assets.length})</Button>
      <Button variant={section === "shots" ? "outlined" : "ghost"} onClick={() => setSection("shots")}>Shot plan ({locationReview ? 0 : shots.length})</Button>
    </nav>
    {spatialOnly && !adapter && <p className="mb-4 text-sm text-fg-2">Approved audience chamber · King and Minister reference stand-ins</p>}
    {section === "assets" && <section className="space-y-3">
      <h2 className="text-lg font-semibold">Reference assets</h2>
      <p className="text-sm text-fg-2">Generate and save your reference images manually in Google Flow.</p>
      {!adapter && !characters.length && <Button disabled={saving || planning} onClick={() => void saveProject({ ...project.state, characters: palaceCharacters })}>Prepare Character Assets</Button>}
      {assets.map((asset) => <article key={asset.id} className="rounded-lg border border-line bg-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs text-fg-2">{asset.kind}</p>
            <h3 className="font-medium">{asset.name}</h3>
            <p className="mt-1 break-all font-mono text-xs text-fg-2">{asset.filename}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <Button size="sm" variant="ghost" onClick={() => copy(asset.filename, asset.id + "-filename")}>{copied === asset.id + "-filename" ? "Copied" : "Copy Filename"}</Button>
            <Button size="sm" variant="outlined" aria-expanded={expandedPrompt === asset.id} onClick={() => setExpandedPrompt(expandedPrompt === asset.id ? null : asset.id)}>{expandedPrompt === asset.id ? "Hide Prompt" : "View Prompt"}</Button>
            <Button size="sm" onClick={() => copy(asset.prompt, asset.id)}><Copy size={14} /> {copied === asset.id ? "Copied" : "Copy Prompt"}</Button>
          </div>
        </div>
        {asset.id === "location" && <label className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <span>Approved {asset.filename}</span>
          <Switch checked={materialApproved} disabled={saving || planning} onChange={(checked) => void saveProject({ ...project.state, locationSpec: { ...locationSpec, assets: { ...locationSpec.assets, materialReference: { ...locationSpec.assets.materialReference, approved: checked } } } })} />
        </label>}
        {asset.kind === "Key Object" && <label className="mt-3 flex items-center justify-between gap-3 border-t border-line pt-3 text-sm">
          <span>Approved {asset.filename}</span>
          <Switch checked={keyObjectApprovals[asset.id] ?? false} disabled={saving || planning}
            onChange={(checked) => void saveProject({ ...project.state, locationSpec: { ...locationSpec, assets: { ...locationSpec.assets, keyObjects: locationSpec.assets.keyObjects.map((item) => item.id === asset.id ? { ...item, approved: checked } : item) } } })} />
        </label>}
        {expandedPrompt === asset.id && <Textarea className="mt-3" aria-label={asset.name + " reference prompt"} readOnly rows={9} value={asset.prompt} />}
      </article>)}
      <Button variant="outlined" onClick={() => setSection("shots")}>View Shot Plan</Button>
    </section>}
    <div hidden={section !== "shots"}>
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{locationReview ? "Approved location" : `Shot plan · ${shots.length} ${shots.length === 1 ? "shot" : "shots"}`}</h2>
      {lab && !spatialOnly && !directorActive && !coverageReady && <Button variant="outlined" disabled={saving || planning} onClick={() => void saveProject({ ...project.state, palace: { ...palace, coverage: palaceDialogueCoverage } })}>{palace.coverage ? "Update Dialogue Coverage" : "Add Dialogue Coverage"}</Button>}
    </div>
    <div className="mb-3 flex flex-wrap items-center gap-2">
      <Button size="sm" disabled={saving || planning || characters.length !== 2 || !project.state.locationSpec}
        onClick={() => void planDialogue()}>{planning ? "Planning Palace dialogue…" : directorShots.length ? "Regenerate AI Director Plan" : "Generate AI Director Plan"}</Button>
      {lab && directorShots.length > 0 && <>
        <Button size="sm" variant={!directorActive ? "filled" : "outlined"} onClick={() => { setDirectorMode(false); setSelected(0); setKeyframe(null); }}>{spatialOnly ? "Location review" : "Original coverage"}</Button>
        <Button size="sm" variant={directorActive ? "filled" : "outlined"} onClick={() => { setDirectorMode(true); setSelected(0); setKeyframe(null); }}>AI Director coverage</Button>
      </>}
    </div>
    {shots.length > 1 && <nav aria-label="Shot selection" className="mb-3 flex flex-wrap gap-2">
      {shots.map((item, index) => <Button key={item.name} variant={selected === index ? "filled" : "outlined"} size="sm"
        aria-pressed={selected === index} onClick={() => { if (selected !== index) { setFrame(null); setSelected(index); setKeyframe(null); setCopied(""); } }}>Shot {String(index + 1).padStart(2, "0")} · {item.name}</Button>)}
    </nav>}
    {lab && !spatialOnly && !directorActive && <nav aria-label="Environment version" className="mb-3 flex flex-wrap items-center gap-2">
      <span className="text-sm text-fg-2">Environment</span>
      <Button size="sm" variant={!enhanced ? "filled" : "outlined"} aria-pressed={!enhanced} disabled={saving || planning} onClick={() => { if (enhanced) { setCopied(""); void saveProject({ ...project.state, palaceEnvironment: "original" }); } }}>Original</Button>
      <Button size="sm" variant={enhanced ? "filled" : "outlined"} aria-pressed={enhanced} disabled={saving || planning} onClick={() => { if (!enhanced) { setCopied(""); void saveProject({ ...project.state, palaceEnvironment: "enhanced" }); } }}>Enhanced</Button>
    </nav>}
    {directorShot && <section className="mb-3 rounded-lg border border-line bg-panel p-3 text-sm">
      <p className="font-medium">{directorShot.shotSize} · {directorShot.frameStrategy} · {directorShot.visualType}</p>
      <p className="mt-1 text-fg-2">{directorShot.action}</p>
      <p className="mt-1 text-fg-2">{directorShot.directorReason}</p>
      <div className="mt-2 flex gap-2">
        {phases.map((item) => <Button key={item} size="sm" variant={phase === item ? "filled" : "outlined"} onClick={() => setKeyframe(item as "start" | "end")}>{item === "start" ? "Start frame" : "End frame"}</Button>)}
      </div>
    </section>}
    <section className="overflow-hidden rounded-lg border border-line bg-panel">
      <div ref={viewport} className="aspect-video w-full overflow-hidden" />
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <p className="text-sm text-fg-2">{locationReview ? "Approved dialogue blocking" : `Shot ${selected + 1} / ${shots.length} · ${shot.name}`}</p>
        {png && !locationReview && <a className="GeckoUIButton" data-variant="filled" data-color="primary" data-size="md"
          href={png} download={filename}><Download size={16} /> Export Reference PNG</a>}
      </div>
    </section>
    <section className="mt-4 rounded-lg border border-line bg-panel p-4">
      <h2 className="font-semibold">{palace.location}</h2>
      <p className="mt-2 text-sm text-fg-2">{palace.actors.map((actor, index) => `${adapter ? characters[index]?.name ?? actor.name : actor.name} · ${actor.pose}`).join(" / ")}</p>
    </section>
    {!locationReview && (reference ? <section className="mt-4 min-w-0 rounded-lg border border-line bg-panel p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-semibold">Google Flow prompt</h2><p className="text-xs text-fg-2">Shot {String(selected + 1).padStart(2, "0")}</p></div>
        <Button onClick={() => copy(reference.prompt, "shot")}><Copy size={16} /> {copied === "shot" ? "Copied" : "Copy Prompt"}</Button>
      </div>
      {characters.map((character) => <label key={character.id} className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span>{character.name} character reference</span>
        <Switch checked={referenceModes[character.id] !== false} onChange={(checked) => { setReferenceModes((previous) => ({ ...previous, [character.id]: checked })); setCopied(""); }} />
      </label>)}
      <label className="mb-3 flex items-center justify-between gap-3 text-sm">
        <span>Environment Material Reference</span>
        <Switch checked={materialAttached} disabled={spatialOnly && !materialApproved} onChange={(checked) => { setEnvironmentAttached((previous) => ({ ...previous, [selected]: checked })); setCopied(""); }} />
      </label>
      <div className="mb-3 rounded-lg border border-line p-3">
        <p className="mb-1 text-xs font-semibold">Attachment order in Google Flow</p>
        <p className="mb-2 text-xs text-fg-2">Generate the selected images manually, then attach them in this order.</p>
        {materialAttached && !materialApproved && <p className="mb-2 text-xs text-fg-2">Palace material image is planned for attachment and awaiting manual approval.</p>}
        <ol className="space-y-1 text-xs text-fg-2">
          {reference.attachments.map((attachment) => <li key={attachment.role}>{attachment.number}. {attachment.label} · <span className="break-all font-mono">{attachment.filename}</span></li>)}
        </ol>
      </div>
      <Textarea aria-label="Generated Google Flow prompt" readOnly rows={14} value={reference.prompt} />
    </section> : <section className="mt-4 rounded-lg border border-line bg-panel p-4">
      {characters.length === 2 ? <p className="text-sm text-fg-2">Updating shot prompt…</p> : <>
        <p className="mb-2 text-sm text-fg-2">{adapter?.missingCharacters ?? "Prepare the King and Minister assets to create the dialogue reference prompt."}</p>
        {!adapter && <Button variant="outlined" onClick={() => setSection("assets")}>View Assets</Button>}
      </>}
    </section>)}
    </div>
  </main>;
}
