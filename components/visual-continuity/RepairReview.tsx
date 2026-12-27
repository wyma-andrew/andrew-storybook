"use client";

import { useState } from "react";
import Image from "next/image";
import { Check, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/Button";

export type ReviewShot = { shotId: string; number: number; before: string; after: string; staleFinalImage: boolean };
type Choice = "keep" | "approve";
type Props = { shots: ReviewShot[]; movesPeople: boolean; onSave: (shotIds: string[]) => Promise<boolean>; dismiss: () => void };

/** Lets a person take or refuse a repair by looking at each shot. Nothing is saved before the button at the end. */
export function RepairReview({ shots, movesPeople, onSave, dismiss }: Props) {
  const [choices, setChoices] = useState<Record<string, Choice>>({});
  const [saving, setSaving] = useState(false);
  const approved = shots.filter((shot) => choices[shot.shotId] === "approve").map((shot) => shot.shotId);
  const undecided = shots.filter((shot) => !choices[shot.shotId]).length;
  const mixed = movesPeople && approved.length > 0 && approved.length + undecided < shots.length;
  async function save() {
    setSaving(true);
    if (await onSave(approved)) dismiss();
    else setSaving(false);
  }
  return <div className="space-y-4">
    <div>
      <h2 className="text-lg font-semibold">Review AI repair</h2>
      <p className="mt-1 text-sm text-fg-2">Choose for each shot. A shot you keep does not change.</p>
    </div>
    <div className="max-h-[65vh] space-y-3 overflow-y-auto">
      {shots.map(({ shotId, number, before, after, staleFinalImage }) => <section key={shotId} aria-label={`Shot ${number}`} className="space-y-3 rounded-lg border border-line bg-panel p-4">
        <h3 className="text-sm font-semibold">Shot {number}</h3>
        <div className="grid gap-3 sm:grid-cols-2">
          {([["keep", before, "Original", "Keep Original"], ["approve", after, "AI Repaired", "Approve Shot"]] as const).map(([choice, picture, title, label]) => {
            const chosen = choices[shotId] === choice;
            return <div key={choice} className="space-y-2">
              <Image unoptimized src={picture} alt={`Shot ${number}, ${title}`} width={640} height={360} className={`aspect-video w-full rounded-md border ${chosen ? "border-fg" : "border-line"}`} />
              <p className="text-xs text-fg-2">{title}</p>
              <Button variant={chosen ? "primary" : "secondary"} aria-pressed={chosen} disabled={saving} className="w-full" onClick={() => setChoices((current) => ({ ...current, [shotId]: choice }))}>{chosen && <Check size={14} />} {label}</Button>
            </div>;
          })}
        </div>
        {staleFinalImage && choices[shotId] === "approve" && <p className="text-xs text-warn">The final image of this shot will no longer match its 3D frame.</p>}
      </section>)}
    </div>
    {mixed && <p role="status" className="text-xs text-warn">A character will stand in a different place in the shots you keep. Check that the cut between them looks right.</p>}
    <div className="flex items-center justify-end gap-2">
      {undecided > 0 && <p className="mr-auto text-xs text-fg-2">{undecided} {undecided === 1 ? "shot" : "shots"} left to choose</p>}
      <Button disabled={saving} onClick={dismiss}>Cancel</Button>
      <Button variant="primary" disabled={saving || undecided > 0 || !approved.length} onClick={() => void save()}>{saving && <Loader2 size={14} className="animate-spin" />} {approved.length ? `Save ${approved.length} approved ${approved.length === 1 ? "shot" : "shots"}` : "Save approved shots"}</Button>
    </div>
  </div>;
}
