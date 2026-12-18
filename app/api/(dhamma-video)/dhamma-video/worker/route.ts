import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { connectDhammaCodex, dhammaCodexConfig, dhammaCodexStatus, readDhammaConnection, writeDhammaConnection } from "@/lib/dhamma-codex";

export async function GET(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  const status = await dhammaCodexStatus(config, request.signal, await readDhammaConnection(user.id));
  return NextResponse.json({ status });
}

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Codex worker connection is unavailable for this account." }, { status: 403 });

  const connection = await readDhammaConnection(user.id) ?? randomUUID();
  try {
    const result = await connectDhammaCodex(config, connection, request.signal);
    return writeDhammaConnection(NextResponse.json(result), request, user.id, connection);
  } catch (error) {
    const message = error instanceof Error && /Codex/.test(error.message) ? error.message : "Could not reach the Codex worker.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}

