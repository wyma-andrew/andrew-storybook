import { NextRequest } from "next/server";
import { runSplitterJob } from "@/lib/splitter-job";
import { renderSplitter } from "@/lib/splitter-render";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return runSplitterJob(await supabaseRoute(), id, async (project, progress) => ({ parts: await renderSplitter(project, progress) }));
}
