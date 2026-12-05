import { NextRequest } from "next/server";
import { scheduleRecapReel } from "@/lib/recap-v3-social";

export const runtime = "nodejs";
// The upload runs in after(), inside this budget; see lib/recap-v3-social.ts.
export const maxDuration = 300;

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return scheduleRecapReel(req, id, null);
}
