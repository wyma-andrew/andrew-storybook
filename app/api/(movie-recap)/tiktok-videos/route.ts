import { NextResponse } from "next/server";
import type { TikTokVideo } from "@/lib/api/types";
import { expireStaleTikTokMoves } from "@/lib/movie-recap-tiktok";
import { archiveConfigured, presignArchiveGet, publicUrlFor } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET() {
  const db = await supabaseRoute();
  await expireStaleTikTokMoves(db);
  const { data, error } = await db.from("tiktok_videos").select("*").order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const canSign = archiveConfigured();
  const videos: TikTokVideo[] = await Promise.all((data ?? []).map(async (row) => {
    const ready = row.status === "ready" && canSign;
    return {
      id: row.id,
      projectId: row.project_id ?? null,
      title: row.title,
      status: row.status,
      error: row.error ?? null,
      sizeBytes: row.size_bytes == null ? null : Number(row.size_bytes),
      durationSeconds: row.duration_seconds == null ? null : Number(row.duration_seconds),
      videoUrl: ready ? await presignArchiveGet(row.video_object_key) : null,
      coverUrl: ready && row.cover_object_key
        ? await presignArchiveGet(row.cover_object_key)
        : row.status !== "ready" && row.project_id && row.source_cover_key ? publicUrlFor(row.source_cover_key) : null,
      createdAt: row.created_at,
    };
  }));
  return NextResponse.json(videos);
}
