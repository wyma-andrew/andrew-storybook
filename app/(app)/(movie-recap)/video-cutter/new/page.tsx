"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { ChevronLeft, Film, Upload } from "lucide-react";
import { toast, useFilePicker } from "@geckoui/geckoui";
import { Button, LinkButton } from "@/components/ui/Button";
import { Body, TopBar, Wrap } from "@/components/ui/Layout";
import { useWrite } from "@/lib/spoosh";
import type { CutterProject } from "@/lib/video-cutter";
import { uploadCutterVideo } from "@/lib/video-cutter-upload";
import { readTranslateVideo } from "@/lib/translate-upload";

export default function NewCutterProjectPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState(0);
  const [active, setActive] = useState<CutterProject | null>(null);
  const { trigger: create } = useWrite((api) => api("cutter-projects").POST());

  async function begin(file: File) {
    if (busy) return;
    setBusy(true);
    setPercent(0);
    try {
      let project = active;
      if (!project) {
        const metadata = await readTranslateVideo(file);
        const result = await create({ body: {
          fileName: file.name, contentType: file.type, sizeBytes: file.size,
          durationSeconds: metadata.duration,
          lastModified: file.lastModified,
        } });
        if (!result.data) throw new Error(result.error?.error ?? "Could not create project.");
        project = result.data;
        setActive(project);
      }
      project = await uploadCutterVideo(project, file, setPercent);
      router.push(`/video-cutter/${project.id}`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not upload video.");
    } finally {
      setBusy(false);
    }
  }

  const { dropzoneRef, dragging, openFilePicker } = useFilePicker<HTMLDivElement>({
    accept: "video/*",
    onChange: (_files, files) => { if (files[0]) void begin(files[0]); },
  });

  return <>
    <TopBar><LinkButton variant="ghost" href="/video-cutter"><ChevronLeft size={16} /> Video Cutter</LinkButton><span className="text-fg-3">/</span><span className="font-medium">New project</span></TopBar>
    <Body><Wrap>
      <div className="mb-6"><h1 className="text-xl font-semibold">Create Video Cutter Project</h1><p className="mt-1 text-sm text-fg-2">Choose a video. After it uploads, mark the part to keep and cut it.</p></div>
      <div ref={dropzoneRef} className={`flex min-h-[260px] flex-col items-center justify-center rounded-xl border border-dashed p-7 text-center ${dragging ? "border-accent bg-accent-dim" : "border-line-2 bg-panel"}`}>
        <Film size={34} className="mb-3 text-fg-3" />
        <p className="font-medium">{active ? active.sourceFileName : "Select a video"}</p>
        <p className="mt-1 text-sm text-fg-3">{busy ? `Uploading ${percent}%` : active ? "Reselect the same file to resume the upload." : "The cut keeps the original quality."}</p>
        <Button variant="primary" className="mt-5" disabled={busy} onClick={() => openFilePicker({ multiple: false })}><Upload size={16} /> {active ? "Reselect video" : "Choose video"}</Button>
        {busy && <div className="mt-5 h-2 w-full max-w-sm overflow-hidden rounded-full bg-panel-2"><div className="h-full bg-accent" style={{ width: `${percent}%` }} /></div>}
      </div>
    </Wrap></Body>
  </>;
}
