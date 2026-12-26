import { spawn, type ChildProcess } from "node:child_process";
import { chmodSync, existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer, type AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

const token = "worker-test";
let folder = "", url = "", worker: ChildProcess;

// Answers like the real CLI, without any AI request. The prompt says how this job should behave.
const CLI = `#!${process.execPath}
const fs = require("node:fs");
if (process.argv.includes("status")) { console.log('{"loggedIn": true}'); process.exit(0); }
let input = "";
process.stdin.on("data", (chunk) => { input += chunk; }).on("end", () => {
  const { text } = JSON.parse(input).message.content.at(-1);
  const [, mode, name] = text.match(/job:(\\w+):(\\w+)/);
  const file = (kind) => __dirname + "/" + name + "." + kind;
  fs.writeFileSync(file("started"), String(process.pid));
  const done = () => console.log(JSON.stringify({ type: "result", structured_output: { name } }));
  if (mode === "fail") process.exit(3);
  if (mode === "ok") return done();
  const timer = setInterval(() => { if (fs.existsSync(file("finish"))) { clearInterval(timer); done(); } }, 20);
});
`;
// Shortens the location limit so that the timeout can be reached in a test.
const LIMIT = `import { registerHooks } from "node:module";
registerHooks({ load(url, context, next) {
  const result = next(url, context);
  return url.endsWith("/lib/terminal-cli.ts") ? { ...result, source: String(result.source).replace(/LOCATION_JOB_TIMEOUT_MS = [\\d_]+/, "LOCATION_JOB_TIMEOUT_MS = 3_000") } : result;
} });`;

beforeAll(async () => {
  folder = mkdtempSync(join(tmpdir(), "worker-test-"));
  for (const name of ["claude", "codex"]) { writeFileSync(join(folder, name), CLI); chmodSync(join(folder, name), 0o755); }
  writeFileSync(join(folder, "limit.mjs"), LIMIT);
  const port = await new Promise<number>((resolve) => { const probe = createServer().listen(0, "127.0.0.1", () => { const { port } = probe.address() as AddressInfo; probe.close(() => resolve(port)); }); });
  url = `http://127.0.0.1:${port}/production-3d`;
  worker = spawn(process.execPath, ["--import", join(folder, "limit.mjs"), "scripts/dhamma-codex-worker.mts"], {
    env: { PATH: [folder, dirname(process.execPath)].join(delimiter), HOME: folder, TMPDIR: folder, NODE_ENV: "test", DHAMMA_CODEX_WORKER_TOKEN: token, DHAMMA_CODEX_WORKER_PORT: String(port), TERMINAL_CLI_PROVIDER: "claude" },
  });
  let log = "";
  worker.stderr!.on("data", (chunk) => { log += chunk; });
  await new Promise<void>((resolve, reject) => {
    worker.stdout!.on("data", (chunk) => { if (String(chunk).includes("listening")) resolve(); });
    worker.on("exit", () => reject(Error(log)));
  });
}, 20_000);
afterAll(() => {
  worker?.kill();
  if (folder) rmSync(folder, { recursive: true, force: true });
});

const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
const send = async (action: string, prompt: string, signal?: AbortSignal, key = token) => {
  const response = await fetch(url, { method: "POST", signal, headers: { Authorization: `Bearer ${key}` }, body: JSON.stringify({ action, prompt: `job:${prompt}`, images: action === "location" ? [image] : undefined }) });
  return { status: response.status, body: await response.json() };
};
const started = (name: string) => vi.waitFor(() => expect(existsSync(join(folder, `${name}.started`))).toBe(true), { timeout: 2_000 });
const finish = (name: string) => writeFileSync(join(folder, `${name}.finish`), "");

it("runs two locations at once and nothing beside them", async () => {
  const first = send("location", "wait:first"), second = send("location", "wait:second");
  await Promise.all([started("first"), started("second")]);
  expect((await send("location", "ok:third")).status).toBe(409);
  expect((await send("scenes", "ok:plan")).status).toBe(409);
  expect(existsSync(join(folder, "third.started")) || existsSync(join(folder, "plan.started"))).toBe(false);
  finish("second");
  expect(await second).toEqual({ status: 200, body: { name: "second" } });
  expect((await send("location", "ok:third")).status).toBe(200);
  expect((await send("assets", "ok:plan")).status).toBe(409);
  finish("first");
  expect(await first).toEqual({ status: 200, body: { name: "first" } });

  const plan = send("scenes", "wait:scenes");
  await started("scenes");
  for (const action of ["location", "assets", "scenes"]) expect((await send(action, "ok:beside")).status).toBe(409);
  finish("scenes");
  expect((await plan).status).toBe(200);
});

it("frees the place after a failure, a stop, a refused request and the time limit", async () => {
  expect((await send("location", "ok:x", undefined, "wrong")).status).toBe(401);
  expect((await send("location", "fail:failed")).status).toBe(502);
  expect((await send("unknown", "ok:x")).status).toBe(400);

  const controller = new AbortController();
  const stopped = send("location", "wait:stopped", controller.signal).catch((error) => error.name);
  await started("stopped");
  controller.abort();
  expect(await stopped).toBe("AbortError");
  await vi.waitFor(async () => expect((await send("scenes", "ok:afterstop")).status).toBe(200), { timeout: 2_000 });

  const late = await send("location", "wait:late");
  expect(late.status).toBe(504);
  expect(late.body.error).toContain("did not finish within");
  expect((await send("scenes", "ok:afterlimit")).status).toBe(200);
  expect(readdirSync(folder).filter((name) => name.startsWith("terminal-cli-claude-"))).toEqual([]);
}, 15_000);
