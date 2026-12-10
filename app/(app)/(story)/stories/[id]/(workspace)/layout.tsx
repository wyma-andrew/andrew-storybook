import type { ReactNode } from "react";
import { StoryChapterProvider } from "@/components/StoryChapterProvider";

export default function StoryWorkspaceLayout({ children }: { children: ReactNode }) {
  return <StoryChapterProvider>{children}</StoryChapterProvider>;
}
