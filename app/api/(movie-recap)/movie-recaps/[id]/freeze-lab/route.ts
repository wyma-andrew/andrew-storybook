import { NextRequest, NextResponse } from "next/server";
import { loadMovieRecapTarget } from "@/lib/movie-recap-episode-target";
import { episodeProject } from "@/lib/movie-recap-episode";
import { clearFreezeLabProgress, freezeLabProgressKey, writeFreezeLabProgress } from "@/lib/freeze-lab-progress";
import { renderFreezeLab } from "@/lib/freeze-frame-lab";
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
  const key = freezeLabProgressKey(id, body.jobId);
  if (!key) return NextResponse.json({ error: "Invalid preview job." }, { status: 400 });
  try {
    await writeFreezeLabProgress(key, { stage: "Preparing preview", completed: 0, total: 0 });
    const project = target.episode ? { ...episodeProject(target.project, target.episode), renderOutputUrl: target.episode.outputUrl, renderIsMock: false } : target.project;
    return NextResponse.json(await renderFreezeLab(project, body, req.signal, progress => writeFreezeLabProgress(key, progress)));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message.split("\n")[0] : "Preview failed." }, { status: 400 });
  } finally {
    await clearFreezeLabProgress(key);
  }
}
