"use client";

import Link from "next/link";
import { ArrowLeft, Loader2, CircleCheck, CircleAlert, Pencil } from "lucide-react";
import { StoryControlsMenu } from "@/components/StoryControlsMenu";
import { MiniButton } from "@/components/ui/Button";
import { showRenameDialog } from "@/components/RenameDialog";
import { MobileNavButton } from "@/components/MobileNav";
import { useRead, useWrite } from "@/lib/spoosh";
import type { SaveStatus } from "@/components/ScriptEditor";

const TABS = [
  { key: "script", label: "1. Script" },
  { key: "assets", label: "2. Assets" },
  { key: "storyboard", label: "3. Storyboard" },
  // Not part of the three-step authoring flow — this is where the renders come
  // BACK from the external image tool, after the three steps have produced the
  // prompts. Numbered anyway, because an unnumbered fourth tab beside three
  // numbered ones reads as a settings page rather than the next thing you do.
  { key: "images", label: "4. Images" },
] as const;

export function ChapterHeader({
  storyId,
  storyTitle,
  active,
  saveStatus = "idle",
}: {
  storyId: string;
  storyTitle: string;
  active: (typeof TABS)[number]["key"];
  saveStatus?: SaveStatus;
}) {
  const { trigger: patchStory } = useWrite((api) => api("stories/:id").PATCH());
  const { data: story } = useRead((api) => api("stories/:id").GET({ params: { id: storyId } }));

  async function renameStory(next: string) {
    await patchStory({ params: { id: storyId }, body: { title: next }, invalidate: ["stories", `stories/${storyId}`] });
  }

  function openRenameDialog() {
    showRenameDialog({ heading: "Rename story", currentTitle: storyTitle, placeholder: "Story title", onSave: renameStory });
  }

  return (
    // Below `md` the three columns can't share a row — the tab pill alone is
    // wider than a phone — so the header stacks and the tabs scroll sideways.
    <header className="grid grid-cols-[1fr_auto] items-center gap-2 border-b border-line px-3 py-3 md:grid-cols-[1fr_auto_1fr] md:gap-4 md:px-5 md:py-3.5">
      <div className="flex min-w-0 items-center gap-2 text-[16px] font-medium">
        <MobileNavButton className="-ml-1" />
        <Link
          href="/stories"
          aria-label="Back to Stories"
          className="flex shrink-0 items-center justify-center rounded-md p-1 text-fg-2 hover:bg-hover hover:text-fg"
        >
          <ArrowLeft size={22} />
        </Link>
        <span className="min-w-0 truncate">{storyTitle}</span>
        <MiniButton ghost onClick={openRenameDialog} aria-label="Rename story">
          <Pencil size={13} />
        </MiniButton>
        {saveStatus === "saving" && <Loader2 size={15} className="shrink-0 animate-spin text-fg-3" aria-label="Saving" />}
        {saveStatus === "saved" && <CircleCheck size={15} className="shrink-0 text-ok" aria-label="Saved" />}
        {saveStatus === "error" && <CircleAlert size={15} className="shrink-0 text-danger" aria-label="Failed to save" />}
      </div>

      <nav className="col-span-2 flex justify-self-stretch gap-1 overflow-x-auto rounded-[10px] border border-line bg-panel-3 p-1 md:col-span-1 md:justify-self-center">
        {TABS.map((t) => (
          <Link
            key={t.key}
            href={`/stories/${storyId}/${t.key}`}
            className={`grow rounded-[7px] px-2 py-1 text-center text-[11px] font-medium whitespace-nowrap no-underline md:grow-0 md:px-4.5 md:py-1.5 md:text-sm ${
              active === t.key ? "bg-accent text-on-accent" : "text-fg-2 hover:bg-hover hover:text-fg"
            }`}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      <div className="col-start-2 row-start-1 flex items-center justify-end gap-3 md:col-start-3">
        {story && (
          <StoryControlsMenu
            storyId={storyId}
            storyTitle={story.title}
            currentStyleId={story.visualStyleId}
            currentAspectRatio={story.aspectRatio}
            currentRegion={story.region}
            currentMotionStyleId={story.motionStyleId}
            currentFormat={story.format}
          />
        )}
      </div>
    </header>
  );
}
