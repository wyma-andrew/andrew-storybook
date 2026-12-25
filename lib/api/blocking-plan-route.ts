import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { dhammaCodexConfig, planBlockingWithCodex, planPalaceWithCodex } from "@/lib/dhamma-codex";
import { BLOCKING_SCRIPT_LIMIT, validCharacters, type BlockingBeat } from "@/lib/3d-blocking-planner";
import { supabaseRoute } from "@/lib/supabase/route";
import { isApprovedDialogueLocation, validBlockingState, type BlockingProject, type PalaceDirectorBeat } from "@/lib/3d-blocking-project";
import { palaceDirectorContext, resolvePalaceDirectorShots } from "@/experiments/visual-continuity/palace-director";
import { buildPlan } from "@/experiments/visual-continuity/planner";
import { SHOT_SIZES, validDirectorRecommendation } from "@/experiments/visual-continuity/director";

import type { BlockingProjectTable } from "./blocking-project-routes";

export async function planBlockingProject(request: Request, table: BlockingProjectTable) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  if (body?.studioProjectId !== undefined) return planStudioLocation(body, user, table, request.signal);
  if (body?.palaceProjectId !== undefined) {
    if (typeof body.palaceProjectId !== "string" || !Number.isInteger(body.revision) || body.revision < 0) {
      return NextResponse.json({ error: "Invalid Palace project revision." }, { status: 400 });
    }
    const config = await dhammaCodexConfig(user);
    if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
    const db = await supabaseRoute();
    const columns = "id,name,revision,updated_at,state";
    const { data, error } = await db.from(table).select(columns).eq("id", body.palaceProjectId).maybeSingle();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
    const project = data as BlockingProject;
    if (project.revision !== body.revision) return NextResponse.json({ error: "Project changed. Reload before planning." }, { status: 409 });
    const state = project.state;
    if (!validBlockingState(state) || !state.palace || !isApprovedDialogueLocation(state) || state.characters.length !== 2) {
      return NextResponse.json({ error: "Prepare the two character assets and save the approved Palace location first." }, { status: 400 });
    }
    try {
      const output = await planPalaceWithCodex(config, state.script, state.characters, palaceDirectorContext(state.locationSpec), state.palaceDirectorPlan ?? [], request.signal);
      const shots = output && typeof output === "object" && "shots" in output ? output.shots as PalaceDirectorBeat[] : [];
      resolvePalaceDirectorShots(shots, state.locationSpec);
      const nextState = { ...state, palaceDirectorPlan: shots };
      if (!validBlockingState(nextState)) throw Error("Invalid Palace director plan.");
      const { data: updated, error: updateError } = await db.from(table)
        .update({ state: nextState, revision: project.revision + 1, updated_at: new Date().toISOString() })
        .eq("id", project.id).eq("revision", project.revision).select(columns).maybeSingle();
      if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
      if (!updated) return NextResponse.json({ error: "Project changed during planning. Reload before regenerating." }, { status: 409 });
      return NextResponse.json({ beats: [], palaceProject: updated });
    } catch (error) {
      console.error("Palace director", error);
      return NextResponse.json({ error: error instanceof Error ? error.message : "Could not plan Palace shots." }, { status: 502 });
    }
  }
  const script = typeof body?.script === "string" ? body.script.trim() : "";
  if (!script || script.length > BLOCKING_SCRIPT_LIMIT) return NextResponse.json({ error: `Enter a script of up to ${BLOCKING_SCRIPT_LIMIT} characters.` }, { status: 400 });
  const characters = body?.characters;
  if (!validCharacters(characters) || characters.length === 0) return NextResponse.json({ error: "Extract characters before planning shots." }, { status: 400 });
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
  try {
    const output = await planBlockingWithCodex(config, script, characters, request.signal);
    const beats = output && typeof output === "object" && "beats" in output ? output.beats as BlockingBeat[] : [];
    if (!Array.isArray(beats) || !beats.every((beat) => validDirectorRecommendation(beat) && SHOT_SIZES.includes(beat.shotSize ?? ""))) throw Error("Invalid director recommendations.");
    buildPlan(script, beats, "codex", characters);
    return NextResponse.json({ beats });
  } catch (error) {
    console.error("3D blocking planner", error);
    const message = error instanceof Error && /Terminal CLI/.test(error.message) ? error.message : "Could not plan the shots through Terminal CLI. Check the connection and try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

async function planStudioLocation(body: { studioProjectId?: unknown; locationId?: unknown; revision?: unknown }, user: Parameters<typeof dhammaCodexConfig>[0], table: BlockingProjectTable, signal: AbortSignal) {
  if (typeof body.studioProjectId !== "string" || typeof body.locationId !== "string" || !Number.isInteger(body.revision) || Number(body.revision) < 0) {
    return NextResponse.json({ error: "Invalid location plan request." }, { status: 400 });
  }
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
  const db = await supabaseRoute();
  const columns = "id,name,revision,updated_at,state";
  const { data, error } = await db.from(table).select(columns).eq("id", body.studioProjectId).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const project = data as BlockingProject;
  if (project.revision !== body.revision) return NextResponse.json({ error: "Project changed. Reload before planning." }, { status: 409 });
  const state = project.state;
  const location = state.studio?.locations.find((item) => item.id === body.locationId);
  const seated = state.characters.find((character) => character.id === location?.seatedCharacterId);
  const standing = state.characters.find((character) => character.id === location?.standingCharacterId);
  if (!validBlockingState(state) || !location?.locationSpec || !seated || !standing) {
    return NextResponse.json({ error: "Approve the location environment and assign its seated and standing characters first." }, { status: 400 });
  }
  try {
    const context = { ...palaceDirectorContext(location.locationSpec), roles: { King: `${seated.name}, seated on the throne`, Minister: `${standing.name}, standing on the floor` } };
    const output = await planPalaceWithCodex(config, `${location.name}: ${location.scene}`, [seated, standing], context, location.directorPlan ?? [], signal);
    const shots = output && typeof output === "object" && "shots" in output ? output.shots as PalaceDirectorBeat[] : [];
    resolvePalaceDirectorShots(shots, location.locationSpec);
    const studio = state.studio!;
    const nextState = { ...state, studio: { ...studio, locations: studio.locations.map((item) => item.id === location.id ? { ...item, directorPlan: shots } : item) } };
    if (!validBlockingState(nextState)) throw Error("Invalid location director plan.");
    const { data: updated, error: updateError } = await db.from(table)
      .update({ state: nextState, revision: project.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", project.id).eq("revision", project.revision).select(columns).maybeSingle();
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: "Project changed during planning. Reload before regenerating." }, { status: 409 });
    return NextResponse.json({ beats: [], palaceProject: updated });
  } catch (error) {
    console.error("Studio location director", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not plan location shots." }, { status: 502 });
  }
}
