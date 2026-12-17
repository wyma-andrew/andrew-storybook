import { NextRequest, NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { normalizeSourceUrl, RECAP_SOURCE_COLUMNS, youtubeId } from "@/lib/recap-sources";
import { supabaseRoute } from "@/lib/supabase/route";

export async function GET() {
  const { unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_sources").select(RECAP_SOURCE_COLUMNS).order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}

async function youtubeTitle(url: string) {
  try {
    const res = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(url)}`, {
      signal: AbortSignal.timeout(5000),
    });
    const body = res.ok ? await res.json() : null;
    return typeof body?.title === "string" ? body.title.slice(0, 300) : "";
  } catch {
    return "";
  }
}

export async function POST(req: NextRequest) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const body = await req.json().catch(() => null);
  const url = typeof body?.url === "string" && body.url.length <= 2000 ? normalizeSourceUrl(body.url) : null;
  if (!url) return NextResponse.json({ error: "Paste a valid video link." }, { status: 400 });
  const title = youtubeId(url) ? await youtubeTitle(url) : "";
  const db = await supabaseRoute();
  const { data, error } = await db.from("recap_sources").insert({ owner_id: user!.id, url, title }).select(RECAP_SOURCE_COLUMNS).single();
  if (error?.code === "23505") return NextResponse.json({ error: "This link is already saved." }, { status: 409 });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json(data);
}
