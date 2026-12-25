import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { dhammaCodexConfig, extractBlockingCharactersWithCodex } from "@/lib/dhamma-codex";
import { BLOCKING_SCRIPT_LIMIT, mergeExtractedCharacters, validCharacters } from "@/lib/3d-blocking-planner";

export const maxDuration = 300;

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const body = await request.json().catch(() => null);
  const script = typeof body?.script === "string" ? body.script.trim() : "";
  const previous = body?.characters;
  if (!script || script.length > BLOCKING_SCRIPT_LIMIT || !validCharacters(previous)) return NextResponse.json({ error: "Enter a valid narrative script." }, { status: 400 });
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
  try {
    const output = await extractBlockingCharactersWithCodex(config, script, previous, request.signal);
    return NextResponse.json({ characters: mergeExtractedCharacters(output, previous) });
  } catch (error) {
    console.error("3D blocking character extraction", error);
    const message = error instanceof Error && /Terminal CLI/.test(error.message) ? error.message : "Could not extract characters through Terminal CLI.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
