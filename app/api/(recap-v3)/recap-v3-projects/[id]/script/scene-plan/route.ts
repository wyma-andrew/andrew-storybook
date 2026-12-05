import { NextResponse } from "next/server";
import { episodeProject } from "@/lib/recap-v3-episode";
import { loadRecapV3Target } from "@/lib/recap-v3-episode-target";
import { recapV3RawMode } from "@/lib/recap-v3-manual-script";
import { buildRecapV3SceneTimingPlan } from "@/lib/recap-v3-scene-plan";
import { supabaseRoute } from "@/lib/supabase/route";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const db = await supabaseRoute();
  const target = await loadRecapV3Target(db, id, body?.episodeId);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 404 });
  const project = target.episode ? episodeProject(target.project, target.episode) : target.project;
  if (!project.renderScript?.length) {
    return NextResponse.json({ error: "Build the Narrative Script first." }, { status: 400 });
  }

  const plan = buildRecapV3SceneTimingPlan({ narration: project.renderScript, raw: recapV3RawMode(project) });
  return NextResponse.json({
    plan,
    measured: project.renderScript.every((beat) => typeof beat.audioS === "number" && !beat.audioStale),
  });
}
