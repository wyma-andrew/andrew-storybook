"use client";

import type { RecapV3StepState } from "@/lib/recap-v3";

// Every V3 progress display: one bar per stage, side by side. A finished stage
// is green, a failed one red. The stage in flight fills for real when it can
// count itself, and otherwise shows a moving buffer instead of an invented
// percentage. Skipped stages are not shown at all.

// The accent blended a quarter of the way into the panel, so the stripes read
// as motion without flickering against the solid fill. Written out whole:
// Tailwind only generates a class it finds as literal text.
const STRIPES =
  "bg-[linear-gradient(45deg,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_25%,transparent_25%,transparent_50%,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_50%,color-mix(in_oklab,var(--color-accent)_75%,var(--color-panel))_75%,transparent_75%,transparent)] bg-size-[16px_16px] animate-stripes";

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

/** `fraction` 0–1 fills the bar; `null` shows the moving buffer. */
export function ProgressFill({ fraction }: { fraction: number | null }) {
  return fraction === null ? (
    <div className="absolute inset-y-0 left-0 w-2/5 rounded-sm bg-accent animate-indeterminate" />
  ) : (
    <div
      className={`h-full rounded-sm bg-accent transition-[width] ${STRIPES}`}
      style={{ width: `${Math.max(0, Math.min(1, fraction)) * 100}%` }}
    />
  );
}

export function ProgressCaption({ text, fraction }: { text: string; fraction: number }) {
  return (
    <div className="mt-2 flex justify-between text-xs text-fg-2" aria-live="polite">
      <span>{text}</span>
      <span className="tabular-nums">{Math.round(fraction * 100)}%</span>
    </div>
  );
}

export function SegmentedProgress({
  steps,
  states,
  fraction,
  caption,
  running = false,
}: {
  steps: readonly { id: string; label: string }[];
  states: Record<string, RecapV3StepState>;
  /** How far the active stage is, when it can count itself. */
  fraction: number | null;
  /** Shown under the bars while the active stage counts. */
  caption?: string;
  /** The run has started; before its first stage is written, the first bar buffers. */
  running?: boolean;
}) {
  const shown = steps.filter((step) => states[step.id] !== "skipped");
  const waiting = running && shown.every((step) => states[step.id] === "pending");
  return (
    <div>
      <ol className="flex w-full gap-1.5">
        {shown.map((step, index) => {
          const state = waiting && index === 0 ? "active" : states[step.id];
          return (
            <li key={step.id} className="min-w-0 flex-1">
              <span className={`mb-1 block truncate text-[11px] ${LABEL[state]}`} title={step.label}>
                {step.label}
              </span>
              <div className={`relative h-2 overflow-hidden rounded-sm ${BAR[state]}`}>
                {state === "active" && <ProgressFill fraction={waiting ? null : fraction} />}
              </div>
            </li>
          );
        })}
      </ol>
      {waiting ? (
        <p className="mt-2 text-xs text-fg-2" aria-live="polite">Waiting to start…</p>
      ) : (
        caption && fraction !== null && <ProgressCaption text={caption} fraction={fraction} />
      )}
    </div>
  );
}

/** A single counted bar (an upload), in the same style. */
export function SingleProgress({ label, fraction }: { label: string; fraction: number }) {
  return (
    <div>
      <div className="relative h-2 overflow-hidden rounded-sm bg-chip">
        <ProgressFill fraction={fraction} />
      </div>
      <ProgressCaption text={label} fraction={fraction} />
    </div>
  );
}
