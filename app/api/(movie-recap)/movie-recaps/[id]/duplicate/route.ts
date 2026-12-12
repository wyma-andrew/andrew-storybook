import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { mapMovieRecapProject } from "@/lib/api/map";
import { movieRecapPacing } from "@/lib/constants/movie-recap";
import { suggestMovieRecapFraming } from "@/lib/movie-recap";
import { copyObject, deletePrefix, movieRecapObjectKey, movieRecapProjectPrefix, r2Configured } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export const maxDuration = 300;

// Copies the source video and the Transcript step only; see history/movie-recap.md.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  if (!r2Configured()) {
    return NextResponse.json({ error: "Movie storage is not configured — set R2_* in .env." }, { status: 503 });
  }
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const db = await supabaseRoute();
  const { data: source, error } = await db.from("movie_recap_projects").select("*").eq("id", id).single();
  if (error || !source) return NextResponse.json({ error: error?.message ?? "Project not found." }, { status: 404 });
  if (source.source_upload_status !== "ready") {
    return NextResponse.json({ error: "The source video is not ready." }, { status: 409 });
  }

  const copyId = crypto.randomUUID();
  const objectKey = movieRecapObjectKey(copyId, "source", source.source_file_name);
  try {
    const sourceUrl = await copyObject(source.source_object_key, objectKey, source.source_content_type);
    let coverKey: string | null = null;
    let coverUrl: string | null = null;
    if (source.cover_object_key) {
      coverKey = `${movieRecapProjectPrefix(copyId)}cover/${crypto.randomUUID()}.jpg`;
      coverUrl = await copyObject(source.cover_object_key, coverKey, "image/jpeg");
    }

    const framing = source.source_width && source.source_height
      ? suggestMovieRecapFraming(source.source_width, source.source_height)
      : null;
    const { data, error: insertError } = await db
      .from("movie_recap_projects")
      .insert({
        id: copyId,
        owner_id: user.id,
        name: `${source.name.slice(0, 193)} (copy)`,
        source_file_name: source.source_file_name,
        source_object_key: objectKey,
        source_url: sourceUrl,
        source_content_type: source.source_content_type,
        source_size_bytes: source.source_size_bytes,
        source_duration_seconds: source.source_duration_seconds,
        source_width: source.source_width,
        source_height: source.source_height,
        source_last_modified: source.source_last_modified,
        source_upload_status: "ready",
        cover_object_key: coverKey,
        cover_url: coverUrl,
        ...(framing
          ? {
              aspect_ratio: framing.aspectRatio,
              fit_mode: framing.fitMode,
              subtitle_offset: movieRecapPacing(framing.aspectRatio).subtitleOffsetPct,
            }
          : {}),
        transcript: source.transcript,
        transcript_text: source.transcript_text,
        transcript_script: source.transcript_script,
        transcript_story: source.transcript_story,
        transcript_source: source.transcript_source,
        transcript_status: source.transcript_status === "done" ? "done" : "idle",
        transcript_story_only: source.transcript_story_only,
        transcript_dialogue_only: source.transcript_dialogue_only,
        recap_share: source.recap_share,
        transcript_mode: source.transcript_mode,
        current_step: 2,
        max_step: 2,
      })
      .select("*")
      .single();
    if (insertError) throw new Error(insertError.message);
    return NextResponse.json(mapMovieRecapProject(data));
  } catch (copyError) {
    await deletePrefix(movieRecapProjectPrefix(copyId)).catch(() => undefined);
    return NextResponse.json({ error: copyError instanceof Error ? copyError.message : "Could not duplicate the project." }, { status: 502 });
  }
}
