import { NextResponse } from "next/server";
import { isDeepStrictEqual } from "node:util";
import { requireFeature } from "@/lib/api/auth-guard";
import { dhammaCodexConfig, extractScriptAssetsWithCodex } from "@/lib/dhamma-codex";
import { supabaseRoute } from "@/lib/supabase/route";
import { canStartStudio, validBlockingState, type BlockingProject } from "@/lib/3d-blocking-project";
import { mergeScriptAssets } from "@/lib/visual-continuity-studio";

export const maxDuration = 300;

const columns = "id,name,revision,updated_at,state";

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  if (typeof body?.projectId !== "string" || !Number.isInteger(body.revision) || body.revision < 0) {
    return NextResponse.json({ error: "Invalid project revision." }, { status: 400 });
  }
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
  const db = await supabaseRoute();
  const { data, error } = await db.from("visual_continuity_projects").select(columns).eq("id", body.projectId).maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (!data) return NextResponse.json({ error: "Project not found." }, { status: 404 });
  const project = data as BlockingProject;
  if (project.revision !== body.revision) return NextResponse.json({ error: "Project changed. Reload before extracting." }, { status: 409 });
  const state = project.state;
  const script = state.script.trim();
  if (!validBlockingState(state) || !canStartStudio(state) || !script) {
    return NextResponse.json({ error: "Save a narrative in a script-driven project first." }, { status: 400 });
  }
  const previous = state.studio ?? { version: 1 as const, locations: [], keyObjects: [] };
  try {
    const output = await extractScriptAssetsWithCodex(config, script, state.characters, previous, request.signal);
    if (output && typeof output === "object" && !("locations" in output)) throw Error("Restart the Terminal CLI worker to enable script asset extraction.");
    const { characters, studio } = mergeScriptAssets(output, state.characters, previous);
    const kept = previous.locations.every((location) => !location.locationSpec ||
      isDeepStrictEqual(studio.locations.find((item) => item.id === location.id)?.locationSpec, location.locationSpec));
    const nextState = { ...state, extractedScript: script, characters, studio };
    if (!kept || !validBlockingState(nextState)) throw Error("Extracted assets do not fit the saved project.");
    const { data: updated, error: updateError } = await db.from("visual_continuity_projects")
      .update({ state: nextState, revision: project.revision + 1, updated_at: new Date().toISOString() })
      .eq("id", project.id).eq("revision", project.revision).select(columns).maybeSingle();
    if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
    if (!updated) return NextResponse.json({ error: "Project changed during extraction. Reload and try again." }, { status: 409 });
    return NextResponse.json(updated);
  } catch (error) {
    console.error("Script asset extraction", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not extract script assets." }, { status: 502 });
  }
}
