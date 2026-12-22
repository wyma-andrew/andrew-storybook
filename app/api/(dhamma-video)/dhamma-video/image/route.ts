import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { findVisualStyle } from "@/lib/constants/visual-styles";
import { dhammaCodexConfig, generateImageWithCodex } from "@/lib/dhamma-codex";
import { DHAMMA_PROMPT_LIMIT } from "@/lib/dhamma-video";
import { buildDhammaImagePrompt } from "@/lib/dhamma-video-prompt";

export const maxDuration = 300;

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;

  const body = await request.json().catch(() => null);
  const prompt = typeof body?.prompt === "string" ? body.prompt.trim() : "";
  const style = typeof body?.styleId === "string" ? findVisualStyle(body.styleId) : null;
  if (!prompt || prompt.length > DHAMMA_PROMPT_LIMIT || !style) {
    return NextResponse.json({ error: "Enter a valid image prompt and select a visual style." }, { status: 400 });
  }

  const config = await dhammaCodexConfig(user);
  if (!config) {
    return NextResponse.json({ error: "Image generation requires a configured Terminal CLI worker and admin access." }, { status: 503 });
  }

  try {
    const response = await generateImageWithCodex(config, buildDhammaImagePrompt(prompt, style.id), request.signal);
    if (response.status === 409) return NextResponse.json({ error: "Terminal CLI is running another job. Try again when it finishes." }, { status: 409 });
    if (response.status === 503) return NextResponse.json({ error: "Open the Terminal CLI panel and connect first." }, { status: 503 });
    if (response.status === 501) return NextResponse.json({ error: "Image generation needs the worker started with the Codex provider." }, { status: 501 });
    if (!response.ok) throw Error(`Terminal CLI worker returned ${response.status}`);
    const { pngBase64 } = await response.json();
    if (typeof pngBase64 !== "string" || !pngBase64) throw Error("Empty Terminal CLI image response");
    return NextResponse.json({ pngBase64 });
  } catch (error) {
    console.error("Dhamma image generation failed", error instanceof Error ? error.message : "Unknown error");
    return NextResponse.json({ error: "Terminal CLI could not generate this image. Check the CLI panel and try again." }, { status: 502 });
  }
}
