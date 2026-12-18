import { after, NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { expireStaleArchiveMoves, moveProjectToArchive, archiveKeys } from "@/lib/movie-recap-archive";
import { dispatchRecapJob, remoteRecapJobsEnabled } from "@/lib/recap-job-dispatch";
import { archiveConfigured } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!archiveConfigured()) {
    return NextResponse.json({ error: "Archive storage is not configured — set R2_ARCHIVE_* in .env." }, { status: 503 });
  }
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;

  const db = await supabaseRoute();
  await expireStaleArchiveMoves(db);
  const { data: project, error } = await db.from("movie_recap_projects").select("*").eq("id", id).single();
  if (error || !project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (project.render_status === "running" || project.script_status === "running") {
    return NextResponse.json({ error: "Wait for the run in progress to finish." }, { status: 409 });
  }

  const [{ data: moving }, { data: posts }, { data: episodes }] = await Promise.all([
    db.from("archive_videos").select("id").eq("project_id", id).eq("status", "moving").limit(1),
    db.from("movie_recap_social_posts").select("id").eq("project_id", id).in("status", ["uploading", "scheduled"]).limit(1),
    db.from("movie_recap_episodes").select("id,name,output_object_key,duration_seconds").eq("project_id", id)
      .not("output_object_key", "is", null).order("start_beat"),
  ]);
  if (moving?.length) return NextResponse.json({ error: "This project is already moving." }, { status: 409 });
  if (posts?.length) return NextResponse.json({ error: "A Facebook post for this project is still scheduled. Cancel it first." }, { status: 409 });

  const videos: { title: string; source: string; duration: number | null }[] = [];
  if (project.render_output_object_key && !project.render_is_mock) {
    videos.push({ title: project.name, source: project.render_output_object_key, duration: null });
  }
  for (const episode of episodes ?? []) {
    videos.push({
      title: `${project.name} · ${episode.name}`,
      source: episode.output_object_key as string,
      duration: episode.duration_seconds == null ? null : Number(episode.duration_seconds),
    });
  }
  if (!videos.length) return NextResponse.json({ error: "There is no finished video to move." }, { status: 400 });

  const rows = videos.map((video) => {
    const videoId = crypto.randomUUID();
    const keys = archiveKeys(videoId, project.cover_object_key);
    return {
      id: videoId,
      owner_id: user!.id,
      project_id: id,
      title: video.title.slice(0, 300),
      source_video_key: video.source,
      source_cover_key: project.cover_object_key as string | null,
      video_object_key: keys.video,
      cover_object_key: keys.cover,
      duration_seconds: video.duration,
    };
  });
  const { error: insertError } = await db.from("archive_videos").insert(rows);
  if (insertError) return NextResponse.json({ error: insertError.message }, { status: 500 });

  if (remoteRecapJobsEnabled()) {
    try {
      await dispatchRecapJob({ kind: "archive", projectId: id });
    } catch (dispatchError) {
      const message = dispatchError instanceof Error ? dispatchError.message : String(dispatchError);
      await db.from("archive_videos").update({ status: "failed", error: message }).eq("project_id", id).eq("status", "moving");
      return NextResponse.json({ error: message }, { status: 502 });
    }
  } else {
    after(() => moveProjectToArchive(db, id));
  }
  return NextResponse.json({ count: rows.length });
}
