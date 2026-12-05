import { NextResponse } from "next/server";
import { supabaseRoute } from "@/lib/supabase/route";
import { requireAdmin } from "@/lib/api/auth-guard";
import { EXTRACT_ASSETS_MODEL, STORY_REASONING_EFFORT, openai } from "@/lib/openai";
import { loadStoryboardInputs } from "@/lib/storyboard-inputs";
import { LAYOUT_SCHEMA, LAYOUT_SYSTEM_PROMPT, parseLayouts } from "@/lib/location-layout";
import { mapPromptLabRun, type ExtractedAssetsOutput, type PromptLabContext } from "@/lib/prompt-lab";

export const maxDuration = 300;

type SceneMapEntry = { scene: string; place: string; depiction: string };

// Maps an asset extraction run's locations to metric layouts and stores them on
// the run's context, where storyboard runs chained to it pick them up. The
// script and scene map go along so the reverse station lands behind the action
// instead of across a barrier from it.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { unauthorized } = await requireAdmin();
  if (unauthorized) return unauthorized;
  const { id } = await params;
  const db = await supabaseRoute();
  const { data: run, error } = await db.from("prompt_lab_runs").select("*").eq("id", id).single();
  if (error) return NextResponse.json({ error: error.message }, { status: 404 });
  const output = run.output as ExtractedAssetsOutput | null;
  if (run.pass !== "extract_assets" || !output?.locations?.length) {
    return NextResponse.json({ error: "Layouts need a successful asset extraction run with locations." }, { status: 400 });
  }
  const loaded = await loadStoryboardInputs(db, run.chapter_id as string);
  if (loaded.error) return NextResponse.json({ error: loaded.error.message }, { status: loaded.error.status });

  const context = run.context as PromptLabContext;
  const sceneMap = ((output.storyAnalysis as { sceneMap?: SceneMapEntry[] } | null)?.sceneMap ?? []);
  const locations = output.locations
    .map((l) => {
      const scenes = sceneMap.filter((s) => s.place === l.name).map((s) => `- ${s.scene}: ${s.depiction}`);
      const previous = context.layouts?.find((p) => p.location === l.name);
      return [
        `LOCATION NAME: ${l.name}`,
        `SPACE KIND: ${l.spaceKind}`,
        l.realPrompt,
        scenes.length ? `SCENES STAGED HERE:\n${scenes.join("\n")}` : "",
        previous ? `PREVIOUS MAP (reference image already rendered from it):\n${JSON.stringify({ fixtures: previous.fixtures, stations: previous.stations })}` : "",
      ]
        .filter(Boolean)
        .join("\n");
    })
    .join("\n\n-----\n\n");
  const user = `${locations}\n\n=====\n\nSCRIPT (for where characters act in each location):\n${loaded.inputs.scriptText}`;

  let layouts;
  try {
    const res = await openai().chat.completions.create({
      model: EXTRACT_ASSETS_MODEL,
      reasoning_effort: STORY_REASONING_EFFORT,
      messages: [
        { role: "system", content: LAYOUT_SYSTEM_PROMPT },
        { role: "user", content: user },
      ],
      response_format: { type: "json_schema", json_schema: { name: "location_layouts", schema: LAYOUT_SCHEMA, strict: true } },
    });
    layouts = parseLayouts(res.choices[0]?.message?.content ?? "{}");
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Layout pass failed" }, { status: 502 });
  }

  const { data, error: updateError } = await db
    .from("prompt_lab_runs")
    .update({ context: { ...context, layouts } })
    .eq("id", id)
    .select("*")
    .single();
  if (updateError) return NextResponse.json({ error: updateError.message }, { status: 500 });
  return NextResponse.json(mapPromptLabRun(data));
}
