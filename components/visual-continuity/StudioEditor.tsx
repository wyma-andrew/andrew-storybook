"use client";

import { useMemo, useState } from "react";
import { Button, Select, SelectOption, Textarea, useFilePicker } from "@geckoui/geckoui";
import { ChevronLeft, Copy } from "lucide-react";
import { useDhammaPlan } from "@/components/dhamma-video/DhammaCliPanel";
import { useWrite } from "@/lib/spoosh";
import { BLOCKING_SCRIPT_LIMIT } from "@/lib/3d-blocking-planner";
import { characterReferencePrompt } from "@/experiments/visual-continuity/characters";
import { characterReferenceFilename, keyObjectReferenceFilename } from "@/experiments/visual-continuity/reference-filenames";
import { createAudienceChamberDialogueScene } from "@/experiments/visual-continuity/palace-director";
import type { BlockingProject, BlockingProjectState, LocationCandidate } from "@/lib/3d-blocking-project";
import type { StudioLocation, StudioState } from "@/lib/visual-continuity-studio";
import { CandidatePreview } from "./CandidatePreview";
import { PalacePreview } from "./PalacePreview";

const EMPTY_STUDIO: StudioState = { version: 1, locations: [], keyObjects: [] };

function readJpeg(file: File) {
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(Error("Could not read Master Location."));
    reader.readAsDataURL(file);
  });
}

function LocationCard({ location, project, busy, setBusy, save, onApproved, onOpen }: {
  location: StudioLocation; project: BlockingProject; busy: boolean; setBusy: (busy: boolean) => void;
  save: (state: BlockingProjectState) => Promise<string | null>; onApproved: (project: BlockingProject) => void; onOpen: () => void;
}) {
  const { analyzeLocation } = useDhammaPlan();
  const { trigger } = useWrite((api) => api("visual-continuity/projects/:id").PATCH());
  const [master, setMaster] = useState<{ file: File; url: string } | null>(null);
  const [candidate, setCandidate] = useState<LocationCandidate | null>(null);
  const [error, setError] = useState("");
  const characters = project.state.characters;
  const supported = location.support === "audience-chamber";
  const locked = Boolean(location.directorPlan);

  const { openFilePicker: pickMaster } = useFilePicker<HTMLDivElement>({
    accept: "image/jpeg,.jpg,.jpeg",
    onChange: (_files, files) => {
      const file = files[0];
      if (!file) return;
      if (master) URL.revokeObjectURL(master.url);
      files.slice(1).forEach(({ preview }) => URL.revokeObjectURL(preview));
      setCandidate(null);
      setError(file.size > 8 * 1024 * 1024 ? "Select a JPEG up to 8 MiB." : "");
      setMaster(file.size > 8 * 1024 * 1024 ? null : { file, url: file.preview });
    },
  });

  async function approveMaster() {
    if (!master) return;
    setBusy(true);
    setError("");
    try {
      setCandidate(await analyzeLocation({ imageBase64: await readJpeg(master.file), filename: master.file.name, name: location.name }));
    } catch (error) {
      setError(error instanceof Error ? error.message : "Could not analyze location.");
    } finally {
      setBusy(false);
    }
  }

  async function approveEnvironment(locationSpec: NonNullable<BlockingProjectState["locationSpec"]>) {
    setBusy(true);
    setError("");
    const { data, error } = await trigger({ params: { id: project.id }, body: { revision: project.revision, approvedStudioLocation: { locationId: location.id, locationSpec } },
      invalidate: ["visual-continuity/projects", `visual-continuity/projects/${project.id}`] });
    setBusy(false);
    if (!data) return setError(error?.error ?? "Could not approve the environment.");
    setCandidate(null);
    onApproved(data);
  }

  const { openFilePicker: pickJson } = useFilePicker<HTMLDivElement>({
    accept: ".json,application/json",
    onChange: async (_files, files) => {
      const file = files[0];
      if (!file) return;
      files.forEach(({ preview }) => URL.revokeObjectURL(preview));
      try { await approveEnvironment(JSON.parse(await file.text())); }
      catch { setError("Could not read the approved location JSON."); }
    },
  });

  function setRole(key: "seatedCharacterId" | "standingCharacterId", value: string) {
    const studio = project.state.studio ?? EMPTY_STUDIO;
    const other = key === "seatedCharacterId" ? "standingCharacterId" : "seatedCharacterId";
    void save({ ...project.state, studio: { ...studio, locations: studio.locations.map((item) => item.id === location.id
      ? { ...item, [key]: value, ...(item[other] === value ? { [other]: "" } : {}) } : item) } }).then((message) => setError(message ?? ""));
  }

  return <article className="rounded-lg border border-line bg-panel p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-xs text-fg-2">{supported ? "Supported · royal audience chamber" : "Unsupported location type"}</p>
        <h3 className="font-medium">{location.name}</h3>
        <p className="mt-1 text-sm text-fg-2">{location.description}</p>
        <p className="mt-1 text-sm">{location.scene}</p>
      </div>
      {location.locationSpec && <Button size="sm" onClick={onOpen}>{location.directorPlan ? "Open shot plan" : "Review environment and plan shots"}</Button>}
    </div>
    {!supported && <p className="mt-3 border-t border-line pt-3 text-sm text-fg-2">{location.supportReason} No 3D environment can be generated for this location, and no predefined Forest or Palace environment is substituted.</p>}
    {supported && <div className="mt-3 space-y-3 border-t border-line pt-3">
      <p className="text-xs text-fg-2">{location.supportReason}</p>
      <div className="grid gap-2 sm:grid-cols-2">
        {(["seatedCharacterId", "standingCharacterId"] as const).map((key) => <label key={key} className="space-y-1 text-sm">
          <span>{key === "seatedCharacterId" ? "Seated on the throne" : "Standing on the floor"}</span>
          <Select value={location[key]} placeholder="Select character" disabled={busy || locked || !characters.length} onChange={(value: string) => setRole(key, value)}>
            {characters.map((character) => <SelectOption key={character.id} value={character.id} label={character.name} />)}
          </Select>
        </label>)}
      </div>
      {locked && <p className="text-xs text-fg-2">Character roles are fixed by the saved shot plan.</p>}
      {!location.locationSpec && <>
        <div className="flex flex-wrap gap-2">
          <Button variant="outlined" disabled={busy} onClick={() => void pickMaster({ multiple: false })}>{master ? "Choose another Master Location" : "Upload Master Location JPEG"}</Button>
          <Button variant="ghost" disabled={busy || !project.state.script.trim()} onClick={() => void pickJson({ multiple: false })}>Import approved location JSON</Button>
        </div>
        {master && !candidate && <div className="space-y-2">
          <img src={master.url} alt={`${location.name} Master Location`} className="max-h-72 rounded object-contain" />
          <p className="break-all font-mono text-xs text-fg-2">{master.file.name}</p>
          <Button disabled={busy} onClick={() => void approveMaster()}>{busy ? "Analyzing…" : "Approve Master Location and analyze"}</Button>
        </div>}
        {candidate && <div className="space-y-2">
          <CandidatePreview candidate={candidate} />
          <Button disabled={busy || !project.state.script.trim()} onClick={() => void approveEnvironment(candidate.locationSpec)}>Approve and save 3D environment</Button>
        </div>}
      </>}
      {location.locationSpec && <p className="text-sm text-fg-2">Approved 3D environment · Master Location <span className="break-all font-mono">{location.locationSpec.assets.masterLocation.filename}</span></p>}
    </div>}
    {error && <p className="mt-2 text-sm text-danger" role="alert">{error}</p>}
  </article>;
}

export function StudioEditor({ project: loadedProject, onUseForestTemplate }: { project: BlockingProject; onUseForestTemplate?: () => void }) {
  const { extractScriptAssets, buildStudioLocationPlan } = useDhammaPlan();
  const { trigger } = useWrite((api) => api("visual-continuity/projects/:id").PATCH());
  const [latest, setLatest] = useState(loadedProject);
  const project = latest.revision >= loadedProject.revision ? latest : loadedProject;
  const studio = project.state.studio;
  const [script, setScript] = useState(project.state.script);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [openLocation, setOpenLocation] = useState<string | null>(null);
  const dirty = script !== project.state.script;
  const characters = project.state.characters;
  const locationNames = new Map(studio?.locations.map((location) => [location.id, location.name]));

  async function save(state: BlockingProjectState) {
    const { data, error } = await trigger({ params: { id: project.id }, body: { revision: project.revision, state },
      invalidate: ["visual-continuity/projects", `visual-continuity/projects/${project.id}`] });
    if (!data) return error?.error ?? "Could not save the project.";
    setLatest(data);
    return null;
  }

  async function run(action: () => Promise<string | null | void>) {
    setBusy(true);
    setError("");
    try { const message = await action(); if (message) setError(message); }
    catch (error) { setError(error instanceof Error ? error.message : "Request failed."); }
    finally { setBusy(false); }
  }

  async function copy(value: string, key: string) {
    try { await navigator.clipboard.writeText(value); setCopied(key); }
    catch { setError("Clipboard unavailable. Select and copy the text manually."); }
  }

  const selected = studio?.locations.find((location) => location.id === openLocation && location.locationSpec);
  const selectedProject = useMemo<BlockingProject | null>(() => {
    if (!selected?.locationSpec) return null;
    const roles = [selected.seatedCharacterId, selected.standingCharacterId].map((id) => characters.find((character) => character.id === id));
    return { ...project, name: `${project.name} · ${selected.name}`, state: {
      script: selected.scene, extractedScript: null, beats: [], provider: null, selected: 0, preset: "front",
      characters: roles.every(Boolean) ? roles as typeof characters : [],
      locationSpec: selected.locationSpec, spatialDialogueApproved: true, palaceEnvironment: "enhanced",
      palace: createAudienceChamberDialogueScene(selected.locationSpec), ...(selected.directorPlan ? { palaceDirectorPlan: selected.directorPlan } : {}),
    } };
  }, [project, selected, characters]);

  if (selected && selectedProject) {
    return <PalacePreview key={selected.id} project={selectedProject} adapter={{
      header: <div className="mb-3"><Button variant="ghost" size="sm" onClick={() => setOpenLocation(null)}><ChevronLeft size={16} /> All assets and locations</Button></div>,
      missingCharacters: "Assign the seated and standing characters for this location to create the reference prompt.",
      save: (state) => save({ ...project.state, studio: { ...studio!, locations: studio!.locations.map((item) => item.id === selected.id ? { ...item, locationSpec: state.locationSpec! } : item) } }),
      plan: async () => setLatest(await buildStudioLocationPlan(project.id, project.revision, selected.id)),
    }} />;
  }

  return <main className="mx-auto max-w-5xl space-y-6 px-4 py-5 sm:px-6">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 className="text-xl font-semibold sm:text-2xl">{project.name}</h1>
      <span className="text-xs text-fg-2">{busy ? "Working…" : dirty ? "Unsaved narrative" : "Saved"}</span>
    </header>
    {error && <p role="alert" className="text-sm text-danger">{error}</p>}
    <section className="space-y-2">
      <h2 className="text-lg font-semibold">1 · Narrative</h2>
      <Textarea aria-label="Narrative script" value={script} onChange={(event) => setScript(event.target.value)} maxLength={BLOCKING_SCRIPT_LIMIT} rows={10} disabled={busy} />
      <div className="flex flex-wrap gap-2">
        <Button variant="outlined" disabled={busy || !dirty} onClick={() => void run(() => save({ ...project.state, script, studio: studio ?? EMPTY_STUDIO }))}>Save narrative</Button>
        <Button disabled={busy || dirty || !project.state.script.trim()} onClick={() => void run(async () => setLatest(await extractScriptAssets(project.id, project.revision)))}>
          {studio?.locations.length || characters.length ? "Re-extract assets from script" : "Extract characters, locations and key objects"}
        </Button>
        {onUseForestTemplate && <Button variant="ghost" disabled={busy} onClick={onUseForestTemplate}>Use Forest template instead</Button>}
      </div>
      {project.state.extractedScript !== null && project.state.extractedScript !== project.state.script.trim() && <p className="text-xs text-fg-2">The narrative changed since the last extraction. Re-extract to update the assets; approved environments are kept.</p>}
    </section>
    {studio && (characters.length > 0 || studio.locations.length > 0) && <>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">2 · Locations ({studio.locations.length})</h2>
        <p className="text-sm text-fg-2">Upload an approved Master Location for each supported location, review the compiled 3D environment, then plan its shots. Reference images are generated and stored outside the app.</p>
        {!studio.locations.length && <p className="text-sm text-fg-2">No locations were found in the narrative.</p>}
        {studio.locations.map((location) => <LocationCard key={location.id} location={location} project={project} busy={busy} setBusy={setBusy}
          save={save} onApproved={setLatest} onOpen={() => setOpenLocation(location.id)} />)}
      </section>
      <section className="space-y-3">
        <h2 className="text-lg font-semibold">3 · Reference assets</h2>
        {[...characters.map((character) => ({ id: character.id, kind: "Character", name: character.name, filename: characterReferenceFilename(character, characters), prompt: characterReferencePrompt(character) })),
          ...studio.keyObjects.map((object) => {
            const place = locationNames.get(object.locationId) ?? "Story";
            return { id: object.id, kind: `Key Object · ${place}`, name: object.name, filename: keyObjectReferenceFilename(place, object.name),
              prompt: `Create one photorealistic isolated whole-object reference of the ${object.name} for an ancient Indian Buddha-era setting. ${object.description} Use a clear three-quarter view, plain neutral background and even lighting. Show only the object, without people, room composition, text or labels.` };
          })].map((asset) => <article key={asset.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-panel p-4">
          <div className="min-w-0">
            <p className="text-xs text-fg-2">{asset.kind}</p>
            <h3 className="font-medium">{asset.name}</h3>
            <p className="mt-1 break-all font-mono text-xs text-fg-2">{asset.filename}</p>
          </div>
          <div className="flex flex-wrap gap-1">
            <Button size="sm" variant="ghost" onClick={() => void copy(asset.filename, asset.id + "-filename")}>{copied === asset.id + "-filename" ? "Copied" : "Copy Filename"}</Button>
            <Button size="sm" onClick={() => void copy(asset.prompt, asset.id)}><Copy size={14} /> {copied === asset.id ? "Copied" : "Copy Prompt"}</Button>
          </div>
        </article>)}
      </section>
    </>}
  </main>;
}
