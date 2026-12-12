import { NextResponse, type NextRequest } from "next/server";
import { mapRecapV2Project } from "@/lib/api/map";
import { loadRecapV2Cuts } from "@/lib/recap-v2-scene-cuts";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_v2_projects").select("*").eq("id", id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  const project = mapRecapV2Project(data);
  return NextResponse.json({
    cuts: await loadRecapV2Cuts(project),
    sourceDurationS: project.sourceDurationSeconds,
  });
}
