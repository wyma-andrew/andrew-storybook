import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { supabaseAdmin } from "../lib/supabase/server";
import { downloadObjectToFile } from "../lib/r2";

async function main() {
const db = supabaseAdmin();
const id = process.argv[2];
const { data: run, error: claimError } = await db.from("continuity_runs").update({ status: "running", stage: "Downloading", updated_at: new Date().toISOString() }).eq("id", id).eq("status", "queued").select("*").maybeSingle();
if (claimError) throw new Error(claimError.message);
if (run) {
  const dir = await mkdtemp(path.join(tmpdir(), "continuity-"));
  const update = async (patch: Record<string, unknown>) => {
    const { error } = await db.from("continuity_runs").update({ ...patch, updated_at: new Date().toISOString() }).eq("id", id).eq("status", "running");
    if (error) throw new Error(error.message);
  };
  const heartbeat = setInterval(() => { void update({}).catch(console.error); }, 15_000);
  let lastProgress = 0;
  try {
    const file = path.join(dir, "final.mp4");
    await downloadObjectToFile(run.object_key, file, { onProgress: (done, total) => {
      if (Date.now() - lastProgress < 2000) return;
      lastProgress = Date.now();
      void update({ progress: total ? done / total : null }).catch(console.error);
    } });
    await update({ stage: "Scanning video", progress: null });
    const { stdout } = await promisify(execFile)(process.env.CONTINUITY_PYTHON || "python3", ["scripts/visual_continuity.py", file, "--warning-duration", String(run.warning_seconds)], { maxBuffer: 64 * 1024 * 1024, timeout: 60 * 60_000 });
    await update({ status: "done", stage: "Complete", progress: 1, report: JSON.parse(stdout) });
  } catch (error) {
    await update({ status: "failed", stage: "Failed", error: error instanceof Error ? error.message.slice(0, 500) : String(error) });
    process.exitCode = 1;
  } finally {
    clearInterval(heartbeat);
    await rm(dir, { recursive: true, force: true });
  }
}

}
main().catch(error => { console.error(error); process.exitCode = 1; });
