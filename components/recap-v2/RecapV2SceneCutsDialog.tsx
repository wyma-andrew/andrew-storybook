"use client";

import { Dialog } from "@geckoui/geckoui";
import { Button as AppButton } from "@/components/ui/Button";
import { useRead } from "@/lib/spoosh";

function formatAt(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  return `${String(minutes).padStart(2, "0")}:${(seconds - minutes * 60).toFixed(1).padStart(4, "0")}`;
}

export function showRecapV2SceneCuts(projectId: string) {
  Dialog.show({
    className: "!max-w-lg",
    content: ({ dismiss }) => <SceneCutsDialog projectId={projectId} dismiss={dismiss} />,
  });
}

function SceneCutsDialog({ projectId, dismiss }: { projectId: string; dismiss: () => void }) {
  const { data, loading, error } = useRead(
    (api) => api("recap-v2-projects/:id/scene-cuts").GET({ params: { id: projectId } }),
    { staleTime: 0 }
  );
  const cuts = data?.cuts ?? null;
  const bounds = cuts && data ? [0, ...cuts, data.sourceDurationS] : [];
  const shots = bounds.slice(1).map((end, index) => ({ startS: bounds[index], endS: end }));

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-base font-semibold">Scene cuts</h2>
        <p className="mt-1 text-sm text-fg-3">
          {loading
            ? "Loading…"
            : error
              ? "Could not load the scene cuts."
              : cuts
                ? `${shots.length} shots, found by scene detection during Auto read. Clips are cut on these edits.`
                : "No scene cuts for this video. Run Auto-generate from video to detect them; until then clips use the fixed 3s / 1s cadence."}
        </p>
      </div>
      {cuts && (
        <div className="max-h-96 overflow-y-auto rounded-lg border border-line">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-panel-2 text-left text-xs text-fg-3">
              <tr>
                <th className="px-3 py-2 font-medium">#</th>
                <th className="px-3 py-2 font-medium">Start</th>
                <th className="px-3 py-2 font-medium">End</th>
                <th className="px-3 py-2 text-right font-medium">Length</th>
              </tr>
            </thead>
            <tbody>
              {shots.map((shot, index) => (
                <tr key={index} className="border-t border-line">
                  <td className="px-3 py-1.5 text-fg-3">{index + 1}</td>
                  <td className="px-3 py-1.5 tabular-nums">{formatAt(shot.startS)}</td>
                  <td className="px-3 py-1.5 tabular-nums">{formatAt(shot.endS)}</td>
                  <td className="px-3 py-1.5 text-right tabular-nums">{(shot.endS - shot.startS).toFixed(1)}s</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="flex justify-end">
        <AppButton variant="secondary" onClick={dismiss}>Close</AppButton>
      </div>
    </div>
  );
}
