"use client";

import { Suspense, useEffect, useRef } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams } from "next/navigation";
import { Archive, Clapperboard, Clock3, Film, Loader2, Plus, Trash2 } from "lucide-react";
import { ConfirmDialog, toast } from "@geckoui/geckoui";
import { Button, LinkButton } from "@/components/ui/Button";
import { ArchiveVideos } from "@/components/movie-recap/ArchiveVideos";
import { Body, TopBar, Wrap } from "@/components/ui/Layout";
import { formatBytes, formatDuration } from "@/lib/movie-recap";
import type { ArchiveVideo } from "@/lib/api/types";
import { useRead, useWrite } from "@/lib/spoosh";

function pollWhileMoving({ data }: { data: unknown }) {
  return (data as ArchiveVideo[] | undefined)?.some((video) => video.status === "moving") ? 5000 : false;
}

export default function MovieRecapPage() {
  return <Suspense fallback={null}><MovieRecapList /></Suspense>;
}

function MovieRecapList() {
  const tab = useSearchParams().get("tab") === "archive" ? "archive" : "projects";
  const { data: projects, loading, error, trigger: refreshProjects } = useRead((api) => api("movie-recaps").GET());
  const { data: archiveVideos = [] } = useRead((api) => api("archive-videos").GET(), { pollingInterval: pollWhileMoving });
  const movingProjectIds = new Set(archiveVideos.filter((video) => video.status === "moving").map((video) => video.projectId));
  const movingKey = [...movingProjectIds].sort().join(",");
  const previousMovingKey = useRef(movingKey);
  // A finished move deletes its project on the server; only the archive list polls, so the project list is refetched here.
  useEffect(() => {
    if (previousMovingKey.current && previousMovingKey.current !== movingKey) refreshProjects();
    previousMovingKey.current = movingKey;
  }, [movingKey, refreshProjects]);
  const { trigger: moveToArchive } = useWrite((api) => api("movie-recaps/:id/archive").POST());
  const { trigger: deleteProject } = useWrite((api) => api("movie-recaps/:id").DELETE());

  function confirmMove(id: string, name: string) {
    ConfirmDialog.show({
      title: "Move to Archive?",
      content: `The final video of “${name}” moves to Archive storage. The project, with its source video, transcript and script, is then permanently deleted.`,
      confirmButtonLabel: "Move and delete project",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const result = await moveToArchive({ params: { id }, invalidate: ["archive-videos", "movie-recaps"] });
        if (result.error) toast.error(result.error.error);
        else {
          dismiss();
          toast.success("Moving to Archive in the background.");
        }
      },
    });
  }

  function confirmDelete(id: string, name: string) {
    ConfirmDialog.show({
      title: "Delete Movie Recap project?",
      content: `“${name}” and its uploaded source and logo will be permanently deleted.`,
      confirmButtonLabel: "Delete project",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const result = await deleteProject({ params: { id } });
        if (result.error) toast.error(result.error.error);
        else {
          dismiss();
          toast.success("Project deleted.");
        }
      },
    });
  }

  return (
    <>
      <TopBar><div className="text-[19px] font-medium">Movie Recap</div><div className="ml-auto"><LinkButton variant="primary" href="/movie-recap/new"><Plus size={16} /> New project</LinkButton></div></TopBar>
      <Body><Wrap wide>
        <div className="mb-3 flex items-baseline gap-2.5"><h1 className="text-xl font-semibold">Your Recap Projects</h1><span className="text-[13px] text-fg-3">{projects?.length ?? 0} projects</span></div>
        <nav aria-label="Recap lists" className="mb-5 flex w-fit gap-1 rounded-[10px] border border-line bg-panel-3 p-1">
          {([["projects", "Projects", projects?.length ?? 0], ["archive", "Archive", archiveVideos.length]] as const).map(([key, label, count]) => <Link key={key} href={key === "archive" ? "/movie-recap?tab=archive" : "/movie-recap"} replace scroll={false} className={`rounded-[7px] px-4 py-1.5 text-[13px] font-medium no-underline ${tab === key ? "bg-accent text-on-accent" : "text-fg-2 hover:bg-hover hover:text-fg"}`} aria-current={tab === key ? "page" : undefined}>{label} <span className="opacity-70">{count}</span></Link>)}
        </nav>
        {tab === "archive" ? <ArchiveVideos videos={archiveVideos} /> : <>
        {error && <p className="text-danger">Couldn&apos;t load projects: {error.error}</p>}
        {loading && !projects ? <p className="text-fg-3">Loading projects…</p> : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
            {projects?.map((project) => <article key={project.id} className="overflow-hidden rounded-xl border border-line bg-panel-2">
              <Link href={`/movie-recap/${project.id}`} className="block text-fg no-underline">
                <div className="relative grid h-[130px] place-items-center overflow-hidden border-b border-line bg-gradient-to-br from-thumb-from to-thumb-to">
                  {project.coverUrl ? (
                    <Image src={project.coverUrl} alt={`${project.name} cover`} fill sizes="(max-width: 640px) 100vw, 320px" unoptimized className="object-contain" />
                  ) : (
                    <Clapperboard className="text-fg-3" size={32} />
                  )}
                </div>
                <div className="px-4 pt-3.5 pb-3"><div className="mb-1 flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{project.name}</h2><span className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] ${project.renderStatus === "done" ? "border-matched-border bg-matched-bg text-matched" : project.sourceUploadStatus === "ready" ? "border-sys-badge-border bg-sys-badge-bg text-sys-badge" : "border-isnew-border bg-isnew-bg text-isnew"}`}>{project.renderStatus === "done" ? "Rendered" : project.sourceUploadStatus === "ready" ? `Step ${project.currentStep}` : "Uploading"}</span></div>
                  <p className="mb-3 truncate text-xs text-fg-2">{project.sourceFileName}</p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[11px] text-fg-3"><span className="flex items-center gap-1"><Film size={12} /> {formatBytes(project.sourceSizeBytes)} · {formatDuration(project.sourceDurationSeconds)}</span><span className="flex items-center gap-1"><Clock3 size={12} /> {new Date(project.updatedAt).toLocaleDateString()}</span></div>
                </div>
              </Link>
              <div className="flex flex-wrap gap-2 border-t border-line px-3 py-2">{movingProjectIds.has(project.id) ? <span className="inline-flex h-8 items-center gap-1 text-xs text-fg-3"><Loader2 size={14} className="animate-spin" /> Moving to Archive…</span> : <><Button className="!h-8 !px-2.5 text-xs" disabled={project.sourceUploadStatus !== "ready" || project.renderStatus === "running" || project.scriptStatus === "running"} onClick={() => confirmMove(project.id, project.name)}><Archive size={14} /> Archive</Button><Button variant="danger" className="!h-8 !px-2.5 text-xs" onClick={() => confirmDelete(project.id, project.name)}><Trash2 size={14} /> Delete</Button></>}</div>
            </article>)}
            <Link href="/movie-recap/new" className="flex min-h-[248px] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line-2 text-fg-3 no-underline hover:border-fg-3 hover:text-fg-2"><div className="grid h-10 w-10 place-items-center rounded-full border border-line-2"><Plus size={22} /></div>Create Recap Project</Link>
          </div>
        )}
        </>}
      </Wrap></Body>
    </>
  );
}
