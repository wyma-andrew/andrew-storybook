import { NextRequest } from "next/server";
import { listRecapReels } from "@/lib/recap-v3-social";

export const runtime = "nodejs";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string; episodeId: string }> }) {
  const { id, episodeId } = await params;
  return listRecapReels(id, episodeId);
}
