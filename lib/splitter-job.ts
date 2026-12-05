import { NextResponse } from "next/server";
import { mapSplitterProject, splitterJobRunning, type SplitterProject } from "./splitter";
import type { supabaseRoute } from "./supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;

const PROGRESS_WRITE_INTERVAL_MS = 1500;

// A null fraction is a stage that cannot be measured (a single ffmpeg pass);
// the editor shows it as an indeterminate bar.
export type SplitterJobProgress = (stage: string, fraction: number | null) => void;

// "Part 3/24" and "Part 4/24" are one stage; only a new stage skips the throttle.
function stageKey(stage: string) {
  return stage.replace(/\s*\d+\/\d+$/, "");
}

// Plan and split share one job slot per project: each runs inside its request
// and records stage/progress on the row for the editor to poll.
export async function runSplitterJob(
  db: Db,
  id: string,
  work: (project: SplitterProject, progress: SplitterJobProgress) => Promise<Record<string, unknown>>
) {
  const { data: row } = await db.from("splitter_projects").select("*").eq("id", id).single();
  if (!row) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (splitterJobRunning(row)) return NextResponse.json({ error: "Another step is still running." }, { status: 409 });
  const project = mapSplitterProject(row);
  if (project.sourceUploadStatus !== "ready") return NextResponse.json({ error: "Upload the video first." }, { status: 409 });

  const claimed = await db.from("splitter_projects")
    .update({ job_status: "running", job_stage: null, job_progress: 0, job_error: null, updated_at: new Date().toISOString() })
    .eq("id", id).eq("updated_at", row.updated_at).select("*").maybeSingle();
  if (claimed.error) return NextResponse.json({ error: claimed.error.message }, { status: 500 });
  if (!claimed.data) return NextResponse.json({ error: "Another step is still running." }, { status: 409 });

  // A new stage is written at once; repeats within the interval are coalesced
  // into one trailing write, so the last value always lands.
  let lastWrite = 0;
  let lastStage: string | null = null;
  let pending: { stage: string; fraction: number | null } | null = null;
  let timer: ReturnType<typeof setTimeout> | null = null;
  let writes = Promise.resolve();
  const write = (stage: string, fraction: number | null) => {
    lastWrite = Date.now();
    lastStage = stageKey(stage);
    writes = writes.then(async () => {
      await db.from("splitter_projects").update({ job_stage: stage, job_progress: fraction, updated_at: new Date().toISOString() })
        .eq("id", id).eq("job_status", "running");
    });
  };
  const progress: SplitterJobProgress = (stage, fraction) => {
    if (stageKey(stage) !== lastStage) {
      if (timer) { clearTimeout(timer); timer = null; }
      pending = null;
      write(stage, fraction);
      return;
    }
    pending = { stage, fraction };
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      if (pending) write(pending.stage, pending.fraction);
      pending = null;
    }, Math.max(0, PROGRESS_WRITE_INTERVAL_MS - (Date.now() - lastWrite)));
  };
  const settle = async () => {
    if (timer) clearTimeout(timer);
    timer = null;
    pending = null;
    await writes;
  };
  try {
    const patch = await work(mapSplitterProject(claimed.data), progress);
    await settle();
    const saved = await db.from("splitter_projects")
      .update({ ...patch, job_status: "done", job_stage: null, job_progress: null, job_error: null, updated_at: new Date().toISOString() })
      .eq("id", id).select("*").single();
    if (saved.error || !saved.data) throw saved.error ?? new Error("Could not save the result.");
    return NextResponse.json(mapSplitterProject(saved.data));
  } catch (error) {
    await settle();
    const message = error instanceof Error ? error.message.slice(-1500) : "The step failed.";
    await db.from("splitter_projects")
      .update({ job_status: "failed", job_stage: null, job_progress: null, job_error: message, updated_at: new Date().toISOString() })
      .eq("id", id);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
