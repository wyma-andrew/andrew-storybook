import { NextRequest, NextResponse } from "next/server";
import { cutterOutputPrefix, deletePrefix } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";
import { cutterJobRunning, mapCutterProject } from "@/lib/video-cutter";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data } = await db.from("cutter_projects").select("job_status,updated_at").eq("id", id).single();
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (cutterJobRunning(data)) return NextResponse.json({ error: "Wait for the cut to finish." }, { status: 409 });
  try {
    await deletePrefix(cutterOutputPrefix(id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not remove the cut." }, { status: 502 });
  }
  const cleared = await db.from("cutter_projects")
    .update({ output_object_key: null, output_url: null, output_size_bytes: null, output_start: null, output_end: null, updated_at: new Date().toISOString() })
    .eq("id", id).select("*").single();
  if (cleared.error || !cleared.data) return NextResponse.json({ error: cleared.error?.message ?? "Could not save." }, { status: 500 });
  return NextResponse.json(mapCutterProject(cleared.data));
}
