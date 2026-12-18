import { NextRequest, NextResponse } from "next/server";
import { supabaseRoute } from "@/lib/supabase/route";
import { readAdvanceFreezeReport } from "@/lib/movie-recap-freeze-report";

export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const episodeId = req.nextUrl.searchParams.get("episodeId");
  const version = req.nextUrl.searchParams.get("version");
  const db = await supabaseRoute();
  const { data: project } = await db.from("movie_recap_projects").select("id,render_output_object_key,render_output_url").eq("id", id).maybeSingle();
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  let key = project.render_output_object_key;
  let url = project.render_output_url;
  if (episodeId) {
    const { data: episode } = await db.from("movie_recap_episodes").select("output_object_key,output_url").eq("project_id", id).eq("id", episodeId).maybeSingle();
    if (!episode) return NextResponse.json({ error: "Episode not found." }, { status: 404 });
    key = episode.output_object_key;
    url = episode.output_url;
  }
  return NextResponse.json({ report: key && url === version ? await readAdvanceFreezeReport(id, key) : null });
}
