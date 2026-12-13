import { spawn } from "node:child_process";
import { supabaseAdmin } from "./supabase/server";

export async function dispatchContinuity(id: string) {
  const runner = process.env.CONTINUITY_JOB_RUNNER ??
    (process.env.NODE_ENV === "development" ? "local" : process.env.RECAP_JOB_RUNNER);
  if (runner === "github") {
    const { GITHUB_DISPATCH_TOKEN: token, GITHUB_DISPATCH_REPO: repo } = process.env;
    if (!token || !repo) throw new Error("GitHub job dispatch is not configured.");
    const response = await fetch(`https://api.github.com/repos/${repo}/actions/workflows/continuity-job.yml/dispatches`, {
      method: "POST",
      signal: AbortSignal.timeout(10_000),
      headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" },
      body: JSON.stringify({ ref: process.env.GITHUB_DISPATCH_REF || "main", inputs: { run_id: id } }),
    });
    if (response.status === 404) {
      throw new Error("Analysis workflow unavailable on GitHub (404). Check that continuity-job.yml is registered and that the dispatch token can access it.");
    }
    if (!response.ok) throw new Error(`Analysis dispatch failed (${response.status}).`);
  } else {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(process.execPath, ["--import", "tsx", "scripts/continuity-job.ts", id], {
        detached: true, stdio: "ignore", env: process.env,
      });
      child.once("error", reject);
      child.once("spawn", () => { child.unref(); resolve(); });
    });
  }
}

export async function autoContinuity(variant: "v1" | "v2", projectId: string, objectKey: string) {
  const db = supabaseAdmin();
  const { data: settings } = await db.from("continuity_settings").select("*").eq(variant === "v1" ? "v1_id" : "v2_id", projectId).maybeSingle();
  if (!settings?.auto_analysis) return;
  const { data, error } = await db.from("continuity_runs").insert({
    settings_id: settings.id, object_key: objectKey, warning_seconds: settings.warning_seconds,
  }).select("id").single();
  if (error || !data) return;
  try { await dispatchContinuity(data.id); }
  catch (error) {
    await db.from("continuity_runs").update({ status: "failed", error: String(error), stage: "Dispatch failed" }).eq("id", data.id).eq("status", "queued");
  }
}
