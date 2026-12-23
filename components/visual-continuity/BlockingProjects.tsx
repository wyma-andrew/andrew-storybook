"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, Input } from "@geckoui/geckoui";
import { Button } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";

export function BlockingProjects({ lab = false }: { lab?: boolean } = {}) {
  const basePath = lab ? "/labs/visual-continuity" : "/visual-continuity";
  const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
  const { data, loading, error } = useRead((api) => api(projectsPath).GET());
  const { trigger, loading: creating } = useWrite((api) => api(projectsPath).POST());
  const { trigger: remove, loading: deleting } = useWrite((api) => api(lab ? "3d-blocking/projects/:id" : "visual-continuity/projects/:id").DELETE());
  const router = useRouter();
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState("");

  async function createProject(palace = false) {
    setCreateError("");
    const result = await trigger({ body: lab && palace ? { name: name.trim() || "Palace Dialogue PoC", template: "palace-dialogue" } : { name: name.trim() || "Untitled project" } });
    if (result.data) router.push(`${basePath}/${result.data.id}`);
    else setCreateError(result.error?.error ?? "Could not create project.");
  }

  function confirmDelete(project: NonNullable<typeof data>[number]) {
    ConfirmDialog.show({
      title: `Delete ${project.name}?`,
      content: "This permanently deletes the project, including its script, assets, shots and uploaded images.",
      confirmButtonLabel: "Delete project",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        setCreateError("");
        const result = await remove({ params: { id: project.id }, invalidate: [projectsPath, `${projectsPath}/${project.id}`] });
        if (result.error) setCreateError(result.error.error);
        else if (result.data?.cleanupError) setCreateError("Project deleted, but some uploaded images could not be removed.");
        dismiss();
      },
    });
  }

  return <div className="mx-auto max-w-5xl px-5 py-6">
    <h1 className="text-xl font-semibold">{lab ? "Visual Continuity Lab Projects" : "Projects"}</h1>
    <div className="mt-4 flex max-w-xl flex-wrap items-center gap-2">
      <div className="min-w-40 flex-1"><Input value={name} maxLength={120} placeholder="Project name" onChange={(event) => setName(event.target.value)} /></div>
      <Button variant="primary" disabled={creating} onClick={() => void createProject()}><Plus size={16} /> New project</Button>
    </div>
    {lab && <Button className="mt-3" variant="secondary" disabled={creating} onClick={() => void createProject(true)}><Plus size={16} /> Palace Dialogue PoC</Button>}
    {createError && <p className="mt-2 text-sm text-danger" role="alert">{createError}</p>}
    <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {data?.map((project) => <div key={project.id} className="flex items-center gap-2 rounded-xl border border-line bg-panel-2 p-3 hover:border-accent">
        <Link href={`${basePath}/${project.id}`} className="flex min-w-0 flex-1 items-center gap-3 p-1 text-fg">
          <Box size={20} className="shrink-0 text-accent" />
          <div className="min-w-0"><p className="truncate font-semibold">{project.name}</p><p className="mt-1 text-xs text-fg-2">{new Date(project.updated_at).toLocaleString()}</p></div>
        </Link>
        <Button variant="ghost" size="sm" className="!text-danger" disabled={deleting} aria-label={`Delete ${project.name}`} title="Delete project" onClick={() => confirmDelete(project)}><Trash2 size={16} /></Button>
      </div>)}
    </div>
    {loading && <p className="mt-4 text-sm text-fg-2">Loading projects…</p>}
    {error && <p className="mt-4 text-sm text-danger" role="alert">{error.error}</p>}
    {!loading && !error && !data?.length && <p className="mt-4 text-sm text-fg-2">Create a project to start your narrative and location workflow.</p>}
  </div>;
}
