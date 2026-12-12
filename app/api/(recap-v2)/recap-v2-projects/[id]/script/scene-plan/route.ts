import { NextResponse } from "next/server";
import { episodeProject } from "@/lib/recap-v2-episode";
import { loadRecapV2Target } from "@/lib/recap-v2-episode-target";
import { buildRecapV2SceneTimingPlan } from "@/lib/recap-v2-scene-plan";
import { loadRecapV2Cuts } from "@/lib/recap-v2-scene-cuts";
import { RECAP_V2_PLAYBACK_SPEED } from "@/lib/constants/recap-v2";
import { supabaseRoute } from "@/lib/supabase/route";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const db = await supabaseRoute();
  const target = await loadRecapV2Target(db, id, body?.episodeId);
  if ("error" in target) return NextResponse.json({ error: target.error }, { status: 404 });
  const project = target.episode ? episodeProject(target.project, target.episode) : target.project;
  if (!project.renderScript?.length) {
    return NextResponse.json({ error: "Build the Narrative Script first." }, { status: 400 });
  }

  const plan = buildRecapV2SceneTimingPlan({
    narration: project.renderScript,
    videoSpeed: RECAP_V2_PLAYBACK_SPEED,
    cuts: await loadRecapV2Cuts(project),
  });
  return NextResponse.json({
    plan,
    measured: project.renderScript.every((beat) => typeof beat.audioS === "number" && !beat.audioStale),
  });
}
