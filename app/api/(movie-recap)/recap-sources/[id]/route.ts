import { NextRequest, NextResponse } from "next/server";
import { RECAP_SOURCE_COLUMNS, type RecapSourcePatch } from "@/lib/recap-sources";
import { supabaseRoute } from "@/lib/supabase/route";

type Context = { params: Promise<{ id: string }> };

export async function PATCH(req: NextRequest, { params }: Context) {
  const { id } = await params;
  const body = await req.json().catch(() => null);
  if (typeof body?.used !== "boolean") return NextResponse.json({ error: "used must be true or false." }, { status: 400 });
  const patch: RecapSourcePatch = { used: body.used };
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_sources").update(patch).eq("id", id).select(RECAP_SOURCE_COLUMNS).single();
  if (error || !data) return NextResponse.json({ error: "Source not found." }, { status: 404 });
  return NextResponse.json(data);
}

export async function DELETE(_req: NextRequest, { params }: Context) {
  const { id } = await params;
  const db = await supabaseRoute();
  const { error } = await db.from("recap_sources").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(null);
}
