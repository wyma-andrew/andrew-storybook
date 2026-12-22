import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { createApprovedDialogueState, preservesApprovedLocation, validBlockingState } from "@/lib/3d-blocking-project";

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
  if (!Number.isInteger(body?.revision) || body.revision < 0) return NextResponse.json({ error: "Invalid blocking project state." }, { status: 400 });
  const db = await supabaseRoute();
  const { data: existing, error: readError } = await db.from("blocking_projects").select("state,revision").eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (existing.revision !== body.revision) return NextResponse.json({ error: "Project changed in another session. Reload before saving." }, { status: 409 });
  if (!validBlockingState(existing.state)) return NextResponse.json({ error: "Invalid saved project." }, { status: 400 });
  let state = body.state;
  if (body.approvedDialogueLocation !== undefined) {
    try { state = createApprovedDialogueState(existing.state, body.approvedDialogueLocation); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid approved dialogue location." }, { status: 400 }); }
  } else if (!existing.state.spatialDialogueApproved && state?.spatialDialogueApproved) {
    return NextResponse.json({ error: "Use the approved location import." }, { status: 400 });
  }
  if (!validBlockingState(state) || !preservesApprovedLocation(existing.state, state)) return NextResponse.json({ error: "Invalid state or protected approved location." }, { status: 400 });
  const { data, error } = await db.from("blocking_projects").update({ state, revision: body.revision + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("revision", body.revision).select(columns).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project changed in another session. Reload before saving." }, { status: 409 });
  return NextResponse.json(data);
}
