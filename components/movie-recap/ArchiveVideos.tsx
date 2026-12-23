"use client";

import { useState } from "react";
import Image from "next/image";
import { CircleAlert, Clapperboard, Clock3, Download, Film, Loader2, Play, RotateCw, Trash2, X } from "lucide-react";
import { ConfirmDialog, Dialog, toast } from "@geckoui/geckoui";
import { Button, LoadingButton } from "@/components/ui/Button";
import type { ArchiveVideo } from "@/lib/api/types";
import { formatBytes, formatDuration } from "@/lib/movie-recap";
import { apiClient, useWrite } from "@/lib/spoosh";

const REFRESH = ["archive-videos", "movie-recaps"];

export function ArchiveVideos({ videos }: { videos: ArchiveVideo[] }) {
  const { trigger: deleteVideo } = useWrite((api) => api("archive-videos/:id").DELETE());
  const { trigger: retryVideo } = useWrite((api) => api("archive-videos/:id/retry").POST());
  const [busyId, setBusyId] = useState<string | null>(null);

  async function download(video: ArchiveVideo) {
    setBusyId(video.id);
    const result = await apiClient("archive-videos/:id/download").GET({ params: { id: video.id } });
    setBusyId(null);
    if (result.data) window.location.assign(result.data.url);
    else toast.error(result.error?.error ?? "Could not start the download.");
  }

  async function retry(video: ArchiveVideo) {
    setBusyId(video.id);
    const result = await retryVideo({ params: { id: video.id }, invalidate: REFRESH });
    setBusyId(null);
    if (result.error) toast.error(result.error.error);
  }

  function confirmDelete(video: ArchiveVideo) {
    const failed = video.status === "failed";
    ConfirmDialog.show({
      title: failed ? "Dismiss this failed move?" : "Delete this video?",
      content: failed ? "The entry is removed." : `“${video.title}” is permanently deleted from Archive storage. It cannot be recovered.`,
      confirmButtonLabel: failed ? "Dismiss" : "Delete video",
      cancelButtonLabel: "Cancel",
      onConfirm: async ({ dismiss }) => {
        const result = await deleteVideo({ params: { id: video.id }, invalidate: REFRESH });
        if (result.error) toast.error(result.error.error);
        else {
          dismiss();
          toast.success(failed ? "Dismissed." : "Video deleted.");
        }
      },
    });
  }

  function play(video: ArchiveVideo) {
    if (!video.videoUrl) return;
    Dialog.show({
      className: "max-w-[420px] w-full",
      content: ({ dismiss }) => (
        <div className="p-4">
          <div className="mb-3 flex items-start gap-2"><h2 className="min-w-0 flex-1 text-[15px] font-semibold">{video.title}</h2><Button className="!h-7 !px-1.5" onClick={dismiss} aria-label="Close"><X size={14} /></Button></div>
          <video src={video.videoUrl ?? undefined} controls autoPlay className="max-h-[70vh] w-full rounded-lg bg-black" />
        </div>
      ),
    });
  }

  if (!videos.length) return <p className="text-fg-3">No archived videos yet. Use “Archive” on a rendered project; its final video waits here, ready to post.</p>;

  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(290px,1fr))] gap-4">
      {videos.map((video) => <article key={video.id} className="overflow-hidden rounded-xl border border-line bg-panel-2">
        <div className="relative grid h-[130px] place-items-center overflow-hidden border-b border-line bg-gradient-to-br from-thumb-from to-thumb-to">
          {video.coverUrl ? <Image src={video.coverUrl} alt={`${video.title} cover`} fill sizes="(max-width: 640px) 100vw, 320px" unoptimized className="object-contain" /> : <Clapperboard className="text-fg-3" size={32} />}
        </div>
        <div className="px-4 pt-3.5 pb-3">
          <div className="mb-1 flex items-start gap-2"><h2 className="min-w-0 flex-1 truncate text-[15px] font-semibold">{video.title}</h2>{video.status === "moving" && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sys-badge-border bg-sys-badge-bg px-2 py-0.5 text-[10px] text-sys-badge"><Loader2 size={10} className="animate-spin" /> Moving</span>}{video.status === "failed" && <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-isnew-border bg-isnew-bg px-2 py-0.5 text-[10px] text-isnew"><CircleAlert size={10} /> Failed</span>}</div>
          <p className="mb-2 select-all break-all font-mono text-[11px] text-fg-3">{video.id}</p>
          {video.error && <p className="mb-2 line-clamp-2 text-xs text-danger">{video.error}</p>}
          <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line pt-3 text-[11px] text-fg-3"><span className="flex items-center gap-1"><Film size={12} /> {[video.sizeBytes != null ? formatBytes(video.sizeBytes) : null, video.durationSeconds != null ? formatDuration(video.durationSeconds) : null].filter(Boolean).join(" · ") || "Copying…"}</span><span className="flex items-center gap-1"><Clock3 size={12} /> {new Date(video.createdAt).toLocaleDateString()}</span></div>
        </div>
        <div className="flex min-h-12 flex-wrap items-center gap-2 border-t border-line px-3 py-2">
          {video.status === "moving" && <span className="inline-flex items-center gap-1.5 px-1 text-xs text-fg-3"><Loader2 size={14} className="animate-spin" /> Copying to Archive…</span>}
          {video.status === "ready" && <Button className="!h-8 !px-2.5 text-xs" onClick={() => play(video)}><Play size={14} /> Play</Button>}
          {video.status === "ready" && <LoadingButton className="!h-8 !px-2.5 text-xs" loading={busyId === video.id} onClick={() => download(video)}><Download size={14} /> Download</LoadingButton>}
          {video.status === "failed" && video.projectId && <LoadingButton className="!h-8 !px-2.5 text-xs" loading={busyId === video.id} onClick={() => retry(video)}><RotateCw size={14} /> Retry</LoadingButton>}
          {video.status !== "moving" && <Button variant="danger" className="!h-8 !px-2.5 text-xs" onClick={() => confirmDelete(video)}><Trash2 size={14} /> {video.status === "failed" ? "Dismiss" : "Delete"}</Button>}
        </div>
      </article>)}
    </div>
  );
}
