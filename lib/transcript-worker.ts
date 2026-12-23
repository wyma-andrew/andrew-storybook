import { readFile } from "node:fs/promises";
import { workerUrl } from "./modal-account";
import type { AsrSegment } from "./movie-recap-source-transcript";

export const WHISPER_MM_NOT_CONFIGURED = "The Burmese speech worker is not configured. Set WHISPER_MM_WORKER_URL (for the MODAL_ACCOUNT in use) and WHISPER_MM_WORKER_TOKEN.";

export function whisperWorkerConfigured() {
  return Boolean(workerUrl("WHISPER_MM_WORKER_URL"));
}

// The self-hosted Whisper large-v3 on Modal (workers/whisper-mm). A long source
// runs past Modal's 150s HTTP window; Modal then answers 303 to a result URL,
// which fetch follows on its own. `language: "auto"` lets Whisper detect it.
export async function transcribeWithWhisperWorker(
  audioPath: string,
  { language = "my", signal }: { language?: string; signal?: AbortSignal } = {}
) {
  const url = workerUrl("WHISPER_MM_WORKER_URL");
  if (!url) throw new Error(WHISPER_MM_NOT_CONFIGURED);
  const token = process.env.WHISPER_MM_WORKER_TOKEN?.trim();
  const endpoint = new URL(url);
  endpoint.searchParams.set("language", language);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/octet-stream", ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: await readFile(audioPath),
    signal,
  });
  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(`Speech worker failed (${response.status}): ${detail.slice(0, 300)}`);
  }
  return ((await response.json()) as { segments?: AsrSegment[] }).segments ?? [];
}
