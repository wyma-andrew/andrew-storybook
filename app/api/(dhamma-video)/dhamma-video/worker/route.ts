import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { requireFeature } from "@/lib/api/auth-guard";
import { connectDhammaCodex, dhammaCodexConfig, dhammaCodexStatus, readDhammaConnection, setTerminalCliProvider, writeDhammaConnection } from "@/lib/dhamma-codex";

export async function GET(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  return NextResponse.json(await dhammaCodexStatus(config, request.signal, await readDhammaConnection(user.id)));
}

export async function POST(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI worker connection is unavailable for this account." }, { status: 403 });

  const connection = await readDhammaConnection(user.id) ?? randomUUID();
  try {
    const result = await connectDhammaCodex(config, connection, request.signal);
    return writeDhammaConnection(NextResponse.json(result), request, user.id, connection);
  } catch (error) {
    const message = error instanceof Error && /Terminal CLI/.test(error.message) ? error.message : "Could not reach the Terminal CLI worker.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}


export async function PATCH(request: Request) {
  const { user, unauthorized } = await requireFeature("movie_recap");
  if (unauthorized) return unauthorized;
  const config = await dhammaCodexConfig(user);
  if (!config) return NextResponse.json({ error: "Terminal CLI worker connection is unavailable for this account." }, { status: 403 });
  const body = await request.json().catch(() => null);
  if (body?.provider !== "codex" && body?.provider !== "claude") return NextResponse.json({ error: "Choose codex or claude." }, { status: 400 });
  try {
    return NextResponse.json(await setTerminalCliProvider(config, body.provider, request.signal));
  } catch (error) {
    const message = error instanceof Error && /Terminal CLI/.test(error.message) ? error.message : "Could not reach the Terminal CLI worker.";
    return NextResponse.json({ error: message }, { status: 502 });
  }
}
