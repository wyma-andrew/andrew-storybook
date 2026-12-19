import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { dhammaCodexConfig, planBlockingWithCodex } from "@/lib/dhamma-codex";
import { BLOCKING_SCRIPT_LIMIT, validCharacters, type BlockingBeat } from "@/lib/3d-blocking-planner";
import { buildPlan } from "@/experiments/visual-continuity/planner";
import { SHOT_SIZES, validDirectorRecommendation } from "@/experiments/visual-continuity/director";

export const maxDuration = 300;

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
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
