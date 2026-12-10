"use client";

import { createContext, useContext, useEffect, useRef, type ReactNode } from "react";
import { useParams } from "next/navigation";
import { useRead, useWrite } from "@/lib/spoosh";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { Body, Wrap } from "@/components/ui/Layout";

const StoryChapterContext = createContext<{ id: string; chapterId: string } | null>(null);

// A story has exactly one working chapter (see history/routing.md, 2026-12-10):
// the `chapters` table still holds the script, assets and storyboard, but the UI
// never shows it. The latest chapter (highest index) is the story's; one is created on
// first open.
export function StoryChapterProvider({ children }: { children: ReactNode }) {
  const { id } = useParams<{ id: string }>();
  const { data: story, error } = useRead((api) => api("stories/:id").GET({ params: { id } }));
  const { trigger: createChapter } = useWrite((api) => api("stories/:id/chapters").POST());
  const creating = useRef(false);

  const chapterId = story?.chapters.at(-1)?.id;

  useEffect(() => {
    if (!story || chapterId || creating.current) return;
    creating.current = true;
    createChapter({ params: { id }, body: {}, invalidate: [`stories/${id}`] });
  }, [story, chapterId, id, createChapter]);

  if (!chapterId) {
    return (
      <Body>
        <Wrap wide>
          {error ? (
            <p className="pt-6.5 text-sm text-fg-3">{error.error ?? "Could not load story."}</p>
          ) : (
            <SkeletonRows label="Loading story" />
          )}
        </Wrap>
      </Body>
    );
  }

  return <StoryChapterContext.Provider value={{ id, chapterId }}>{children}</StoryChapterContext.Provider>;
}

export function useStoryChapter() {
  const value = useContext(StoryChapterContext);
  if (!value) throw new Error("useStoryChapter must be used inside StoryChapterProvider");
  return value;
}
