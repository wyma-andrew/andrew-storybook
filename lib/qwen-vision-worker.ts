export const QWEN_VISION_NOT_CONFIGURED = "The Qwen vision worker is not configured. Set QWEN3_VL_WORKER_URL and QWEN3_VL_WORKER_TOKEN.";

const RETRIES = 2;
const REQUEST_TIMEOUT_MS = 240_000;
const RETRYABLE_STATUS = new Set([408, 429, 500, 502, 503, 504]);

export function qwenVisionConfigured() {
  return Boolean(process.env.QWEN3_VL_WORKER_URL?.trim() && process.env.QWEN3_VL_WORKER_TOKEN?.trim());
}

function sleep(ms: number, signal?: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener("abort", () => { clearTimeout(timer); reject(signal.reason); }, { once: true });
  });
}

/**
 * One prompt and its ordered base64 images to the Modal worker (workers/qwen3-vl).
 * The worker scales to zero, so the first call after idle waits for a cold
 * start; transient failures are retried, a 4xx is not.
 */
export async function analyzeWithQwenWorker(
  { prompt, images, maxTokens = 640 }: { prompt: string; images: string[]; maxTokens?: number },
  signal?: AbortSignal
): Promise<string> {
  const url = process.env.QWEN3_VL_WORKER_URL?.trim();
  const token = process.env.QWEN3_VL_WORKER_TOKEN?.trim();
  if (!url || !token) throw new Error(QWEN_VISION_NOT_CONFIGURED);

  let failure = "";
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    if (attempt) await sleep(2000 * attempt, signal);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
        body: JSON.stringify({ prompt, images, max_tokens: maxTokens }),
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(REQUEST_TIMEOUT_MS)]) : AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      if (response.ok) {
        const data = (await response.json()) as { text?: unknown };
        if (typeof data.text !== "string") throw new Error("Qwen vision worker returned no text.");
        return data.text;
      }
      const detail = (await response.text().catch(() => "")).slice(0, 200);
      failure = `Qwen vision worker failed (${response.status}): ${detail}`;
      if (!RETRYABLE_STATUS.has(response.status)) throw new Error(failure);
    } catch (error) {
      if (signal?.aborted) throw error;
      if (error instanceof Error && error.message.startsWith("Qwen vision worker")) throw error;
      failure = `Qwen vision worker unreachable: ${error instanceof Error ? error.message : String(error)}`;
    }
  }
  throw new Error(failure);
}
