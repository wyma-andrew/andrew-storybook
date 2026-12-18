import { abortMultipartUpload, deletePrefix, movieRecapProjectPrefix } from "@/lib/r2";
import type { supabaseRoute } from "@/lib/supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;

export async function deleteMovieRecapProject(db: Db, id: string) {
  const { data: project, error } = await db.from("movie_recap_projects").select("*").eq("id", id).single();
  if (error || !project) return { status: 404, error: error?.message ?? "Project not found." } as const;
  try {
    if (project.source_upload_id) await abortMultipartUpload(project.source_object_key, project.source_upload_id);
    // Everything under the project's prefix, not the keys the row happens to
    // hold: every superseded render output and its subtitles are objects no
    // column tracks, and deleting key by key leaks exactly those.
    await deletePrefix(movieRecapProjectPrefix(id));
  } catch (storageError) {
    return { status: 502, error: storageError instanceof Error ? storageError.message : "Could not remove stored files." } as const;
  }
  const { error: deleteError } = await db.from("movie_recap_projects").delete().eq("id", id);
  if (deleteError) return { status: 500, error: deleteError.message } as const;
  return null;
}
