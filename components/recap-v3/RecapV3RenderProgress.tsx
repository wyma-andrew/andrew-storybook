"use client";

import type { RecapV3Project } from "@/lib/api/types";
import { RECAP_V3_RENDER_STEPS, RECAP_V3_SCRIPT_STEPS } from "@/lib/constants/recap-v3";
import { recapV3RenderStepStates, recapV3ScriptStepStates } from "@/lib/recap-v3";
import { SegmentedProgress } from "./SegmentedProgress";

// The render's stages as bars, so a run that takes minutes shows how far
// through it is rather than one line of changing text.
//
// Every state is read from the project row the client already polls, so the bar
// cannot drift from the status label beside it.

// What the counted stages are counting. A stage missing from here reports no
// bar rather than an unlabelled one — a number with no noun is worse than none.
const COUNTED: Partial<Record<NonNullable<RecapV3Project["renderStage"]>, { label: string; unit?: string }>> = {
  downloading_source: { label: "Source downloaded", unit: "MB" },
  writing_script: { label: "Blocks divided" },
  synthesizing_narration: { label: "Narration beats spoken" },
  rendering_segments: { label: "Beats cut" },
};

/**
 * The same bar for both long runs, because they report the same stages.
 *
 * `phase` picks which one: the script run stops before anything is cut, so it
 * shows only the steps up to the narration it speaks in order to measure it, and
 * reads its own status columns. Sharing the component is what keeps the two from
 * drifting into different-looking progress for the same pipeline.
 */
export function RecapV3RenderProgress({
  project,
  phase = "render",
}: {
  project: RecapV3Project;
  phase?: "render" | "script";
}) {
  const script = phase === "script";
  const status = script ? project.scriptStatus : project.renderStatus;
  const stage = script ? project.scriptStage : project.renderStage;
  const states = script
    ? recapV3ScriptStepStates({ status: project.scriptStatus, stage: project.scriptStage })
    : recapV3RenderStepStates({
        status: project.renderStatus,
        stage: project.renderStage,
        isMock: project.renderIsMock,
      });
  const steps: readonly { id: string; label: string }[] = script ? RECAP_V3_SCRIPT_STEPS : RECAP_V3_RENDER_STEPS;
  // These counters are written AFTER each beat finishes, so `current` is how
  // many are done — not the one in flight. The bar can read it straight.
  const counted = stage ? COUNTED[stage] : undefined;
  const label = counted?.label;
  const total = (script ? project.scriptProgressTotal : project.renderProgressTotal) ?? 0;
  const done = (script ? project.scriptProgressCurrent : project.renderProgressCurrent) ?? 0;
  const counting = Boolean(label) && total > 0 && status === "running";

  return (
    <SegmentedProgress
      steps={steps}
      states={states}
      fraction={counting ? done / total : null}
      caption={counting ? `${label} ${done} of ${total}${counted?.unit ? ` ${counted.unit}` : ""}` : undefined}
      running={status === "running"}
    />
  );
}
