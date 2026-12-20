import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { EMPTY_BLOCKING_STATE, PALACE_BLOCKING_STATE } from "@/lib/3d-blocking-project";

export async function GET() {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const db = await supabaseRoute();
  const { data, error } = await db.from("blocking_projects").select("id,name,updated_at").order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function POST(request: Request) {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  if (!name || name.length > 120) return NextResponse.json({ error: "Enter a project name of up to 120 characters." }, { status: 400 });
  const db = await supabaseRoute();
  const { data, error } = await db.from("blocking_projects").insert({ name, state: body?.template === "palace-dialogue" ? PALACE_BLOCKING_STATE : EMPTY_BLOCKING_STATE }).select("id,name,updated_at,revision,state").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
