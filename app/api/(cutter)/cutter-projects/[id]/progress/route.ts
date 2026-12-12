import { NextRequest, NextResponse } from "next/server";
import { supabaseRoute } from "@/lib/supabase/route";
import { CUTTER_PROGRESS_COLUMNS, mapCutterProgress } from "@/lib/video-cutter";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("cutter_projects").select(CUTTER_PROGRESS_COLUMNS).eq("id", id).single();
  if (error || !data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json(mapCutterProgress(data as unknown as Record<string, unknown>));
}
