import { NextRequest, NextResponse } from "next/server";
import { presignDownload } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_v2_projects")
    .select("source_object_key, source_file_name, source_upload_status").eq("id", id).single();
  if (error || !data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (data.source_upload_status !== "ready") return NextResponse.json({ error: "The source upload has not finished." }, { status: 409 });
  const url = await presignDownload(data.source_object_key, data.source_file_name || `recap-v2-source-${id}.mp4`);
  return NextResponse.json({ url });
}
