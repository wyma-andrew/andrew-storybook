import { NextResponse } from "next/server";
import { freezeLabProgressKey, readFreezeLabProgress } from "@/lib/freeze-lab-progress";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET(_: Request, { params }: { params: Promise<{ id: string; jobId: string }> }) {
  const { id, jobId } = await params;
  const db = await supabaseRoute();
  const { data } = await db.from("movie_recap_projects").select("id").eq("id", id).maybeSingle();
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const key = freezeLabProgressKey(id, jobId);
  if (!key) return NextResponse.json({ error: "Invalid preview job." }, { status: 400 });
  return NextResponse.json({ progress: await readFreezeLabProgress(key) }, { headers: { "Cache-Control": "no-store" } });
}
