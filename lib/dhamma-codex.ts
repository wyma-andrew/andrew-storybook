import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { JOB_TIMEOUT_MS, LOCATION_JOB_TIMEOUT_MS, parseSavedCli, type CliStatus, type CliUpdate, type SavedCli } from "./terminal-cli";
import { supabaseAdmin } from "@/lib/supabase/server";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { isAdminUser } from "@/lib/api/auth-guard";
import type { PalaceDirectorBeat } from "@/lib/3d-blocking-project";
import type { palaceDirectorContext } from "@/experiments/visual-continuity/palace-director";
import type { CharacterAsset } from "@/lib/3d-blocking-planner";
import type { StudioState } from "@/lib/visual-continuity-studio";

type WorkerConfig = { url: string; token: string; saved?: SavedCli | null };
const CONNECTION_COOKIE = "dhamma-codex-connection";

export async function readDhammaConnection(userId: string) {
  const value = (await cookies()).get(CONNECTION_COOKIE)?.value;
  const [owner, connection] = value?.split(":") ?? [];
  return owner === userId && connection && /^[a-f0-9-]{36}$/.test(connection) ? connection : undefined;
}

export function writeDhammaConnection(response: NextResponse, request: Request, userId: string, connection: string) {
  response.cookies.set(CONNECTION_COOKIE, `${userId}:${connection}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/",
  });
  return response;
}

export async function dhammaCodexConfig(user: { id: string; email?: string }): Promise<WorkerConfig | null> {
  const url = process.env.DHAMMA_CODEX_WORKER_URL?.trim();
  const token = process.env.DHAMMA_CODEX_WORKER_TOKEN?.trim();
  if (!url || !token || !await isAdminUser(user.id, user.email)) return null;
  return { url: url.replace(/\/+$/, ""), token, saved: await readSavedCli() };
}

async function readSavedCli() {
  const { data, error } = await supabaseAdmin().from("terminal_cli_settings").select("provider,settings").maybeSingle();
  if (error) console.error("Could not read saved Terminal CLI settings", error.message);
  return parseSavedCli(data);
}

function workerHeaders(config: WorkerConfig, connection?: string) {
  const headers = new Headers({ Authorization: `Bearer ${config.token}`, "Content-Type": "application/json" });
  if (connection) headers.set("X-Dhamma-Connection", connection);
  if (config.saved) headers.set("X-Terminal-Cli-Saved", JSON.stringify(config.saved));
  return headers;
}

function requestWorker(config: WorkerConfig, path: string, init: RequestInit, connection?: string) {
  const headers = workerHeaders(config, connection);
  return fetch(`${config.url}/${path}`, {
    ...init,
    headers,
    cache: "no-store",
    redirect: "error",
  });
}

export async function dhammaCodexStatus(config: WorkerConfig | null, signal: AbortSignal, connection?: string): Promise<CliStatus> {
  if (!config) return { status: "unavailable" };
  try {
    const response = await requestWorker(config, "status", { signal: AbortSignal.any([signal, AbortSignal.timeout(10_000)]) }, connection);
    if (!response.ok) return { status: "offline" };
    const { status, provider, settings } = await response.json();
    const name = provider === "Claude Code" ? provider : "Codex";
    return status === "ready" || status === "sign-in" || status === "connecting" ? { status, provider: name, settings } : { status: "offline" };
  } catch {
    return { status: "offline" };
  }
}


export async function connectDhammaCodex(config: WorkerConfig, connection: string, signal: AbortSignal) {
  const response = await requestWorker(config, "connection", {
    method: "POST",
    signal: AbortSignal.any([signal, AbortSignal.timeout(6_000)]),
  }, connection);
  if (response.status === 409) throw Error("A Terminal CLI sign-in is already in progress. Try again after it finishes.");
  if (!response.ok) throw Error("Could not connect to the Terminal CLI worker.");
  const { status } = await response.json();
  if (status !== "ready" && status !== "connecting") throw Error("The Terminal CLI worker could not start sign-in.");
  return { status } as { status: "ready" | "connecting" };
}

export async function setTerminalCliProvider(config: WorkerConfig, update: CliUpdate, signal: AbortSignal): Promise<CliStatus> {
  const response = await requestWorker(config, "provider", {
    method: "POST", body: JSON.stringify(update),
    signal: AbortSignal.any([signal, AbortSignal.timeout(15_000)]),
  });
  if (response.status === 409) throw Error("Terminal CLI is busy. Switch after the current job or sign-in finishes.");
  if (response.status === 404) throw Error("Restart the Terminal CLI worker to enable provider switching.");
  if (!response.ok) throw Error("Could not switch the Terminal CLI provider.");
  const { status, provider: name, settings } = await response.json();
  const saved = { ...config.saved?.settings, ...(settings ? { [update.provider]: settings } : {}) };
  const { error } = await supabaseAdmin().from("terminal_cli_settings").upsert({ id: true, provider: update.provider, settings: saved, updated_at: new Date().toISOString() });
  if (error) throw Error("Terminal CLI changed, but the choice could not be saved for the next restart.");
  return { status, settings, provider: name === "Claude Code" ? name : "Codex" };
}

async function requestBlockingJob(config: WorkerConfig, path: "blocking-plan" | "blocking-characters", script: string, characters: CharacterAsset[], signal: AbortSignal, extra: Record<string, unknown> = {}): Promise<unknown> {
  const response = await requestWorker(config, path, {
    method: "POST",
    body: JSON.stringify({ script, characters, ...extra }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(260_000)]),
  });
  if (response.status === 409) throw Error("Terminal CLI worker is already running a job.");
  if (response.status === 503) throw Error("Sign in to the Terminal CLI on the worker.");
  if (response.status === 404) throw Error("Restart the Terminal CLI worker to enable 3D blocking.");
  if (!response.ok) throw Error(`Terminal CLI worker returned ${response.status}.`);
  return response.json();
}

export function planBlockingWithCodex(config: WorkerConfig, script: string, characters: CharacterAsset[], signal: AbortSignal) {
  return requestBlockingJob(config, "blocking-plan", script, characters, signal);
}

export function extractBlockingCharactersWithCodex(config: WorkerConfig, script: string, previous: CharacterAsset[], signal: AbortSignal) {
  return requestBlockingJob(config, "blocking-characters", script, previous, signal);
}

export function planPalaceWithCodex(config: WorkerConfig, script: string, characters: CharacterAsset[], context: ReturnType<typeof palaceDirectorContext>, previousShots: PalaceDirectorBeat[], signal: AbortSignal) {
  return requestBlockingJob(config, "blocking-plan", script, characters, signal, { palace: { context, previousShots } });
}

export function extractScriptAssetsWithCodex(config: WorkerConfig, script: string, previous: CharacterAsset[], studio: Pick<StudioState, "locations" | "keyObjects">, signal: AbortSignal) {
  const scriptAssets = {
    locations: studio.locations.map(({ id, name, description, support }) => ({ id, name, description, support })),
    keyObjects: studio.keyObjects.map(({ id, name, description }) => ({ id, name, description })),
  };
  return requestBlockingJob(config, "blocking-characters", script, previous, signal, { scriptAssets });
}

export async function analyzeLocationWithCodex(config: WorkerConfig, imageBase64: string, signal: AbortSignal) {
  const response = await requestWorker(config, "blocking-location", {
    method: "POST", body: JSON.stringify({ imageBase64 }),
    signal: AbortSignal.any([signal, AbortSignal.timeout(260_000)]),
  });
  if (!response.ok) throw Error(`Location analyzer worker returned ${response.status}.`);
  return response.json();
}

/** Node's fetch gives up when no response starts within five minutes, and a location analysis can take longer. */
function requestLongJob(config: WorkerConfig, path: string, body: string, signal: AbortSignal) {
  return new Promise<{ status: number; body: string }>((resolve, reject) => {
    const url = `${config.url}/${path}`;
    const request = (url.startsWith("https:") ? httpsRequest : httpRequest)(url, { method: "POST", headers: Object.fromEntries(workerHeaders(config)), signal }, (response) => {
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => chunks.push(chunk));
      response.on("error", reject);
      response.on("end", () => resolve({ status: response.statusCode ?? 0, body: Buffer.concat(chunks).toString() }));
    });
    request.on("error", reject);
    request.end(body);
  });
}

export async function runProductionJob(config: WorkerConfig, action: "assets" | "location" | "design" | "scenes" | "repair", prompt: string, signal: AbortSignal, images?: string[]) {
  const limit = action === "location" || action === "design" ? LOCATION_JOB_TIMEOUT_MS : JOB_TIMEOUT_MS;
  const { status, body } = await requestLongJob(config, "production-3d", JSON.stringify({ action, prompt, images }), AbortSignal.any([signal, AbortSignal.timeout(limit + 20_000)]));
  if (status === 200) return JSON.parse(body);
  if (status === 409) throw Error("Terminal CLI worker is busy with another job. Try again when it finishes. If locations always fail together, restart the worker.");
  if (status === 504) throw Error(`${JSON.parse(body).error} Try again, or choose a faster model or a lower effort in Terminal CLI.`);
  if (status === 400 && action === "design") throw Error("Restart the Terminal CLI worker to build 3D from the script.");
  if (status === 400 && action === "repair") throw Error("Restart the Terminal CLI worker to enable AI repair.");
  throw Error(status === 404 ? "Restart the Terminal CLI worker to enable generic 3D." : `Terminal CLI worker returned ${status}.`);
}
