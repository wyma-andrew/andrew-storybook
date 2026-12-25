"use client";

import { useState, type FormEvent } from "react";
import { usePathname } from "next/navigation";
import { Bookmark, Check, CircleCheck, Copy, FileText, Link as LinkIcon, Plus, Trash2, Undo2, X, type LucideIcon } from "lucide-react";
import { Dialog, Input, toast } from "@geckoui/geckoui";
import { Button, LoadingButton } from "@/components/ui/Button";
import { useRead, useWrite } from "@/lib/spoosh";
import { DhammaCliTab } from "@/components/dhamma-video/DhammaCliPanel";
import { matchScore, youtubeId, type RecapSource } from "@/lib/recap-sources";

export function RecapSources() {
  const { data: me } = useRead((api) => api("auth/me").GET());
  const projectId = usePathname().match(/^\/movie-recap\/([0-9a-f-]{36})/)?.[1];
  const sources = me?.features.movie_recap;
  const terminal = me?.features.buddha_story_studio;
  if (!sources && !terminal) return null;

  function openDialog() {
    Dialog.show({
      dismissOnOutsideClick: false,
      className: "recap-sources-dialog !w-[min(94vw,640px)] !max-w-none !border !border-fg-3",
      content: ({ dismiss }) => (
        <div className="flex max-h-[min(85vh,760px)] flex-col gap-4">
          <SourceList onClose={dismiss} projectId={projectId} />
        </div>
      ),
    });
  }

  return (
    <div className="fixed top-1/2 right-0 z-30 flex -translate-y-1/2 flex-col overflow-hidden rounded-l-lg shadow-lg">
      {sources && (
        <Button
          variant="primary"
          onClick={openDialog}
          title="Video sources"
          aria-label="Video sources"
          className="!h-14 !w-7 !rounded-none !p-0"
        >
          <Bookmark size={16} />
        </Button>
      )}
      {sources && terminal && <div className="h-px bg-line-2" />}
      <DhammaCliTab />
    </div>
  );
}

function SourceList({ onClose, projectId }: { onClose: () => void; projectId?: string }) {
  // Spoosh builds the path even while disabled and throws on a missing id.
  const { data: project } = useRead((api) => api("movie-recaps/:id").GET({ params: { id: projectId ?? "none" } }), { enabled: !!projectId });
  const { data, loading, error } = useRead((api) => api("recap-sources").GET());
  const { trigger: create, loading: saving } = useWrite((api) => api("recap-sources").POST());
  const [url, setUrl] = useState("");
  const [picked, setUsed] = useState<boolean | null>(null);
  const used = picked ?? false;

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!url.trim() || saving) return;
    const result = await create({ body: { url } });
    if (result.error) {
      toast.error(result.error.error);
      return;
    }
    toast.success("Source saved");
    setUrl("");
    setUsed(false);
  }

  const all = data ?? [];
  const names = projectId && project ? [project.name, project.sourceFileName].filter(Boolean) : [];
  const scores = new Map(all.map((item) => [item.id, matchScore(item, names)]));
  // Opens on the tab holding this project's source. Set once, so marking it used does not move the tab.
  if (picked === null && data && (!projectId || project)) {
    const best = all.filter((item) => scores.get(item.id)! > 0).sort((a, b) => scores.get(b.id)! - scores.get(a.id)!)[0];
    setUsed(best?.used ?? false);
  }
  // Array sort is stable, so unmatched sources keep their newest-first order.
  const items = all.filter((item) => item.used === used).sort((a, b) => scores.get(b.id)! - scores.get(a.id)!);

  return (
    <>
      <div className="flex items-center justify-between">
        <span className="text-lg font-semibold text-fg">Video sources</span>
        <Button variant="ghost" onClick={onClose} aria-label="Close" className="!size-10 !p-0">
          <X size={20} />
        </Button>
      </div>
      <form onSubmit={save} className="flex gap-2">
        <Input className="min-w-0 flex-1 !h-11 !text-[15px]" placeholder="Paste a video link" value={url} onChange={(e) => setUrl(e.target.value)} />
        <LoadingButton type="submit" size="lg" variant="primary" loading={saving} className="!min-h-11 !px-5 !text-[15px]">
          <Plus size={18} /> Save
        </LoadingButton>
      </form>
      <div className="flex shrink-0 gap-1 rounded-[10px] border border-line bg-panel p-1">
        {[false, true].map((value) => (
          <Button key={String(value)} variant="ghost" onClick={() => setUsed(value)} className={`!min-h-10 flex-1 !justify-center !text-[15px] ${used === value ? "!bg-hover !text-fg" : "!text-fg-3"}`}>
            {value ? "Used" : "Unused"} {all.filter((item) => item.used === value).length}
          </Button>
        ))}
      </div>
      <div className="min-h-0 divide-y divide-line overflow-y-auto rounded-[10px] border border-line bg-panel">
        {loading && <p className="py-10 text-center text-[13px] text-fg-3">Loading…</p>}
        {error && <p className="py-10 text-center text-[13px] text-danger">{error.error}</p>}
        {!loading && !error && !items.length &&
          (used ? (
            <Empty icon={Check} title="Nothing used yet" hint="Links you mark as used move here." />
          ) : all.length ? (
            <Empty icon={Check} title="All used up" hint="Paste a new link to save it." />
          ) : (
            <Empty icon={Bookmark} title="No sources yet" hint="Paste a video link above to keep it for later." />
          ))}
        {items.map((item) => (
          <SourceRow key={item.id} item={item} current={scores.get(item.id)! > 0} />
        ))}
      </div>
    </>
  );
}

function Empty({ icon: Icon, title, hint }: { icon: LucideIcon; title: string; hint: string }) {
  return (
    <div className="flex flex-col items-center gap-1.5 px-4 py-10 text-center">
      <span className="mb-1 flex size-10 items-center justify-center rounded-full bg-hover text-fg-3">
        <Icon size={18} />
      </span>
      <p className="text-[13px] font-medium text-fg">{title}</p>
      <p className="text-xs text-fg-3">{hint}</p>
    </div>
  );
}

function SourceRow({ item, current }: { item: RecapSource; current: boolean }) {
  const { trigger: patch } = useWrite((api) => api("recap-sources/:id").PATCH());
  const { trigger: remove } = useWrite((api) => api("recap-sources/:id").DELETE());
  const [broken, setBroken] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const videoId = youtubeId(item.url);

  async function toggleUsed() {
    const result = await patch({
      params: { id: item.id },
      body: { used: !item.used },
      optimistic: (cache) =>
        cache("recap-sources").set((list) => list.map((row) => (row.id === item.id ? { ...row, used: !item.used } : row))),
    });
    if (result.error) toast.error(result.error.error);
    else toast.success(item.used ? "Moved to Unused" : "Moved to Used");
  }

  // The link is copied too, so it can be pasted if the site ignores the id.
  function openTranscript() {
    void copy();
    window.open(`https://www.youtube-transcript.io/videos?id=${videoId}`, "_blank", "noopener");
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(item.url);
      toast.success("Link copied");
    } catch {
      toast.error("Could not copy the link.");
    }
  }

  // Inline on purpose: GeckoUI has one dialog root, so ConfirmDialog would close the list.
  async function deleteSource() {
    const result = await remove({
      params: { id: item.id },
      optimistic: (cache) => cache("recap-sources").set((list) => list.filter((row) => row.id !== item.id)),
    });
    if (result.error) toast.error(result.error.error);
    else toast.success("Source deleted");
  }

  return (
    <div className={`relative flex gap-3 p-3 hover:bg-hover ${current ? "rounded-[9px] bg-accent-dim ring-1 ring-accent ring-inset" : ""}`}>
      <a href={item.url} target="_blank" rel="noreferrer" aria-label={`Open ${item.title || item.url}`} className="absolute inset-0" />
      <div className="flex aspect-video h-20 shrink-0 items-center justify-center overflow-hidden rounded-md bg-hover text-fg-3">
        {videoId && !broken ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={`https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`} alt="" className="size-full object-cover" onError={() => setBroken(true)} />
        ) : (
          <LinkIcon size={18} />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-[15px] leading-6 font-medium text-fg">{item.title || item.url}</p>
          {current && <span className="shrink-0 rounded-full bg-accent px-2 text-xs leading-6 font-medium text-on-accent">This project</span>}
        </div>
        {confirming ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="mr-auto text-[15px] text-fg-2">Delete this source?</span>
            <Button onClick={() => setConfirming(false)} className="relative !min-h-10 !px-4 !text-[15px]">
              Cancel
            </Button>
            <Button variant="danger" onClick={deleteSource} className="relative !min-h-10 !px-4 !text-[15px]">
              <Trash2 size={17} /> Delete
            </Button>
          </div>
        ) : (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {videoId && (
              <Button onClick={openTranscript} className="relative !min-h-10 !px-4 !text-[15px]">
                <FileText size={17} /> Transcript
              </Button>
            )}
            <Button onClick={copy} className="relative !min-h-10 !px-4 !text-[15px]">
              <Copy size={17} /> Copy
            </Button>
            <Button variant="ghost" onClick={toggleUsed} title={item.used ? "Mark unused" : "Mark used"} aria-label={item.used ? "Mark unused" : "Mark used"} className="relative ml-auto !size-10 !p-0 !text-fg-3 hover:!text-fg">
              {item.used ? <Undo2 size={19} /> : <CircleCheck size={19} />}
            </Button>
            <Button variant="ghost" onClick={() => setConfirming(true)} title="Delete" aria-label="Delete" className="relative !size-10 !p-0 !text-fg-3 hover:!text-danger">
              <Trash2 size={19} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
