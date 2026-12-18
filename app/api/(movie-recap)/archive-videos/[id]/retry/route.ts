import { after, NextRequest, NextResponse } from "next/server";
import { expireStaleArchiveMoves, moveProjectToArchive } from "@/lib/movie-recap-archive";
import { dispatchRecapJob, remoteRecapJobsEnabled } from "@/lib/recap-job-dispatch";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  await expireStaleArchiveMoves(db);
  const { data: video } = await db.from("archive_videos").select("status,project_id").eq("id", id).maybeSingle();
  if (!video) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (video.status !== "failed" || !video.project_id) {
    return NextResponse.json({ error: "Only a failed move of an existing project can be retried." }, { status: 409 });
  }
  const projectId = video.project_id as string;
  const { data: claimed } = await db.from("archive_videos").update({ status: "moving", error: null, moving_since: new Date().toISOString() })
    .eq("project_id", projectId).eq("status", "failed").select("id");
  if (!claimed?.length) return NextResponse.json({ error: "Already retrying." }, { status: 409 });

  if (remoteRecapJobsEnabled()) {
    try {
      await dispatchRecapJob({ kind: "archive", projectId });
    } catch (dispatchError) {
      const message = dispatchError instanceof Error ? dispatchError.message : String(dispatchError);
      await db.from("archive_videos").update({ status: "failed", error: message }).eq("project_id", projectId).eq("status", "moving");
      return NextResponse.json({ error: message }, { status: 502 });
    }
  } else {
    after(() => moveProjectToArchive(db, projectId));
  }
  return NextResponse.json(null);
}
