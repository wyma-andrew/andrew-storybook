import { after, NextRequest, NextResponse } from "next/server";
import { expireStaleTikTokMoves, moveProjectToTikTok } from "@/lib/movie-recap-tiktok";
import { dispatchRecapJob, remoteRecapJobsEnabled } from "@/lib/recap-job-dispatch";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  await expireStaleTikTokMoves(db);
  const { data: video } = await db.from("tiktok_videos").select("status,project_id").eq("id", id).maybeSingle();
  if (!video) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (video.status !== "failed" || !video.project_id) {
    return NextResponse.json({ error: "Only a failed move of an existing project can be retried." }, { status: 409 });
  }
  const projectId = video.project_id as string;
  const { data: claimed } = await db.from("tiktok_videos").update({ status: "moving", error: null, moving_since: new Date().toISOString() })
    .eq("project_id", projectId).eq("status", "failed").select("id");
  if (!claimed?.length) return NextResponse.json({ error: "Already retrying." }, { status: 409 });

  if (remoteRecapJobsEnabled()) {
    try {
      await dispatchRecapJob({ kind: "tiktok", projectId });
    } catch (dispatchError) {
      const message = dispatchError instanceof Error ? dispatchError.message : String(dispatchError);
      await db.from("tiktok_videos").update({ status: "failed", error: message }).eq("project_id", projectId).eq("status", "moving");
      return NextResponse.json({ error: message }, { status: 502 });
    }
  } else {
    after(() => moveProjectToTikTok(db, projectId));
  }
  return NextResponse.json(null);
}
