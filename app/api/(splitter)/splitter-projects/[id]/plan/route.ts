import { NextRequest } from "next/server";
import { runSplitterJob } from "@/lib/splitter-job";
import { planSplitter } from "@/lib/splitter-render";
import { supabaseRoute } from "@/lib/supabase/route";

export const runtime = "nodejs";
export const maxDuration = 300;

// "Check cuts": the plan replaces any earlier parts, which belonged to other settings.
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return runSplitterJob(await supabaseRoute(), id, async (project, progress) => ({ parts: await planSplitter(project, progress) }));
}
