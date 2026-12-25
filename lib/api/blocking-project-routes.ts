import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { supabaseRoute } from "@/lib/supabase/route";
import { EMPTY_BLOCKING_STATE, PALACE_BLOCKING_STATE, createApprovedDialogueState, createApprovedStudioLocation, preservesApprovedLocation, validBlockingState } from "@/lib/3d-blocking-project";

export type BlockingProjectTable = "blocking_projects" | "visual_continuity_projects";

const NAME_ERROR = "Enter a title of up to 120 characters.";

function projectName(input: unknown) {
  const name = typeof input === "string" ? input.trim() : "";
  return name.length <= 120 ? name : "";
}

export async function listBlockingProjects(table: BlockingProjectTable) {
  const { unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const db = await supabaseRoute();
  const { data, error } = await db.from(table).select("id,name,updated_at").order("updated_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data ?? []);
}

export async function createBlockingProject(request: Request, table: BlockingProjectTable) {
  const { unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  const name = projectName(body?.name);
  if (!name) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  if (table === "visual_continuity_projects" && body?.template !== undefined) return NextResponse.json({ error: "Production projects start empty." }, { status: 400 });
  const db = await supabaseRoute();
  const { data, error } = await db.from(table).insert({ name, state: body?.template === "palace-dialogue" ? PALACE_BLOCKING_STATE : EMPTY_BLOCKING_STATE }).select("id,name,updated_at,revision,state").single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

const columns = "id,name,updated_at,revision,state";

// The name is not part of the revisioned state, so a rename leaves the revision
// alone and cannot conflict with a running analysis or an unsaved edit.
async function renameBlockingProject(input: unknown, id: string, table: BlockingProjectTable) {
  const name = projectName(input);
  if (!name) return NextResponse.json({ error: NAME_ERROR }, { status: 400 });
  const db = await supabaseRoute();
  const { data, error } = await db.from(table).update({ name, updated_at: new Date().toISOString() }).eq("id", id).select(columns).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function getBlockingProject(id: string, table: BlockingProjectTable) {
  const { unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const db = await supabaseRoute();
  const { data, error } = await db.from(table).select(columns).eq("id", id).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function updateBlockingProject(request: Request, id: string, table: BlockingProjectTable) {
  const { unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  if (body?.name !== undefined) return renameBlockingProject(body.name, id, table);
  if (!Number.isInteger(body?.revision) || body.revision < 0) return NextResponse.json({ error: "Invalid blocking project state." }, { status: 400 });
  const db = await supabaseRoute();
  const { data: existing, error: readError } = await db.from(table).select("state,revision").eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!existing) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  if (existing.revision !== body.revision) return NextResponse.json({ error: "Project changed in another session. Reload before saving." }, { status: 409 });
  if (!validBlockingState(existing.state)) return NextResponse.json({ error: "Invalid saved project." }, { status: 400 });
  let state = body.state;
  if (body.approvedStudioLocation !== undefined) {
    try { state = createApprovedStudioLocation(existing.state, body.approvedStudioLocation?.locationId, body.approvedStudioLocation?.locationSpec); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid approved location." }, { status: 400 }); }
  } else if (body.approvedDialogueLocation !== undefined) {
    try { state = createApprovedDialogueState(existing.state, body.approvedDialogueLocation); }
    catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : "Invalid approved dialogue location." }, { status: 400 }); }
  } else if (!existing.state.spatialDialogueApproved && state?.spatialDialogueApproved) {
    return NextResponse.json({ error: "Use the approved location import." }, { status: 400 });
  }
  if (state && typeof state === "object") {
    const { production: _ignored, ...legacy } = state;
    state = existing.state.production ? { ...legacy, production: existing.state.production } : legacy;
  }
  if (!validBlockingState(state) || !preservesApprovedLocation(existing.state, state, body.approvedStudioLocation?.locationId) ||
    (table === "visual_continuity_projects" && state.palace && !state.spatialDialogueApproved)) return NextResponse.json({ error: "Invalid state or protected approved location." }, { status: 400 });
  const { data, error } = await db.from(table).update({ state, revision: body.revision + 1, updated_at: new Date().toISOString() })
    .eq("id", id).eq("revision", body.revision).select(columns).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project changed in another session. Reload before saving." }, { status: 409 });
  return NextResponse.json(data);
}

export async function deleteBlockingProject(id: string, table: BlockingProjectTable) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const db = await supabaseRoute();
  const { data: project, error: readError } = await db.from(table).select("id").eq("id", id).maybeSingle();
  if (readError) return NextResponse.json({ error: readError.message }, { status: 500 });
  if (!project) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  const { data: deleted, error } = await db.from(table).delete().eq("id", id).select("id").maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!deleted) return NextResponse.json({ error: "Project not found." }, { status: 404 });

  let cleanupError: string | undefined;
  if (table === "visual_continuity_projects") {
    const storage = db.storage.from("studio-references");
    const folder = `${user.id}/${project.id}`;
    const paths: string[] = [];
    for (let offset = 0; ; offset += 100) {
      const { data: objects, error } = await storage.list(folder, { limit: 100, offset, sortBy: { column: "name", order: "asc" } });
      if (error) {
        cleanupError = error.message;
        break;
      }
      paths.push(...(objects ?? []).filter((object) => object.id).map((object) => `${folder}/${object.name}`));
      if (!objects || objects.length < 100) break;
    }
    for (let offset = 0; offset < paths.length; offset += 100) {
      const { error } = await storage.remove(paths.slice(offset, offset + 100));
      if (error) cleanupError = error.message;
    }
  }
  return NextResponse.json({ deleted: true, cleanupError });
}
