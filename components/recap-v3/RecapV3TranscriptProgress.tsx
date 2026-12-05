"use client";

import { Check, Loader2, Minus, X } from "lucide-react";
import type { RecapV3Project } from "@/lib/api/types";
import { RECAP_V3_TRANSCRIPT_STEPS } from "@/lib/constants/recap-v3";
import { recapV3TranscriptStepStates, type RecapV3StepState } from "@/lib/recap-v3";

// The transcript run's stages as a stepper, plus a real bar for the stages that
// can count themselves: keyframes extracted, scenes described, passages retold.
// Every other stage is one opaque wait, so no percentage is invented for it —
// a bar that fakes its own progress is worse than no bar.

const COUNT_LABEL: Record<string, (current: number, total: number) => string> = {
  detecting_scenes: (current, total) => `Extracting keyframes ${current} of ${total} scenes`,
  describing_scenes: (current, total) => `Describing scenes ${current} of ${total}`,
  translating: (current, total) => `Retelling passage ${current} of ${total}`,
};

const DOT: Record<RecapV3StepState, string> = {
  done: "border-ok bg-ok text-panel",
  active: "border-accent bg-accent-dim text-fg",
  failed: "border-danger bg-danger text-panel",
  skipped: "border-line-2 bg-panel text-fg-3",
  pending: "border-line-2 bg-panel text-fg-3",
};

const LABEL: Record<RecapV3StepState, string> = {
  done: "text-fg-2",
  active: "text-fg font-medium",
  failed: "text-danger font-medium",
  skipped: "text-fg-3 line-through",
  pending: "text-fg-3",
};

function StepIcon({ state, index }: { state: RecapV3StepState; index: number }) {
  if (state === "done") return <Check size={13} strokeWidth={3} />;
  if (state === "failed") return <X size={13} strokeWidth={3} />;
  if (state === "skipped") return <Minus size={13} strokeWidth={3} />;
  if (state === "active") return <Loader2 size={13} className="animate-spin" />;
  return <span className="text-[10px] font-semibold tabular-nums">{index + 1}</span>;
}

export function RecapV3TranscriptProgress({ project }: { project: RecapV3Project }) {
  const states = recapV3TranscriptStepStates({
    status: project.transcriptStatus,
    stage: project.transcriptStage,
    storyOnly: project.transcriptStoryOnly,
    dialogueOnly: project.transcriptDialogueOnly,
  });
  // V3 only reads speech (history/recap-v3.md), so the scene and story stages
  // never run there and are not shown at all.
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
      <ol className="flex w-full items-start">
        {steps.map((step, index) => {
          const state = states[step.id];
          // A connector is filled when the step on EITHER side of it has been
          // reached, so the line never runs ahead of the dot it leads to.
          const reached = (id: string) => ["done", "active", "failed"].includes(states[id]);
          const previousFilled = index > 0 && reached(step.id);
          const nextFilled = index < steps.length - 1 && reached(steps[index + 1].id);
          return (
            <li key={step.id} className="flex min-w-0 flex-1 flex-col items-center gap-1.5">
              <div className="flex w-full items-center">
                <div className={`h-px flex-1 ${index === 0 ? "bg-transparent" : previousFilled ? "bg-ok" : "bg-line-2"}`} />
                <div className={`flex size-5 shrink-0 items-center justify-center rounded-full border ${DOT[state]}`} aria-hidden>
                  <StepIcon state={state} index={index} />
                </div>
                <div className={`h-px flex-1 ${index === steps.length - 1 ? "bg-transparent" : nextFilled ? "bg-ok" : "bg-line-2"}`} />
              </div>
              <span className={`w-full truncate px-0.5 text-center text-[11px] ${LABEL[state]}`} title={step.label}>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>

      {counting && (
        <div className="mt-4" aria-live="polite">
          <div className="mb-1.5 flex justify-between text-xs text-fg-2">
            <span>{label}</span>
            <span className="tabular-nums">{Math.round(fraction * 100)}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-chip">
            <div className="h-full rounded-full bg-accent transition-[width]" style={{ width: `${fraction * 100}%` }} />
          </div>
        </div>
      )}
    </div>
  );
}
