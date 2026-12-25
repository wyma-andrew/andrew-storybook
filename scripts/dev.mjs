import { spawn } from "node:child_process";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const next = spawn(process.execPath, [
  require.resolve("next/dist/bin/next"), "dev", ...process.argv.slice(2),
], { stdio: "inherit" });

const port = process.env.DHAMMA_CODEX_WORKER_PORT || "4317";
const url = process.env.DHAMMA_CODEX_WORKER_URL?.trim().replace(/\/$/, "");
const local = [`http://127.0.0.1:${port}`, `http://localhost:${port}`].includes(url);
const worker = local && process.env.DHAMMA_CODEX_WORKER_TOKEN?.trim()
  ? spawn(process.execPath, ["scripts/dhamma-codex-worker.mts"], { stdio: "inherit" })
  : null;

worker?.on("exit", (code) => {
  if (code) console.warn("Terminal CLI worker stopped. Check the worker output above.");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    worker?.kill(signal);
    next.kill(signal);
  });
}

next.on("exit", (code) => {
  worker?.kill();
  process.exitCode = code ?? 1;
});
