import { NextRequest, NextResponse } from "next/server";
import { presignArchiveGet } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data: video } = await db.from("archive_videos").select("title,status,video_object_key").eq("id", id).maybeSingle();
  if (!video) return NextResponse.json({ error: "Video not found." }, { status: 404 });
  if (video.status !== "ready") return NextResponse.json({ error: "The video is not ready." }, { status: 409 });
  const name = `${video.title.replace(/[\\/:*?"<>|]+/g, "-").slice(0, 120) || "recap"}.mp4`;
  return NextResponse.json({ url: await presignArchiveGet(video.video_object_key, name, 300) });
}
