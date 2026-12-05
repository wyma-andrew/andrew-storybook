"use client";

import type { RecapV3Project } from "@/lib/api/types";
import { RECAP_V3_TRANSCRIPT_STEPS } from "@/lib/constants/recap-v3";
import { recapV3TranscriptStepStates } from "@/lib/recap-v3";
import { SegmentedProgress } from "./SegmentedProgress";

const COUNT_LABEL: Record<string, (current: number, total: number) => string> = {
  detecting_scenes: (current, total) => `Extracting keyframes ${current} of ${total} scenes`,
  describing_scenes: (current, total) => `Describing scenes ${current} of ${total}`,
  translating: (current, total) => `Retelling passage ${current} of ${total}`,
};

export function RecapV3TranscriptProgress({ project }: { project: RecapV3Project }) {
  const states = recapV3TranscriptStepStates({
    status: project.transcriptStatus,
    stage: project.transcriptStage,
    storyOnly: project.transcriptStoryOnly,
    dialogueOnly: project.transcriptDialogueOnly,
  });
  const total = project.transcriptProgressTotal ?? 0;
  const done = project.transcriptProgressCurrent ?? 0;
  const counting = COUNT_LABEL[project.transcriptStage ?? ""] !== undefined && total > 0;
  // A retold passage is reported while in flight, so the finished ones sit
  // behind it plus how far into it the stream is; scene counters are already
  // counts of finished work.
  const retelling = project.transcriptStage === "translating";
  const fraction = !counting ? null : retelling ? (done + (project.transcriptProgressPartial ?? 0) / 100) / total : done / total;
  const caption = counting ? COUNT_LABEL[project.transcriptStage ?? ""](retelling ? done + 1 : done, total) : undefined;

  return <SegmentedProgress steps={RECAP_V3_TRANSCRIPT_STEPS} states={states} fraction={fraction} caption={caption} running={project.transcriptStatus === "running"} />;
}
