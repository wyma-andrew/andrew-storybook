import { deleteMovieRecapProject } from "@/lib/movie-recap-project-delete";
import { notifyMovieRecapCompleted } from "@/lib/movie-recap-telegram";
import { copyToArchive, deleteArchivePrefix, archiveVideoPrefix } from "@/lib/r2";
import type { supabaseRoute } from "@/lib/supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;

// Rows moved before the rename hold keys under tiktok/<id>/, so cleanup follows the stored key.
export function objectPrefix(objectKey: string) {
  return objectKey.slice(0, objectKey.lastIndexOf("/") + 1);
}

export function archiveKeys(videoId: string, coverKey: string | null) {
  const prefix = archiveVideoPrefix(videoId);
  const coverExt = coverKey?.match(/\.[A-Za-z0-9]+$/)?.[0] ?? ".jpg";
  return { video: `${prefix}video.mp4`, cover: coverKey ? `${prefix}cover${coverExt}` : null };
}

// Copies every `moving` row of the project to the archive account, and only when
// all copies verified, deletes the project. Any failure leaves the project
// untouched and the rows `failed`.
export async function moveProjectToArchive(db: Db, projectId: string) {
  const { data: rows } = await db.from("archive_videos").select("*").eq("project_id", projectId).eq("status", "moving");
  if (!rows?.length) return false;
  const { data: project } = await db.from("movie_recap_projects").select("id,name,cover_url").eq("id", projectId).maybeSingle();
  const notified = project ? { id: project.id as string, name: project.name as string, coverUrl: (project.cover_url as string | null) ?? null } : null;

  const sizes = new Map<string, number>();
  try {
    for (const row of rows) {
      sizes.set(row.id, await copyToArchive(row.source_video_key, row.video_object_key));
      if (row.source_cover_key && row.cover_object_key) await copyToArchive(row.source_cover_key, row.cover_object_key);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    for (const row of rows) await deleteArchivePrefix(objectPrefix(row.video_object_key)).catch(() => undefined);
    await db.from("archive_videos").update({ status: "failed", error: message }).eq("project_id", projectId).eq("status", "moving");
    if (notified) await notifyMovieRecapCompleted(db, notified, undefined, { kind: "archive", videos: rows.length, error: message });
    return false;
  }

  for (const row of rows) {
    await db.from("archive_videos").update({ status: "ready", error: null, size_bytes: sizes.get(row.id) }).eq("id", row.id);
  }
  // Before the delete: the notifier checks the owner on the project row.
  if (notified) await notifyMovieRecapCompleted(db, notified, undefined, { kind: "archive", videos: rows.length, error: null });
  const failure = await deleteMovieRecapProject(db, projectId);
  if (failure) {
    await db.from("archive_videos").update({ error: `Moved, but the project could not be deleted: ${failure.error}` }).eq("project_id", projectId);
    return false;
  }
  return true;
}

const STALE_MOVE_MS = 30 * 60 * 1000;

// A move whose process died (dev server stopped, runner killed before its fail
// step) never writes an outcome; this is what lets such a row be retried or deleted.
export async function expireStaleArchiveMoves(db: Db) {
  await db.from("archive_videos").update({ status: "failed", error: "The move did not finish." })
    .eq("status", "moving").lt("moving_since", new Date(Date.now() - STALE_MOVE_MS).toISOString());
}

export async function failMovingArchiveVideos(db: Db, projectId: string, message: string) {
  await db.from("archive_videos").update({ status: "failed", error: message }).eq("project_id", projectId).eq("status", "moving");
}
