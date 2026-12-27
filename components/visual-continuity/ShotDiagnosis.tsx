"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { Copy as CopyIcon, Loader2, SearchCheck, Sparkles } from "lucide-react";
import { toast } from "@geckoui/geckoui";
import { Button } from "@/components/ui/Button";
import type { BlockingProject } from "@/lib/3d-blocking-project";
import { repairScope, type Diagnosis } from "@/lib/production-3d/diagnose";
import { diagnoseInWorker, repairInWorker } from "@/lib/production-3d/diagnosis-client";
import { bugReport, explainCause } from "@/lib/production-3d/diagnosis-report";
import type { Production } from "@/lib/production-3d/model";
import { drawShot } from "@/lib/production-3d/observe";
import { sceneOf, spaceOf, type Result } from "@/lib/production-3d/repair";
import type { Change } from "@/lib/production-3d/repair-contract";
import { useWrite } from "@/lib/spoosh";

type Picture = { shotId: string; before: string; after: string };
type Props = {
  project: BlockingProject; production: Production; sceneId: string; busy: boolean;
  log: (message: string) => void; onApprove: (changes: Change[]) => Promise<boolean>;
};

function describeChange(production: Production, sceneId: string, { target, id, field, value }: Change) {
  const scene = sceneOf(production, sceneId);
  if (target === "shot") return `Shot ${scene.shots.findIndex((shot) => shot.id === id) + 1} view: ${value}`;
  const actor = scene.actors.find((item) => item.characterId === id)!;
  const old = actor[field as "partId" | "placement" | "pose"];
  const partName = (partId: string) => spaceOf(production, scene)?.parts.find((part: { id: string }) => part.id === partId)?.name ?? partId;
  const show = (text: string) => field === "partId" ? partName(text) : text;
  return `${production.characters.find((item) => item.id === id)?.name ?? id} ${field === "partId" ? "location part" : field}: ${show(old)} → ${show(value)}`;
}

/** Finds why a scene is not ready, and lets a person ask for a repair. Mount with a key of scene and revision, so a result never outlives its plan. */
export function ShotDiagnosis({ project, production, sceneId, busy, log, onApprove }: Props) {
  const { trigger, abort } = useWrite((api) => api("visual-continuity/production").POST());
  const [working, setWorking] = useState<"" | "diagnosing" | "repairing">("");
  const [diagnoses, setDiagnoses] = useState<Diagnosis[] | null>(null);
  const [repair, setRepair] = useState<Result | null>(null);
  const [pictures, setPictures] = useState<Picture[]>([]);
  const [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function work(kind: "diagnosing" | "repairing", job: (signal: AbortSignal) => Promise<void>) {
    if (controller.current) return;
    const own = new AbortController();
    controller.current = own;
    own.signal.addEventListener("abort", () => abort());
    setWorking(kind);
    setError("");
    try { await job(own.signal); }
    catch (reason) {
      if (own.signal.aborted) { if (kind === "repairing") log("AI repair stopped. Nothing was changed."); }
      else setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      controller.current = null;
      setWorking("");
    }
  }
  const diagnose = () => work("diagnosing", async (signal) => {
    setRepair(null);
    setDiagnoses(await diagnoseInWorker({ production, sceneId }, signal));
  });
  const createRepair = () => work("repairing", async (signal) => {
    const scope = diagnoses && repairScope(diagnoses);
    if (!scope) return;
    setRepair(null);
    const ask = async (prompt: string) => {
      signal.throwIfAborted();
      log("Asking Terminal CLI for a scene repair…");
      const { data, error } = await trigger({ body: { projectId: project.id, revision: project.revision, action: "repair", sceneId, prompt }, invalidate: false });
      signal.throwIfAborted();
      if (!data?.patch) throw Error(error?.error ?? "The repair request failed.");
      return data.patch;
    };
    const result = await repairInWorker({ project: { id: project.id, revision: project.revision, production }, sceneId, scope }, ask, signal);
    const { candidate } = result;
    if (candidate) {
      const after = { ...production, scenes: production.scenes.map((scene) => scene.id === sceneId ? candidate.scene : scene) };
      setPictures(candidate.affectedShotIds.map((shotId) => ({ shotId, before: drawShot(production, sceneId, shotId, 640).png, after: drawShot(after, sceneId, shotId, 640).png })));
    }
    log(candidate ? "Repair candidate passed the checks. Waiting for approval." : "No repair passed the checks. Nothing was changed.");
    setRepair(result);
  });
  function copyReport(diagnosis: Diagnosis) {
    void navigator.clipboard.writeText(bugReport(production, sceneId, diagnosis)).then(() => toast.success("Bug report copied"), () => toast.error("Could not copy the bug report"));
  }

  const scene = sceneOf(production, sceneId), candidate = repair?.candidate;
  const shotNumber = (shotId: string) => scene.shots.findIndex((shot) => shot.id === shotId) + 1;
  return <section aria-label="Diagnosis" className="space-y-3 rounded-md border border-line bg-sunken p-3 text-xs">
    <div className="flex items-center justify-between gap-2">
      <h3 className="font-semibold">Diagnosis <span className="block font-normal text-fg-2">Experimental</span></h3>
      {working ? <Button size="sm" className="shrink-0 whitespace-nowrap" onClick={() => controller.current?.abort()}><Loader2 size={13} className="animate-spin" /> Stop</Button>
        : <Button size="sm" className="shrink-0 whitespace-nowrap" disabled={busy} onClick={() => void diagnose()}><SearchCheck size={13} /> {diagnoses ? "Check again" : "Find the cause"}</Button>}
    </div>
    <p role="status" className="text-fg-2">{working === "diagnosing" ? "Checking the scene in the background. Some scenes take over a minute." : working === "repairing" ? "AI is preparing a change, and each one is checked in 3D. At most two requests." : !diagnoses ? "Finds why this scene is not ready. Uses no AI and changes nothing." : !diagnoses.length ? "No problem was found in this scene." : ""}</p>
    {error && <p role="alert" className="text-danger">{error}</p>}
    {diagnoses && diagnoses.length > 0 && <ul className="space-y-2">{diagnoses.map((diagnosis, index) => {
      const { title, next } = explainCause(diagnosis);
      return <li key={index} className="space-y-1 rounded-md border border-line bg-panel p-3">
        <p className="font-semibold">{title}<span className="font-normal text-fg-2"> · {diagnosis.shotIds.length === 1 ? "Shot" : "Shots"} {diagnosis.shotIds.map(shotNumber).join(", ")}</span></p>
        {diagnosis.evidence.map((text) => <p key={text} className="break-words">{text}</p>)}
        <p className="text-fg-2">{next}</p>
        {diagnosis.cause === "code" && <Button size="sm" onClick={() => copyReport(diagnosis)}><CopyIcon size={13} /> Copy bug report</Button>}
      </li>;
    })}</ul>}
    {diagnoses && repairScope(diagnoses) && !candidate && <Button variant="primary" size="sm" className="w-full" disabled={busy || Boolean(working)} onClick={() => void createRepair()}><Sparkles size={13} /> {repair ? "Try AI repair again" : "Create AI repair"}</Button>}
    {repair && !candidate && <p className="text-warn">No change passed the checks, so the plan stays as it is. {repair.detail}</p>}
    {candidate && <div className="space-y-3 rounded-md border border-line-2 bg-panel p-3">
      <p className="font-semibold">Proposed change <span className="font-normal text-fg-2">· Not saved</span></p>
      <ul className="list-disc space-y-1 pl-4">{candidate.changes.map((change) => <li key={change.target + change.id + change.field} className="break-words">{describeChange(production, sceneId, change)}</li>)}</ul>
      <p className="break-words text-fg-2">{candidate.reason}</p>
      {pictures.map(({ shotId, before, after }) => <figure key={shotId} className="space-y-1">
        <figcaption className="text-fg-2">Shot {shotNumber(shotId)}: before, after</figcaption>
        <div className="grid gap-1">
          <Image unoptimized src={before} alt={`Shot ${shotNumber(shotId)} before`} width={640} height={360} className="aspect-video w-full rounded border border-line" />
          <Image unoptimized src={after} alt={`Shot ${shotNumber(shotId)} after`} width={640} height={360} className="aspect-video w-full rounded border border-line" />
        </div>
      </figure>)}
      {candidate.newNotes.length > 0 && <div><p className="text-warn">New notes to check</p><ul className="list-disc pl-4">{candidate.newNotes.map((note) => <li key={note} className="break-words">{note}</li>)}</ul></div>}
      {candidate.staleFinalImages.length > 0 && <p className="text-warn">Final images of shots {candidate.staleFinalImages.map(shotNumber).join(", ")} will no longer match the 3D frame.</p>}
      {candidate.unknownProvenance && <p className="text-fg-2">Edits made by hand before this feature are not marked. Check that this change does not undo yours.</p>}
      <div className="flex gap-2">
        <Button variant="primary" size="sm" disabled={busy || Boolean(working)} onClick={() => void onApprove(candidate.changes)}>Approve and save</Button>
        <Button size="sm" disabled={busy} onClick={() => setRepair(null)}>Discard</Button>
      </div>
    </div>}
  </section>;
}
