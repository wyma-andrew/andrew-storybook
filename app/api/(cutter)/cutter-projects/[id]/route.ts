import { NextRequest, NextResponse } from "next/server";
import { abortMultipartUpload, cutterProjectPrefix, deletePrefix } from "@/lib/r2";
import { supabaseRoute } from "@/lib/supabase/route";
import { cutterJobRunning, mapCutterProject } from "@/lib/video-cutter";

type Context = { params: Promise<{ id: string }> };

export async function GET(_req: NextRequest, { params }: Context) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("cutter_projects").select("*").eq("id", id).single();
  if (error || !data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json(mapCutterProject(data));
}

export async function PATCH(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data: current } = await db.from("cutter_projects").select("*").eq("id", id).single();
  if (!current) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (cutterJobRunning(current)) return NextResponse.json({ error: "Wait for the cut to finish." }, { status: 409 });
  const body = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid settings." }, { status: 400 });
  const patch: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (body.name !== undefined) {
    if (typeof body.name !== "string" || !body.name.trim()) return NextResponse.json({ error: "Project name is required." }, { status: 400 });
    patch.name = body.name.trim().slice(0, 200);
  }
  for (const [client, column, min, max] of [["textSize", "text_size", 1, 20], ["textOpacity", "text_opacity", 0.1, 1], ["textX", "text_x", 0, 100], ["textY", "text_y", 0, 100]] as const) {
    if (body[client] === undefined) continue;
    const value = body[client];
    if (typeof value !== "number" || !Number.isFinite(value) || value < min || value > max) return NextResponse.json({ error: `${client} must be ${min}–${max}.` }, { status: 400 });
    patch[column] = value;
  }
  if (body.textBox !== undefined) {
    if (typeof body.textBox !== "boolean") return NextResponse.json({ error: "textBox must be true or false." }, { status: 400 });
    patch.text_box = body.textBox;
  }
  if (body.textValue !== undefined) {
    if (typeof body.textValue !== "string" || body.textValue.length > 300) return NextResponse.json({ error: "textValue must be text of at most 300 characters." }, { status: 400 });
    patch.text_value = body.textValue;
  }
  const duration = Number(current.source_duration_seconds);
  for (const [client, column] of [["cutStart", "cut_start"], ["cutEnd", "cut_end"]] as const) {
    if (body[client] === undefined) continue;
    const value = body[client];
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > duration + 1) {
      return NextResponse.json({ error: `${client} must be within the video.` }, { status: 400 });
    }
    patch[column] = value;
  }
  const start = Number(patch.cut_start ?? current.cut_start);
  const end = patch.cut_end ?? current.cut_end;
  if (end != null && Number(end) <= start) return NextResponse.json({ error: "End must be after start." }, { status: 400 });
  const { data, error } = await db.from("cutter_projects").update(patch).eq("id", id).eq("updated_at", current.updated_at).select("*").maybeSingle();
  if (!error && !data) return NextResponse.json({ error: "Project changed. Refresh and try again." }, { status: 409 });
  if (error || !data) return NextResponse.json({ error: error?.message ?? "Could not save." }, { status: 500 });
  return NextResponse.json(mapCutterProject(data));
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { data } = await db.from("cutter_projects").select("source_object_key,source_upload_id,job_status,updated_at").eq("id", id).single();
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (cutterJobRunning(data)) return NextResponse.json({ error: "Wait for the cut to finish." }, { status: 409 });
  try {
    if (data.source_upload_id) await abortMultipartUpload(data.source_object_key, data.source_upload_id);
    await deletePrefix(cutterProjectPrefix(id));
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not remove project files." }, { status: 502 });
  }
  const removed = await db.from("cutter_projects").delete().eq("id", id);
  if (removed.error) return NextResponse.json({ error: removed.error.message }, { status: 500 });
  return NextResponse.json(null);
}
