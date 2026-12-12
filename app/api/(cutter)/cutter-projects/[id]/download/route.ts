import { NextRequest, NextResponse } from "next/server";
import { presignDownload } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data } = await db.from("cutter_projects").select("output_object_key").eq("id", id).single();
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (!data.output_object_key) return NextResponse.json({ error: "Cut the video first." }, { status: 409 });
  const name = String(data.output_object_key).split("/").pop()!.replace(/^[0-9a-f-]{36}-/, "");
  return NextResponse.json({ url: await presignDownload(data.output_object_key, name) });
}
