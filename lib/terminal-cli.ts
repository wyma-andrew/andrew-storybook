/** Location analyses the worker runs at the same time. Every other job runs alone. */
export const PARALLEL_LOCATION_JOBS = 2;
export const JOB_TIMEOUT_MS = 240_000;
export const LOCATION_JOB_TIMEOUT_MS = 600_000;

export type CliWorkerStatus = "unavailable" | "ready" | "sign-in" | "connecting" | "offline";

export const efforts = {
  codex: ["default", "low", "medium", "high", "xhigh"],
  claude: ["default", "low", "medium", "high", "xhigh", "max"],
};

export type CliProvider = keyof typeof efforts;
export type CliSettings = { model: string; effort: string };
export type CliUpdate = { provider: CliProvider; settings?: CliSettings };
export type SavedCli = { provider: CliProvider; settings: Partial<Record<CliProvider, CliSettings>> };
export type CliStatus = { status: CliWorkerStatus; provider?: string; settings?: CliSettings };

export function validCliUpdate(value: CliUpdate | null): value is CliUpdate {
  if (value?.provider !== "codex" && value?.provider !== "claude") return false;
  if (value.settings === undefined) return true;
  const { model, effort } = value.settings ?? {};
  return typeof model === "string" && /^(?:[a-zA-Z0-9][a-zA-Z0-9._:/-]{0,127})?$/.test(model)
    && efforts[value.provider].includes(effort);
}

export function parseSavedCli(value: unknown): SavedCli | null {
  const saved = value as SavedCli | null;
  if (!validCliUpdate(saved && { provider: saved.provider })) return null;
  const settings: SavedCli["settings"] = {};
  for (const provider of ["codex", "claude"] as const) {
    const entry = { provider, settings: saved?.settings?.[provider] };
    if (entry.settings && validCliUpdate(entry)) settings[provider] = { model: entry.settings.model, effort: entry.settings.effort };
  }
  return { provider: saved!.provider, settings };
}

export function cliOptions(provider: CliProvider, { model, effort }: CliSettings) {
  const args = model ? ["--model", model] : [];
  if (effort !== "default") {
    args.push(...(provider === "claude" ? ["--effort", effort] : ["-c", `model_reasoning_effort="${effort}"`]));
  }
  return args;
}
