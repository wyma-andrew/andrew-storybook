type WorkerUrlName = "VOICE_LAB_WORKER_URL" | "ASR_WORKER_URL" | "WHISPER_MM_WORKER_URL";

// MODAL_ACCOUNT=ANDREW reads ASR_WORKER_URL_ANDREW; unset reads ASR_WORKER_URL.
// A missing URL never falls back to the other account: that would quietly spend
// its credit. See history/voice-lab.md 2026-12-23.
export function workerUrl(name: WorkerUrlName) {
  const account = process.env.MODAL_ACCOUNT?.trim().toUpperCase();
  return process.env[account ? `${name}_${account}` : name]?.trim() || undefined;
}
