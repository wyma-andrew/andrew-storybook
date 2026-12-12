import { NextRequest } from "next/server";
import { supabaseRoute } from "@/lib/supabase/route";
import { runCutterJob } from "@/lib/video-cutter-job";
import { cutVideo } from "@/lib/video-cutter-render";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return runCutterJob(await supabaseRoute(), id, (project, progress, signal) => cutVideo(project, progress, signal));
}
