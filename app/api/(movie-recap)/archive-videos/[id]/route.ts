import { NextRequest, NextResponse } from "next/server";
import { deleteArchivePrefix } from "@/lib/r2";
import { expireStaleArchiveMoves, objectPrefix } from "@/lib/movie-recap-archive";
import { supabaseRoute } from "@/lib/supabase/route";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  await expireStaleArchiveMoves(db);
  const { data: video, error } = await db.from("archive_videos").select("status,video_object_key").eq("id", id).single();
  if (error || !video) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (video.status === "moving") return NextResponse.json({ error: "Wait for the move to finish." }, { status: 409 });
  try {
    await deleteArchivePrefix(objectPrefix(video.video_object_key as string));
  } catch (storageError) {
    return NextResponse.json({ error: storageError instanceof Error ? storageError.message : "Could not remove stored files." }, { status: 502 });
  }
  const { error: deleteError } = await db.from("archive_videos").delete().eq("id", id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });
  return NextResponse.json(null);
}
