"use client";

import { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, Film, FolderOpen, HardDrive, Plus, Scissors, Trash2 } from "lucide-react";
import { ConfirmDialog, Input, toast } from "@geckoui/geckoui";
import { Button, LinkButton } from "@/components/ui/Button";
import { Body, TopBar, Wrap } from "@/components/ui/Layout";
import { formatDuration } from "@/lib/movie-recap";
import { useRead, useWrite } from "@/lib/spoosh";
import { localCutterHooks, localCutterToken, setLocalCutterToken } from "@/lib/spoosh-local-cutter";
import type { CutterListItem } from "@/lib/video-cutter";

const noSubscribe = () => () => {};

export default function VideoCutterProjectsPage() {
  const { data: projects, loading, error } = useRead((api) => api("cutter-projects").GET());
  const { trigger: remove } = useWrite((api) => api("cutter-projects/:id").DELETE());
  const router = useRouter();
  const [tokenText, setTokenText] = useState("");
  const paired = useSyncExternalStore(noSubscribe, () => !!localCutterToken(), () => false);
  const { data: localProjects, error: localError, trigger: reloadLocal } = localCutterHooks.useRead((api) => api("cutter-projects").GET(), { enabled: paired });
  const { trigger: selectLocal, loading: selecting } = localCutterHooks.useWrite((api) => api("cutter-projects/local-select").POST());
  const { trigger: removeLocal } = localCutterHooks.useWrite((api) => api("cutter-projects/:id").DELETE());

  function pair() {
    if (!tokenText.trim()) return;
    setLocalCutterToken(tokenText);
    setTokenText("");
    if (paired) void reloadLocal({ force: true });
  }

  async function openLocal() {
    const result = await selectLocal({});
    if (result.data) router.push(`/video-cutter/${result.data.id}`);
    else if (result.error?.error !== "Cancelled.") toast.error(result.error?.error ?? "Could not open the video.");
  }

  function confirmDelete(id: string, name: string, onMac = false) {
    ConfirmDialog.show({
      title: "Delete Video Cutter project?",
      content: onMac ? `“${name}” and its last cut will be deleted. The original file on this Mac is not touched.` : `“${name}”, its uploaded video will be permanently deleted.`,
      confirmButtonLabel: "Delete project",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const result = onMac ? await removeLocal({ params: { id } }) : await remove({ params: { id } });
        if (result.error) toast.error(result.error.error);
        else { dismiss(); toast.success("Project deleted."); }
      },
    });
  }

  return <>
    <TopBar><div className="flex items-center gap-2 text-[19px] font-medium"><Scissors size={19} /> Video Cutter</div><div className="ml-auto"><LinkButton variant="primary" href="/video-cutter/new"><Plus size={16} /><span className="sm:hidden">New</span><span className="hidden sm:inline">New project</span></LinkButton></div></TopBar>
    <Body><Wrap wide>
      <div className="mb-5"><div className="flex items-baseline gap-2.5"><h1 className="text-xl font-semibold">Video Cutter</h1><span className="text-[13px] text-fg-3">{projects?.length ?? 0} projects</span></div><p className="mt-1 text-sm text-fg-2">Upload a video once, then download any part of it. The original is never changed, and projects stay saved until you delete them.</p></div>
      <section className="mb-7 rounded-xl border border-line bg-panel p-4">
        <div className="mb-3 flex flex-wrap items-center gap-2"><HardDrive size={16} className="text-fg-2" /><h2 className="text-[15px] font-semibold">On this Mac</h2><span className="text-xs text-fg-3">No upload: the local worker cuts the file in place.</span>
          {paired && <Button variant="primary" className="ml-auto" disabled={selecting} onClick={() => void openLocal()}><FolderOpen size={16} /> {selecting ? "Choose in the Finder dialog…" : "Open local video"}</Button>}</div>
        {(!paired || localError) && <div className="space-y-2">
          <p className="text-sm text-fg-2">{localError ? `Local worker: ${localError.error ?? "not reachable. Start it with npm run cutter:worker."}` : "Start the worker with npm run cutter:worker, then paste the pairing token it prints."}</p>
          <div className="flex max-w-md gap-2"><Input value={tokenText} placeholder="Pairing token" onChange={(event) => setTokenText(event.target.value)} /><Button onClick={pair}>Pair</Button></div>
        </div>}
        {paired && localProjects && localProjects.length > 0 && <div className="mt-3 grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">{localProjects.map((project) => <ProjectCard key={project.id} project={project} onDelete={() => confirmDelete(project.id, project.name, true)} />)}</div>}
      </section>
      {error && <p className="text-danger">Could not load projects: {error.error}</p>}
      {loading && !projects ? <p className="text-fg-3">Loading projects…</p> : <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
        {projects?.map((project) => <ProjectCard key={project.id} project={project} onDelete={() => confirmDelete(project.id, project.name)} />)}
        <Link href="/video-cutter/new" className="flex min-h-[140px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-2 text-fg-3 no-underline hover:border-fg-3 hover:text-fg-2"><div className="grid h-10 w-10 place-items-center rounded-full border border-line-2"><Plus size={22} /></div>Create Video Cutter Project</Link>
      </div>}
    </Wrap></Body>
  </>;
}

function ProjectCard({ project, onDelete }: { project: CutterListItem; onDelete: () => void }) {
  const local = project.id.startsWith("local-");
  const status = project.sourceUploadStatus === "ready" ? "Cut" : local ? "Source file missing" : "Upload video";
  return <article className="overflow-hidden rounded-xl border border-line bg-panel-2">
    <Link href={`/video-cutter/${project.id}`} className="block px-4 pt-3.5 pb-3 text-fg no-underline">
      <div className="mb-1 flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{project.name}</h2><span className="shrink-0 rounded-full border border-line px-2 py-0.5 text-[10px] text-fg-2">{status}</span></div>
      <p className="mb-3 truncate text-xs text-fg-2">{project.sourceFileName}</p>
      <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[11px] text-fg-3"><span className="flex items-center gap-1"><Film size={12} /> {formatDuration(project.sourceDurationSeconds)}</span><span className="flex items-center gap-1"><Clock3 size={12} /> {new Date(project.updatedAt).toLocaleDateString()}</span></div>
    </Link>
    <div className="border-t border-line px-3 py-2"><Button variant="danger" className="!h-8 !px-2.5 text-xs" onClick={onDelete}><Trash2 size={14} /> Delete</Button></div>
  </article>;
}
