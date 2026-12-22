import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { dhammaCodexConfig, planWithCodex } from "@/lib/dhamma-codex";
import { DHAMMA_PLAN_SCHEMA, DHAMMA_PROMPT_LIMIT, DHAMMA_TRANSCRIPT_LIMIT, dhammaPlanInstructions, validSceneTimes, type DhammaPlanInput } from "@/lib/dhamma-video";
import { formatMovieRecapSourceTranscript } from "@/lib/movie-recap-source-transcript";
import { parseTimestampedBlocks } from "@/lib/movie-recap-manual-script";
import { openai, STORYBOARD_MODEL } from "@/lib/openai";

export const maxDuration = 300;

async function planWithApi(input: DhammaPlanInput, signal: AbortSignal): Promise<unknown> {
  const result = await openai().chat.completions.create({
    model: STORYBOARD_MODEL,
    reasoning_effort: "low",
    messages: [
      { role: "system", content: dhammaPlanInstructions(input.maxScenes) },
      { role: "user", content: JSON.stringify(input) },
    ],
    response_format: { type: "json_schema", json_schema: { name: "dhamma_visual_plan", strict: true, schema: DHAMMA_PLAN_SCHEMA } },
  }, { signal });
  return JSON.parse(result.choices[0]?.message?.content ?? "{}");
}

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;

  const body = await request.json().catch(() => null);
  const transcript = typeof body?.transcript === "string" ? body.transcript.trim() : "";
  const durationS = body?.durationS;
  if (!transcript || transcript.length > DHAMMA_TRANSCRIPT_LIMIT || !Number.isFinite(durationS) || durationS <= 0) {
    return NextResponse.json({ error: "Select a video and paste a transcript within the character limit." }, { status: 400 });
  }

  const formatted = formatMovieRecapSourceTranscript(transcript);
  const blocks = parseTimestampedBlocks(transcript, durationS);
  const inlineBlocks = parseTimestampedBlocks(formatted, durationS);
  const timed = inlineBlocks.length > blocks.length ? inlineBlocks : blocks;
  const startTimes = timed.map(({ startS }) => startS);
  const allowedStarts = new Set(startTimes);
  const maxScenes = Math.min(48, Math.max(1, Math.ceil(durationS / 10)));

  const config = await dhammaCodexConfig(user);
  const provider = config ? "codex" : "api";
  try {
    const input = { durationS, transcript, startTimes, maxScenes };
    const output = config ? await planWithCodex(config, input, request.signal) : await planWithApi(input, request.signal);
    const scenes = output && typeof output === "object" && "scenes" in output ? output.scenes : null;
    if (!Array.isArray(scenes) || scenes.length > maxScenes || scenes.some((scene, index) => (
      !scene || typeof scene.startS !== "number" || typeof scene.prompt !== "string" ||
      !scene.prompt.trim() || scene.prompt.length > DHAMMA_PROMPT_LIMIT ||
      (index > 0 && timed.length > 0 && !allowedStarts.has(scene.startS))
    )) || !validSceneTimes(scenes, durationS)) throw Error("Invalid visual plan");

    return NextResponse.json({ scenes, provider });
  } catch (error) {
    console.error("Dhamma visual plan failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: config ? "Terminal CLI could not build the visual plan. Check the CLI panel and try again." : "Could not build the visual plan. Try again." }, { status: 502 });
  }
}
