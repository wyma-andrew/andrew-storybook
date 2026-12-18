import { NextRequest, NextResponse } from "next/server";
import { deleteArchivePrefix, tiktokVideoPrefix } from "@/lib/r2";
import { expireStaleTikTokMoves } from "@/lib/movie-recap-tiktok";
import { supabaseRoute } from "@/lib/supabase/route";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  await expireStaleTikTokMoves(db);
  const { data: video, error } = await db.from("tiktok_videos").select("status").eq("id", id).single();
  if (error || !video) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (video.status === "moving") return NextResponse.json({ error: "Wait for the move to finish." }, { status: 409 });
  try {
    await deleteArchivePrefix(tiktokVideoPrefix(id));
  } catch (storageError) {
    return NextResponse.json({ error: storageError instanceof Error ? storageError.message : "Could not remove stored files." }, { status: 502 });
  }
  const { error: deleteError } = await db.from("tiktok_videos").delete().eq("id", id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 500 });
  return NextResponse.json(null);
}
