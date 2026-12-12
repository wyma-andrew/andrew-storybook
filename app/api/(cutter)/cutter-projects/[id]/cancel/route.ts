import { NextRequest, NextResponse } from "next/server";
import { supabaseRoute } from "@/lib/supabase/route";
import { cancelCutterJob } from "@/lib/video-cutter-job";

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data } = await db.from("cutter_projects").select("id").eq("id", id).single();
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  // No controller means the cut is not running in this process (a restart left
  // the row marked running), so just free the row.
  if (!cancelCutterJob(id)) {
    await db.from("cutter_projects")
      .update({ job_status: "idle", job_stage: null, job_progress: null, job_error: null, updated_at: new Date().toISOString() })
      .eq("id", id).eq("job_status", "running");
  }
  return NextResponse.json(null);
}
