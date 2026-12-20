"use client";

import { PalacePreview } from "./PalacePreview";
import { useRef } from "react";
import { useDhammaPlan } from "@/components/dhamma-video/DhammaCliPanel";
import { useRead, useWrite } from "@/lib/spoosh";
import { VisualContinuityPreview } from "@/experiments/visual-continuity/Preview";
import type { BlockingProject, BlockingProjectState } from "@/lib/3d-blocking-project";

function ProjectEditor({ project }: { project: BlockingProject }) {
  const { buildBlockingPlan, extractBlockingCharacters } = useDhammaPlan();
  const { trigger } = useWrite((api) => api("3d-blocking/projects/:id").PATCH());
  const revision = useRef(project.revision);

  async function saveProject(state: BlockingProjectState) {
    const { data, error } = await trigger({ params: { id: project.id }, body: { revision: revision.current, state }, invalidate: ["3d-blocking/projects", `3d-blocking/projects/${project.id}`] });
    if (!data) throw Error(error?.error ?? "Could not save the project.");
    revision.current = data.revision;
  }
  return <VisualContinuityPreview projectName={project.name} initialState={project.state} generateAI={buildBlockingPlan} extractAI={extractBlockingCharacters} saveProject={saveProject} />;
}

export function BlockingPreview({ id }: { id: string }) {
  const { data, loading, error } = useRead((api) => api("3d-blocking/projects/:id").GET({ params: { id } }));
  if (loading && !data) return <p className="p-6 text-fg-2">Loading project…</p>;
  if (!data) return <p role="alert" className="p-6 text-danger">{error?.error ?? "Project not found."}</p>;
  if (data.state.palace) return <PalacePreview key={data.id} project={data} />;
  return <ProjectEditor key={data.id} project={data} />;
}
