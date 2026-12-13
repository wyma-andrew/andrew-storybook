import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { publicUrlFor } from "@/lib/r2";
import { dispatchContinuity } from "@/lib/visual-continuity-job";

async function target(req: NextRequest, params: Promise<{ variant: string; id: string }>) {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return { response: unauthorized };
  const { variant, id } = await params;
  if (!["v1", "v2"].includes(variant)) return { response: NextResponse.json({ error: "Unknown variant" }, { status: 400 }) };
  const db = await supabaseRoute();
  const table = variant === "v1" ? "movie_recap" : "recap_v2";
  const { data: project } = await db.from(`${table}_projects`).select("id,render_output_object_key").eq("id", id).single();
  if (!project) return { response: NextResponse.json({ error: "Project unavailable" }, { status: 404 }) };
  const episode = req.nextUrl.searchParams.get("episode");
  let key = project.render_output_object_key as string | null;
  if (episode) {
    const { data } = await db.from(`${table}_episodes`).select("output_object_key").eq("project_id", id).eq("id", episode).single();
    key = data?.output_object_key ?? null;
  }
  const column = variant === "v1" ? "v1_id" : "v2_id";
  const { data: settings, error } = await db.from("continuity_settings").upsert(variant === "v1" ? { v1_id: id } : { v2_id: id }, { onConflict: column, ignoreDuplicates: true });
  void settings;
  if (error) return { response: NextResponse.json({ error: error.message }, { status: 500 }) };
  const { data: saved } = await db.from("continuity_settings").select("*").eq(column, id).single();
  const expected = req.nextUrl.searchParams.get("version");
  if (key && expected && new URL(expected).pathname !== new URL(publicUrlFor(key)).pathname) key = null;
  return { db, saved, key };
}

export async function GET(req: NextRequest, { params }: { params: Promise<{ variant: string; id: string }> }) {
  const t = await target(req, params);
  if (t.response) return t.response;
  const { data: run } = await t.db!.from("continuity_runs").select("id,warning_seconds,status,stage,progress,error,report,updated_at").eq("settings_id", t.saved.id).eq("object_key", t.key ?? "").order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (run && ["queued", "running"].includes(run.status) && Date.now() - Date.parse(run.updated_at) > 20 * 60_000) {
    run.status = "failed"; run.error = "Analysis worker timed out. Retry analysis.";
  }
  return NextResponse.json({ auto_analysis: t.saved.auto_analysis, warning_seconds: t.saved.warning_seconds, run });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ variant: string; id: string }> }) {
  const t = await target(req, params);
  if (t.response) return t.response;
  if (!t.key) return NextResponse.json({ error: "Complete a video export first." }, { status: 409 });
  const { supabaseAdmin } = await import("@/lib/supabase/server");
  await supabaseAdmin().from("continuity_runs").update({ status: "failed", stage: "Timed out", error: "Analysis worker timed out." })
    .eq("settings_id", t.saved.id).eq("object_key", t.key).in("status", ["queued", "running"])
    .lt("updated_at", new Date(Date.now() - 20 * 60_000).toISOString());
  const { data, error } = await t.db!.from("continuity_runs").insert({ settings_id: t.saved.id, object_key: t.key, warning_seconds: t.saved.warning_seconds }).select("id").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  try { await dispatchContinuity(data.id); }
  catch (error) {
    const { supabaseAdmin } = await import("@/lib/supabase/server");
    await supabaseAdmin().from("continuity_runs").update({ status: "failed", error: String(error), stage: "Dispatch failed" }).eq("id", data.id).eq("status", "queued");
    return NextResponse.json({ error: String(error) }, { status: 502 });
  }
  return NextResponse.json({ id: data.id });
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ variant: string; id: string }> }) {
  const t = await target(req, params);
  if (t.response) return t.response;
  const body = await req.json();
  if (typeof body.auto_analysis !== "boolean" || !Number.isFinite(body.warning_seconds) || body.warning_seconds <= 0 || body.warning_seconds > 3600)
    return NextResponse.json({ error: "Enter a warning duration between 0 and 3600 seconds." }, { status: 400 });
  const { error } = await t.db!.from("continuity_settings").update({ auto_analysis: body.auto_analysis, warning_seconds: body.warning_seconds }).eq("id", t.saved.id);
  return error ? NextResponse.json({ error: error.message }, { status: 500 }) : NextResponse.json({ ok: true });
}
