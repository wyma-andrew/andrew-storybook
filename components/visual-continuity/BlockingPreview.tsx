"use client";

import { PalacePreview } from "./PalacePreview";
import { useEffect, useRef, useState } from "react";
import { Button, useFilePicker } from "@geckoui/geckoui";
import { useDhammaPlan } from "@/components/dhamma-video/DhammaCliPanel";
import { useRead, useWrite } from "@/lib/spoosh";
import { VisualContinuityPreview } from "./ForestPreview";
import type { BlockingProject, BlockingProjectState, LocationCandidate } from "@/lib/3d-blocking-project";

import { createPreview } from "@/experiments/visual-continuity/scene";

function CandidatePreview({ candidate }: { candidate: LocationCandidate }) {
  const viewport = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!viewport.current) return;
    const instance = createPreview(viewport.current, { location: candidate.locationSpec.name, actors: [], objects: [], shot: { name: "Location candidate", camera: candidate.camera } }, candidate.locationSpec);
    instance.applyCamera(candidate.camera);
    return () => instance.dispose();
  }, [candidate]);
  return <div className="space-y-2">
    <div ref={viewport} className="aspect-video overflow-hidden" />
    <ul className="list-disc pl-5 text-sm text-fg-2">{candidate.assumptions.map((item, index) => <li key={index}>{item}</li>)}</ul>
  </div>;
}

function ProjectEditor({ project, onImported, lab }: { project: BlockingProject; onImported: (project: BlockingProject) => void; lab: boolean }) {
  const { buildBlockingPlan, extractBlockingCharacters, analyzeLocation } = useDhammaPlan();
  const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
  const { trigger } = useWrite((api) => api(lab ? "3d-blocking/projects/:id" : "visual-continuity/projects/:id").PATCH());
  const revision = useRef(project.revision);
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState("");
  const [candidate, setCandidate] = useState<LocationCandidate | null>(null);
  const [savedNarrative, setSavedNarrative] = useState(project.state.script);
  const { openFilePicker: pickMaster } = useFilePicker<HTMLDivElement>({
    accept: "image/jpeg,.jpg,.jpeg",
    onChange: async (_files, files) => {
      const file = files[0];
      if (!file || importing) return;
      files.forEach(({ preview }) => URL.revokeObjectURL(preview));
      setImporting(true);
      setImportError("");
      setCandidate(null);
      try {
        if (file.size > 8 * 1024 * 1024) throw Error("Select a JPEG up to 8 MiB.");
        const imageBase64 = await new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result).split(",")[1]);
          reader.onerror = () => reject(Error("Could not read Master Location."));
          reader.readAsDataURL(file);
        });
        setCandidate(await analyzeLocation({ imageBase64, filename: file.name, name: project.name }));
      } catch (error) {
        setImportError(error instanceof Error ? error.message : "Could not analyze location.");
      } finally {
        setImporting(false);
      }
    },
  });

  async function importLocation(approvedDialogueLocation: NonNullable<BlockingProjectState["locationSpec"]>) {
    const { data, error } = await trigger({ params: { id: project.id },
      body: { revision: revision.current, approvedDialogueLocation },
      invalidate: [projectsPath, `${projectsPath}/${project.id}`] });
    if (!data) throw Error(error?.error ?? "Could not import the approved dialogue location.");
    onImported(data);
  }

  async function approveCandidate() {
    if (!candidate || !savedNarrative.trim()) return;
    setImporting(true);
    setImportError("");
    try { await importLocation(candidate.locationSpec); }
    catch (error) { setImportError(error instanceof Error ? error.message : "Could not approve location."); }
    finally { setImporting(false); }
  }
  const { openFilePicker } = useFilePicker<HTMLDivElement>({
    accept: ".json,application/json",
    onChange: async (_files, files) => {
      const file = files[0];
      if (!file || importing) return;
      files.forEach(({ preview }) => URL.revokeObjectURL(preview));
      setImporting(true);
      setImportError("");
      try {
        const approvedDialogueLocation = JSON.parse(await file.text()) as NonNullable<BlockingProjectState["locationSpec"]>;
        await importLocation(approvedDialogueLocation);
      } catch (error) {
        setImportError(error instanceof Error ? error.message : "Could not import the approved dialogue location.");
      } finally {
        setImporting(false);
      }
    },
  });

  async function saveProject(state: BlockingProjectState) {
    const { data, error } = await trigger({ params: { id: project.id }, body: { revision: revision.current, state }, invalidate: [projectsPath, `${projectsPath}/${project.id}`] });
    if (!data) throw Error(error?.error ?? "Could not save the project.");
    revision.current = data.revision;
    setSavedNarrative(data.state.script);
  }
  return <>
    {!project.state.characters.length && !project.state.beats.length && !project.state.locationSpec &&
      <div className="mx-auto max-w-5xl px-4 pt-4 sm:px-6">
        <p className="mb-2 text-sm text-fg-2">For a royal audience chamber, analyze the approved Master Location before character extraction. Save your narrative before approving the location.</p>
        <div className="flex flex-wrap gap-2">
        <Button variant="outlined" disabled={importing} onClick={() => void pickMaster({ multiple: false })}>Analyze approved Master Location</Button>
        <Button variant="outlined" disabled={importing || !savedNarrative.trim()} onClick={() => void openFilePicker({ multiple: false })}>{importing ? "Importing approved location…" : "Import approved dialogue location"}</Button>
        </div>
        {candidate && <div className="mt-3 space-y-3">
          <CandidatePreview candidate={candidate} />
          <Button disabled={importing || !savedNarrative.trim()} onClick={() => void approveCandidate()}>Approve and save location</Button>
        </div>}
        {importError && <p className="mt-2 text-sm text-danger" role="alert">{importError}</p>}
      </div>}
    <VisualContinuityPreview projectName={project.name} initialState={project.state} generateAI={(script, characters) => buildBlockingPlan(script, characters, lab)} extractAI={extractBlockingCharacters} saveProject={saveProject} />
  </>;
}

export function BlockingPreview({ id, lab = false }: { id: string; lab?: boolean }) {
  const [imported, setImported] = useState<BlockingProject | null>(null);
  const { data, loading, error } = useRead((api) => api(lab ? "3d-blocking/projects/:id" : "visual-continuity/projects/:id").GET({ params: { id } }));
  if (loading && !data) return <p className="p-6 text-fg-2">Loading project…</p>;
  if (!data) return <p role="alert" className="p-6 text-danger">{error?.error ?? "Project not found."}</p>;
  const project = imported?.id === data.id && imported.revision > data.revision ? imported : data;
  if (project.state.palace) return <PalacePreview key={project.id} project={project} lab={lab} />;
  return <ProjectEditor key={project.id} project={project} onImported={setImported} lab={lab} />;
}
