import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { validBlockingState } from "@/lib/3d-blocking-project";

const columns = "id,name,updated_at,revision,state";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const db = await supabaseRoute();
  const { data, error } = await db.from("blocking_projects").select(columns).eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const body = await request.json().catch(() => null);
  if (!Number.isInteger(body?.revision) || body.revision < 0 || !validBlockingState(body.state)) return NextResponse.json({ error: "Invalid blocking project state." }, { status: 400 });
  const db = await supabaseRoute();
  const { data, error } = await db.from("blocking_projects").update({ state: body.state, revision: body.revision + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("revision", body.revision).select(columns).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project changed in another session. Reload before saving." }, { status: 409 });
  return NextResponse.json(data);
}
