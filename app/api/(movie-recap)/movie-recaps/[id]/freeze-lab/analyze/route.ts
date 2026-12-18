import { NextRequest, NextResponse } from "next/server";
import { loadMovieRecapTarget } from "@/lib/movie-recap-episode-target";
import { episodeProject } from "@/lib/movie-recap-episode";
import { analyzeFreezeLab } from "@/lib/freeze-frame-lab";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const db = await supabaseRoute();
  const target = await loadMovieRecapTarget(db, id, body.episodeId);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 404 });
  try {
    const project = target.episode ? { ...episodeProject(target.project, target.episode), renderOutputUrl: target.episode.outputUrl, renderIsMock: false } : target.project;
    const { data: settings } = await db.from("continuity_settings").select("id,warning_seconds").eq("v1_id", id).maybeSingle();
    const { data: outputRow } = target.episode
      ? await db.from("movie_recap_episodes").select("output_object_key").eq("id", target.episode.id).maybeSingle()
      : await db.from("movie_recap_projects").select("render_output_object_key").eq("id", id).maybeSingle();
    const outputKey = outputRow && ("output_object_key" in outputRow ? outputRow.output_object_key : outputRow.render_output_object_key);
    const { data: run } = settings && outputKey
      ? await db.from("continuity_runs").select("report").eq("settings_id", settings.id).eq("object_key", outputKey).eq("status", "done").order("created_at", { ascending: false }).limit(1).maybeSingle()
      : { data: null };
    return NextResponse.json(await analyzeFreezeLab(project, body, req.signal, run?.report ?? null, settings?.warning_seconds ?? 4.5));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.split("\n")[0] : "Analysis failed." }, { status: 400 });
  }
}
