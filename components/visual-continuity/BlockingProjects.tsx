"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Box, Plus } from "lucide-react";
import { Input } from "@geckoui/geckoui";
import { Button } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";

export function BlockingProjects({ lab = false }: { lab?: boolean } = {}) {
  const basePath = lab ? "/labs/visual-continuity" : "/visual-continuity";
  const projectsPath = lab ? "3d-blocking/projects" : "visual-continuity/projects";
  const { data, loading, error } = useRead((api) => api(projectsPath).GET());
  const { trigger, loading: creating } = useWrite((api) => api(projectsPath).POST());
  const router = useRouter();
  const [name, setName] = useState("");
  const [createError, setCreateError] = useState("");

  async function createProject(palace = false) {
    setCreateError("");
    const result = await trigger({ body: lab && palace ? { name: name.trim() || "Palace Dialogue PoC", template: "palace-dialogue" } : { name: name.trim() || "Untitled project" } });
    if (result.data) router.push(`${basePath}/${result.data.id}`);
    else setCreateError(result.error?.error ?? "Could not create project.");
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
      {data?.map((project) => <Link key={project.id} href={`${basePath}/${project.id}`} className="flex items-center gap-3 rounded-xl border border-line bg-panel-2 p-4 text-fg hover:border-accent">
        <Box size={20} className="shrink-0 text-accent" />
        <div className="min-w-0"><p className="truncate font-semibold">{project.name}</p><p className="mt-1 text-xs text-fg-2">{new Date(project.updated_at).toLocaleString()}</p></div>
      </Link>)}
    </div>
    {loading && <p className="mt-4 text-sm text-fg-2">Loading projects…</p>}
    {error && <p className="mt-4 text-sm text-danger" role="alert">{error.error}</p>}
    {!loading && !error && !data?.length && <p className="mt-4 text-sm text-fg-2">Create a project to start your narrative and location workflow.</p>}
  </div>;
}
