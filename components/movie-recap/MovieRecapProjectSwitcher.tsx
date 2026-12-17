"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { ChevronDown, Clapperboard, Copy, X } from "lucide-react";
import { Dialog, Input, toast } from "@geckoui/geckoui";
import { Button } from "@/components/ui/Button";
import { useRead } from "@/lib/spoosh";

function ProjectPicker({ currentId, onPick, dismiss }: {
  currentId: string;
  onPick: (id: string) => void;
  dismiss: () => void;
}) {
  const { data: projects, loading, error } = useRead((api) => api("movie-recaps").GET());
  const [search, setSearch] = useState("");
  const keyword = search.trim().toLowerCase();
  const matches = projects?.filter((project) => project.name.toLowerCase().includes(keyword)) ?? [];

  return (
    <div className="flex max-h-[75vh] flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg font-semibold">Switch project</h2>
        <Button variant="ghost" aria-label="Close" className="!h-7 !w-7 shrink-0 !p-0" onClick={dismiss}><X size={15} /></Button>
      </div>
      <Input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects" aria-label="Search projects" />
      {error && <p className="text-sm text-danger">Couldn&apos;t load projects: {error.error}</p>}
      {loading && !projects && <p className="text-sm text-fg-3">Loading projects…</p>}
      {projects && !matches.length && <p className="text-sm text-fg-3">No project matches.</p>}
      <div className="grid min-h-0 grid-cols-2 gap-3 overflow-auto sm:grid-cols-3">
        {matches.map((project) => (
          <Button
            key={project.id}
            variant="ghost"
            aria-current={project.id === currentId ? "true" : undefined}
            className={`!h-auto min-w-0 !flex-col !items-stretch !justify-start !gap-0 overflow-hidden !rounded-lg border !p-0 text-left ${project.id === currentId ? "!border-accent !bg-accent-dim" : "!border-line-2 hover:!border-fg-3"}`}
            onClick={() => { dismiss(); onPick(project.id); }}
          >
            <span className="relative grid aspect-video w-full shrink-0 place-items-center overflow-hidden border-b border-line-2 bg-panel">
              {project.coverUrl
                ? <Image src={project.coverUrl} alt="" fill sizes="(max-width: 640px) 45vw, 260px" unoptimized className="object-contain" />
                : <Clapperboard size={24} className="text-fg-3" aria-hidden="true" />}
            </span>
            <span className="block space-y-1 p-2.5">
              <span className="line-clamp-2 text-[13px] font-medium break-words text-fg" title={project.name}>{project.name}</span>
              <span className="block text-[11px] text-fg-3">{project.renderStatus === "done" ? "Rendered" : project.sourceUploadStatus === "ready" ? `Step ${project.currentStep}` : "Uploading"}</span>
            </span>
          </Button>
        ))}
      </div>
    </div>
  );
}

export function MovieRecapProjectSwitcher({ projectId, name }: { projectId: string; name: string }) {
  const router = useRouter();

  function switchTo(id: string) {
    if (id === projectId) return;
    const query = new URLSearchParams(window.location.search);
    // An episode id belongs to the project being left.
    query.delete("episode");
    router.push(`/movie-recap/${id}${query.size ? `?${query}` : ""}`);
  }

  function openPicker() {
    Dialog.show({
      className: "!w-full !max-w-3xl",
      content: ({ dismiss }) => <ProjectPicker currentId={projectId} onPick={switchTo} dismiss={dismiss} />,
    });
  }

  async function copyName() {
    try {
      await navigator.clipboard.writeText(name);
      toast.success("Title copied.");
    } catch {
      toast.error("Could not copy the title.");
    }
  }

  return (
    <>
      <Button variant="ghost" title="Switch project" aria-haspopup="dialog" className="!h-auto max-w-[360px] min-w-0 !border-0 !bg-transparent !p-0 text-[15px] font-medium !text-fg underline-offset-4 hover:underline" onClick={openPicker}>
        <span className="min-w-0 truncate">{name}</span>
        <ChevronDown size={20} strokeWidth={2.5} className="ml-1.5 shrink-0 text-fg" aria-hidden="true" />
      </Button>
      <Button variant="ghost" aria-label="Copy title" title="Copy title" className="!h-6 !w-6 shrink-0 !p-0" onClick={() => void copyName()}><Copy size={13} /></Button>
    </>
  );
}
