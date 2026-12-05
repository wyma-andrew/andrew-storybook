"use client";

import type { RecapV3Project } from "@/lib/api/types";
import { RECAP_V3_TRANSCRIPT_STEPS } from "@/lib/constants/recap-v3";
import { recapV3TranscriptStepStates, type RecapV3StepState } from "@/lib/recap-v3";

// One bar per stage. A stage that can count itself (keyframes, scenes,
// passages) fills its bar for real; every other stage is one opaque wait and
// shows a moving buffer instead of an invented percentage.

// Stripes are the accent blended a quarter of the way into the panel, so they
// read as motion without flickering against the solid fill. Written out whole:
// Tailwind only generates a class it finds as literal text.
const STRIPES =
  "bg-[linear-gradient(45deg,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_25%,transparent_25%,transparent_50%,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_50%,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_75%,transparent_75%,transparent)] bg-size-[16px_16px] animate-stripes";

const COUNT_LABEL: Record<string, (current: number, total: number) => string> = {
  detecting_scenes: (current, total) => `Extracting keyframes ${current} of ${total} scenes`,
  describing_scenes: (current, total) => `Describing scenes ${current} of ${total}`,
  translating: (current, total) => `Retelling passage ${current} of ${total}`,
};

const BAR: Record<RecapV3StepState, string> = {
  done: "bg-ok",
  active: "bg-chip",
  failed: "bg-danger",
  skipped: "bg-chip",
  pending: "bg-chip",
};

const LABEL: Record<RecapV3StepState, string> = {
  done: "text-fg-2",
  active: "text-fg font-medium",
  failed: "text-danger font-medium",
  skipped: "text-fg-3",
  pending: "text-fg-3",
};

export function RecapV3TranscriptProgress({ project }: { project: RecapV3Project }) {
  const states = recapV3TranscriptStepStates({
    status: project.transcriptStatus,
    stage: project.transcriptStage,
    storyOnly: project.transcriptStoryOnly,
    dialogueOnly: project.transcriptDialogueOnly,
  });
  const steps = RECAP_V3_TRANSCRIPT_STEPS.filter((step) => states[step.id] !== "skipped");
  const total = project.transcriptProgressTotal ?? 0;
  const done = project.transcriptProgressCurrent ?? 0;
  const counting = COUNT_LABEL[project.transcriptStage ?? ""] !== undefined && total > 0;
  // A retold passage is reported while in flight, so the finished ones sit
  // behind it plus how far into it the stream is; scene counters are already
  // counts of finished work.
  const retelling = project.transcriptStage === "translating";
  const fraction = !counting ? 0 : retelling ? (done + (project.transcriptProgressPartial ?? 0) / 100) / total : done / total;
  const label = counting ? COUNT_LABEL[project.transcriptStage ?? ""](retelling ? done + 1 : done, total) : "";

  return (
    <div>
      <ol className="flex w-full gap-1.5">
        {steps.map((step) => {
          const state = states[step.id];
          return (
            <li key={step.id} className="min-w-0 flex-1">
              <span className={`mb-1 block truncate text-[11px] ${LABEL[state]}`} title={step.label}>
                {step.label}
              </span>
              <div className={`relative h-2 overflow-hidden rounded-sm ${BAR[state]}`}>
                {state === "active" &&
                  (counting ? (
                    <div className={`h-full rounded-sm bg-accent transition-[width] ${STRIPES}`} style={{ width: `${fraction * 100}%` }} />
                  ) : (
                    <div className="absolute inset-y-0 left-0 w-2/5 rounded-sm bg-accent animate-indeterminate" />
                  ))}
              </div>
            </li>
          );
        })}
      </ol>

      {counting && (
        <div className="mt-2 flex justify-between text-xs text-fg-2" aria-live="polite">
          <span>{label}</span>
          <span className="tabular-nums">{Math.round(fraction * 100)}%</span>
        </div>
      )}
    </div>
  );
}
