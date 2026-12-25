import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { analyzeLocationWithCodex, dhammaCodexConfig } from "@/lib/dhamma-codex";
import { compileAudienceChamberAnalysis } from "@/experiments/visual-continuity/bimbisara-location-analyzer.mjs";
import { validAudienceChamberLocationSpec } from "@/lib/3d-blocking-project";
import { randomUUID } from "node:crypto";

export const maxDuration = 300;

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("buddha_story_studio");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI is unavailable for this account." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (typeof body?.imageBase64 !== "string" || body.imageBase64.length > 12_000_000 ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(body.imageBase64) || typeof body.filename !== "string" ||
    !body.filename || body.filename.length > 200 || /[\\/]/.test(body.filename) ||
    typeof body.name !== "string" || !body.name.trim() || body.name.length > 120) {
    return NextResponse.json({ error: "Select an approved JPEG Master Location." }, { status: 400 });
  }
  const image = Buffer.from(body.imageBase64, "base64");
  if (image.length > 8 * 1024 * 1024 || image[0] !== 0xff || image[1] !== 0xd8) {
    return NextResponse.json({ error: "Select a JPEG up to 8 MiB." }, { status: 400 });
  }
  try {
    const raw = await analyzeLocationWithCodex(config, body.imageBase64, request.signal);
    const result = compileAudienceChamberAnalysis(raw, body.filename, "audience-chamber-" + randomUUID(), body.name.trim());
    if (!validAudienceChamberLocationSpec(result.compiled)) throw Error("Candidate does not fit supported audience chamber blocking.");
    return NextResponse.json({ locationSpec: result.compiled, camera: raw.camera,
      assumptions: [...raw.inferredDimensions, ...raw.hiddenGeometryAssumptions, ...raw.unsupportedDetails] });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Location analysis failed." }, { status: 422 });
  }
}
