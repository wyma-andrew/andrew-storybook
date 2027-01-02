import { execFileSync, spawn } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { build } from "esbuild";

const CHROME = process.env.CHROME_PATH || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const TIMEOUT_MS = 120_000;
const repo = resolve(import.meta.dirname, "..");

const PAGE = `
import { lightingForScene, resolveShot } from "@/lib/production-3d/shot.js";
import { renderShot } from "@/lib/production-3d/render.js";
const post = (path, body) => fetch(path, { method: "POST", body: JSON.stringify(body) });
(async () => {
  for (const [index, { space, scene, shot, characters, props }] of (await (await fetch("/shots")).json()).entries()) {
    try {
      const { actors, camera, warnings } = resolveShot(space, scene, shot, characters, props);
      const { png, observation } = renderShot(document.createElement("div"), space, actors, camera, lightingForScene(space, scene), 960);
      await post("/shot", { index, png, actors, camera, warnings, observation });
    } catch (error) { await post("/shot", { index, error: String(error) }); }
  }
  await post("/done", {});
})().catch((error) => post("/done", { error: String(error) }));
`;

type Case = { name: string; from: string; spaceId: string; shot: object; camera?: object };
type Drawn = { index: number; png?: string; error?: string };

async function draw(source: string, shots: object[]) {
  const bundle = await build({ stdin: { contents: PAGE, resolveDir: source, loader: "js" }, bundle: true, format: "iife", write: false, logLevel: "silent", nodePaths: [join(repo, "node_modules")], alias: { "@": source } });
  const drawn: Drawn[] = [];
  const profile = await mkdtemp(join(tmpdir(), "shot-pictures-chrome-"));
  const done = Promise.withResolvers<void>();
  const server = createServer(async (request, response) => {
    if (request.url === "/page.js") return response.end(bundle.outputFiles[0].text);
    if (request.url === "/shots") return response.end(JSON.stringify(shots));
    if (request.method !== "POST") return response.setHeader("content-type", "text/html").end("<!doctype html><meta charset=utf-8><body><script src=/page.js></script>");
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString());
    response.end("{}");
    if (request.url === "/shot") drawn.push(body);
    else if (body.error) done.reject(Error(body.error));
    else done.resolve();
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const chrome = spawn(CHROME, ["--headless=new", "--no-first-run", "--use-angle=metal", "--ignore-gpu-blocklist", `--user-data-dir=${profile}`, `http://127.0.0.1:${(server.address() as AddressInfo).port}/`], { stdio: "ignore" });
  const closed = new Promise<void>((resolve) => { chrome.once("close", () => resolve()); chrome.once("error", () => resolve()); });
  chrome.once("error", done.reject);
  chrome.once("close", () => done.reject(Error("Chrome closed before every shot was drawn.")));
  const timer = setTimeout(() => done.reject(Error("Drawing took too long.")), TIMEOUT_MS);
  try {
    await done.promise;
  } finally {
    clearTimeout(timer);
    chrome.kill();
    await closed;
    server.closeAllConnections();
    server.close();
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
  return drawn;
}

const { positionals: [output, name = ""], values } = parseArgs({ allowPositionals: true, options: { cases: { type: "string", default: join(repo, "lib/fixtures/shot-benchmark.json") } } });
if (!output) throw Error('Usage: node scripts/shot-pictures.mts <output folder> ["part of a shot name"] [--cases file.json]');

const { spaces, cases } = JSON.parse(await readFile(values.cases, "utf8")) as { spaces: Record<string, object>; cases: Case[] };
const chosen = cases.filter((item) => `${item.name} ${item.from}`.toLowerCase().includes(name.toLowerCase()));
if (!chosen.length) throw Error(`No shot matches "${name}".`);
// A benchmark case keeps its camera wishes beside the shot, so it is drawn with and without them.
const shots = chosen.flatMap(({ spaceId, camera, ...item }) => [
  { ...item, label: item.from, space: spaces[spaceId] },
  ...(camera ? [{ ...item, label: `${item.from} wished`, space: spaces[spaceId], shot: { ...item.shot, camera } }] : []),
]);

const committed = await mkdtemp(join(tmpdir(), "shot-pictures-before-"));
try {
  execFileSync("tar", ["-x", "-C", committed], { input: execFileSync("git", ["archive", "HEAD", "lib"], { cwd: repo, maxBuffer: 1024 ** 3 }) });
  await mkdir(output, { recursive: true });
  const report: Record<string, Record<string, object>> = {};
  for (const [version, source] of [["before", committed], ["after", repo]]) {
    for (const { index, png, ...measured } of await draw(source, shots)) {
      const { label, name: about } = shots[index];
      const file = png && join(output, `${label.replace(/[^\w.-]+/g, "-")}-${version}.png`);
      if (file) await writeFile(file, Buffer.from(png.split(",")[1], "base64"));
      (report[label] ??= { shot: { about } })[version] = { file, ...measured };
    }
  }
  await writeFile(join(output, "report.json"), JSON.stringify(report, null, 2));
  for (const [label, { before, after }] of Object.entries(report)) {
    const same = JSON.stringify({ ...before, file: "" }) === JSON.stringify({ ...after, file: "" });
    console.log(`${label}: ${"error" in after ? `could not be drawn: ${after.error}` : same ? "measurements unchanged" : "changed"}`);
  }
} finally {
  await rm(committed, { recursive: true, force: true });
}
