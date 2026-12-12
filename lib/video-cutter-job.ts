import { NextResponse } from "next/server";
import { cutterJobRunning, mapCutterProject, type CutterProject } from "./video-cutter";
import type { CutterProgressFn } from "./video-cutter-render";
import type { supabaseRoute } from "./supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;

const PROGRESS_WRITE_INTERVAL_MS = 1500;

// Kept on globalThis so dev hot reloads do not lose a running cut's controller.
// Cancelling only reaches a cut running in this same server process.
const controllers = ((globalThis as { __cutterJobs?: Map<string, AbortController> }).__cutterJobs ??= new Map());

export function cancelCutterJob(id: string) {
  const controller = controllers.get(id);
  controller?.abort();
  return Boolean(controller);
}

// The cut runs inside its request and records stage/progress on the row for
// the editor to poll.
export async function runCutterJob(
  db: Db,
  id: string,
  work: (project: CutterProject, progress: CutterProgressFn, signal: AbortSignal) => Promise<Record<string, unknown>>
) {
  const { data: row } = await db.from("cutter_projects").select("*").eq("id", id).single();
  if (!row) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (cutterJobRunning(row)) return NextResponse.json({ error: "A cut is still running." }, { status: 409 });
  if (row.source_upload_status !== "ready") return NextResponse.json({ error: "Upload the video first." }, { status: 409 });

  const claimed = await db.from("cutter_projects")
    .update({ job_status: "running", job_stage: null, job_progress: 0, job_error: null, updated_at: new Date().toISOString() })
    .eq("id", id).eq("updated_at", row.updated_at).select("*").maybeSingle();
  if (claimed.error) return NextResponse.json({ error: claimed.error.message }, { status: 500 });
  if (!claimed.data) return NextResponse.json({ error: "A cut is still running." }, { status: 409 });

  const controller = new AbortController();
  controllers.set(id, controller);
  let lastWrite = 0;
  let writes = Promise.resolve();
  const progress: CutterProgressFn = (stage, fraction) => {
    if (Date.now() - lastWrite < PROGRESS_WRITE_INTERVAL_MS) return;
    lastWrite = Date.now();
    writes = writes.then(async () => {
      await db.from("cutter_projects").update({ job_stage: stage, job_progress: fraction, updated_at: new Date().toISOString() })
        .eq("id", id).eq("job_status", "running");
    });
  };
  try {
    const patch = await work(mapCutterProject(claimed.data), progress, controller.signal);
    await writes;
    const saved = await db.from("cutter_projects")
      .update({ ...patch, job_status: "done", job_stage: null, job_progress: null, job_error: null, updated_at: new Date().toISOString() })
      .eq("id", id).select("*").single();
    if (saved.error || !saved.data) throw saved.error ?? new Error("Could not save the result.");
    return NextResponse.json(mapCutterProject(saved.data));
  } catch (error) {
    await writes;
    if (controller.signal.aborted) {
      await db.from("cutter_projects")
        .update({ job_status: "idle", job_stage: null, job_progress: null, job_error: null, updated_at: new Date().toISOString() })
        .eq("id", id);
      return NextResponse.json({ error: "Cancelled." }, { status: 409 });
    }
    const message = error instanceof Error ? error.message.slice(-1500) : "The cut failed.";
    await db.from("cutter_projects")
      .update({ job_status: "failed", job_stage: null, job_progress: null, job_error: message, updated_at: new Date().toISOString() })
      .eq("id", id);
    return NextResponse.json({ error: message }, { status: 500 });
  } finally {
    controllers.delete(id);
  }
}
