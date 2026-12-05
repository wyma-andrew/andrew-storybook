import { NextRequest, NextResponse } from "next/server";
import { mapRecapV3Episode } from "@/lib/api/map";
import { parseStory } from "@/lib/recap-v3-manual-script";
import type { RecapV3TranscriptSegment } from "@/lib/api/types";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_v3_episodes").select("*").eq("project_id", id)
    .order("start_beat").order("created_at");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json((data ?? []).map(mapRecapV3Episode));
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const startBeat = body?.startBeat;
  const endBeat = body?.endBeat;
  if (!name) return NextResponse.json({ error: "Name the episode." }, { status: 400 });

  const db = await supabaseRoute();
  const { data: project, error } = await db.from("recap_v3_projects")
    .select("transcript, transcript_story, source_duration_seconds, transcript_dialogue_only").eq("id", id).single();
  if (error || !project) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const beatCount = parseStory(
    project.transcript_story ?? "", (project.transcript ?? []) as RecapV3TranscriptSegment[], Number(project.source_duration_seconds),
    { raw: !project.transcript_dialogue_only }
  ).blocks.length;
  if (!Number.isSafeInteger(startBeat) || !Number.isSafeInteger(endBeat) ||
      startBeat < 1 || endBeat < startBeat || endBeat > beatCount) {
    return NextResponse.json({ error: "Choose a valid start and end beat." }, { status: 400 });
  }

  const { data, error: insertError } = await db.from("recap_v3_episodes")
    .insert({ project_id: id, name, start_beat: startBeat, end_beat: endBeat })
    .select("*").single();
  if (insertError || !data) return NextResponse.json({ error: insertError?.message ?? "Could not create the episode." }, { status: 500 });
  return NextResponse.json(mapRecapV3Episode(data));
}
