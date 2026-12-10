"use client";

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";
import { Body, Wrap } from "@/components/ui/Layout";
import { SkeletonRows } from "@/components/ui/Skeleton";
import { useRead } from "@/lib/spoosh";

export default function StoryPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: story, error } = useRead((api) => api("stories/:id").GET({ params: { id } }));

  useEffect(() => {
    if (!story) return;
    const status = story.chapters.at(-1)?.status;
    const tab = !status ? "script" : status === "done" ? "storyboard" : status;
    router.replace(`/stories/${id}/${tab}`);
  }, [story, id, router]);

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
