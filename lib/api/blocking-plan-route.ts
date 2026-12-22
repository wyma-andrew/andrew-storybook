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
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  if (body?.palaceProjectId !== undefined) {
    if (typeof body.palaceProjectId !== "string" || !Number.isInteger(body.revision) || body.revision < 0) {
      return NextResponse.json({ error: "Invalid Palace project revision." }, { status: 400 });
    }
    const config = await dhammaCodexConfig(user);
    if (!config) return NextResponse.json({ error: "Codex CLI is unavailable for this account." }, { status: 403 });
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
  if (!config) return NextResponse.json({ error: "Codex CLI is unavailable for this account." }, { status: 403 });
  try {
    const output = await planBlockingWithCodex(config, script, characters, request.signal);
    const beats = output && typeof output === "object" && "beats" in output ? output.beats as BlockingBeat[] : [];
    if (!Array.isArray(beats) || !beats.every((beat) => validDirectorRecommendation(beat) && SHOT_SIZES.includes(beat.shotSize ?? ""))) throw Error("Invalid director recommendations.");
    buildPlan(script, beats, "codex", characters);
    return NextResponse.json({ beats });
  } catch (error) {
    console.error("3D blocking planner", error);
    const message = error instanceof Error && /Codex worker|Codex CLI/.test(error.message) ? error.message : "Could not plan the shots through Codex CLI. Check the connection and try again.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
