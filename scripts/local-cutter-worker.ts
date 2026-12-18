import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { createReadStream } from "node:fs";
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { randomBytes, randomUUID } from "node:crypto";
import { homedir } from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { FFPROBE } from "../lib/movie-recap-ffmpeg";
import { cutVideoFile } from "../lib/video-cutter-render";
import type { CutterProject } from "../lib/video-cutter";

const exec = promisify(execFile);
const root = process.env.CUTTER_LOCAL_DIR || path.join(homedir(), ".ai-storybook", "video-cutter");
const base = "http://127.0.0.1:4318";
const origins = new Set((process.env.CUTTER_LOCAL_APP_ORIGINS || "http://localhost:3000,http://127.0.0.1:3000,https://storyofai.vercel.app").split(",").map(value => value.trim()));
const jobs = new Map<string, AbortController>();
const projects = new Map<string, LocalProject>();
type LocalProject = CutterProject & { sourcePath: string; outputFile: string | null; mediaKey: string };
const now = () => new Date().toISOString();
const folder = (id: string) => path.join(root, id);
const exists = async (file: string) => (await stat(file).catch(() => null))?.isFile() ?? false;
const mime = (file: string) => ({ ".mp4": "video/mp4", ".mov": "video/quicktime", ".webm": "video/webm", ".mkv": "video/x-matroska" }[path.extname(file).toLowerCase()] || "application/octet-stream");

async function save(project: LocalProject) {
  project.updatedAt = now();
  const dir = folder(project.id);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const temporary = path.join(dir, randomUUID() + ".json");
  await writeFile(temporary, JSON.stringify(project), { mode: 0o600 });
  await rename(temporary, path.join(dir, "project.json"));
  projects.set(project.id, project);
}

function media(project: LocalProject, kind: string) {
  return `${base}/media/${project.id}/${kind}?key=${project.mediaKey}`;
}

async function view(project: LocalProject): Promise<CutterProject> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sourcePath, outputFile, mediaKey, ...rest } = project;
  const available = await exists(sourcePath);
  return { ...rest, sourceUrl: available ? media(project, "source") : null, sourceUploadStatus: available ? "ready" : "failed",
    outputUrl: outputFile && await exists(path.join(folder(project.id), outputFile)) ? media(project, "output") : null };
}

let picking = false;
async function choose() {
  if (picking) throw new Error("A file picker is already open.");
  picking = true;
  try {
    const { stdout } = await exec("osascript", ["-e", 'POSIX path of (choose file with prompt "Choose a video for Video Cutter" of type {"public.movie"})']);
    const sourcePath = stdout.replace(/\r?\n$/, "");
    const info = await stat(sourcePath);
    const { stdout: probe } = await exec(FFPROBE, ["-v", "error", "-select_streams", "v:0", "-show_entries", "stream=codec_type:format=duration", "-of", "json", sourcePath]);
    const metadata = JSON.parse(probe);
    const duration = Number(metadata.format?.duration);
    if (!info.isFile() || !metadata.streams?.length || !Number.isFinite(duration) || duration <= 0) throw new Error("Could not read this video.");
    const sourceFileName = path.basename(sourcePath);
    return { sourcePath, sourceFileName, sourceContentType: mime(sourcePath), sourceSizeBytes: info.size, sourceDurationSeconds: duration, sourceLastModified: info.mtimeMs };
  } finally {
    picking = false;
  }
}

function json(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" }).end(JSON.stringify(body));
}
async function body(req: IncomingMessage) {
  let value = "";
  for await (const chunk of req) {
    value += chunk;
    if (value.length > 16_000) throw new Error("Settings too large.");
  }
  return JSON.parse(value || "{}");
}

async function serveFile(req: IncomingMessage, res: ServerResponse, file: string, download: boolean) {
  const size = (await stat(file)).size;
  const headers: Record<string, string | number> = { "Content-Type": mime(file), "Accept-Ranges": "bytes", "Cache-Control": "no-store" };
  if (download) headers["Content-Disposition"] = "attachment; filename*=UTF-8''" + encodeURIComponent(path.basename(file));
  const range = req.headers.range?.match(/^bytes=(\d*)-(\d*)$/);
  let start = 0, end = size - 1;
  if (range) {
    start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]));
    if (range[1] && range[2]) end = Math.min(end, Number(range[2]));
    if (start > end || start < 0 || start >= size) {
      res.writeHead(416, { "Content-Range": `bytes */${size}` }).end(); return;
    }
    headers["Content-Range"] = `bytes ${start}-${end}/${size}`;
  }
  headers["Content-Length"] = end - start + 1;
  res.writeHead(range ? 206 : 200, headers);
  if (req.method === "HEAD") { res.end(); return; }
  const stream = createReadStream(file, { start, end });
  stream.on("error", () => res.destroy());
  res.on("close", () => stream.destroy());
  stream.pipe(res);
}

async function main() {
  await mkdir(root, { recursive: true, mode: 0o700 });
  const tokenPath = path.join(root, "token");
  let token = await readFile(tokenPath, "utf8").catch(() => "");
  if (!token) {
    token = randomBytes(24).toString("hex");
    await writeFile(tokenPath, token, { mode: 0o600 });
  }
  for (const id of await readdir(root)) {
    if (!/^local-[a-f0-9-]{36}$/.test(id)) continue;
    const project = JSON.parse(await readFile(path.join(folder(id), "project.json"), "utf8")) as LocalProject;
    if (project.jobStatus === "running") {
      await save({ ...project, jobStatus: "failed", jobError: "Worker restarted.", jobStage: null, jobProgress: null });
    } else projects.set(id, project);
  }
  createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && !origins.has(origin)) { json(res, 403, { error: "Origin not allowed." }); return; }
    if (origin) res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Headers", "Authorization, Content-Type, Range");
    res.setHeader("Access-Control-Allow-Methods", "GET, HEAD, POST, PATCH, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Private-Network", "true");
    if (req.method === "OPTIONS") { res.writeHead(204).end(); return; }
    const url = new URL(req.url || "/", base);
    try {
      const [, resource, id, action] = url.pathname.split("/");
      if (resource === "media") {
        const project = projects.get(id);
        if (!project || url.searchParams.get("key") !== project.mediaKey || !["GET", "HEAD"].includes(req.method || "")) { json(res, 403, { error: "Media unavailable." }); return; }
        const file = action === "source" ? project.sourcePath : action === "output" && project.outputFile ? path.join(folder(id), project.outputFile) : null;
        if (!file || !await exists(file)) { json(res, 404, { error: "File missing." }); return; }
        await serveFile(req, res, file, action === "output"); return;
      }
      if (req.headers.authorization !== "Bearer " + token) { json(res, 401, { error: "Enter the worker pairing token." }); return; }
      if (resource !== "cutter-projects") { json(res, 404, { error: "Not found." }); return; }
      if (!id && req.method === "GET") {
        const list = await Promise.all([...projects.values()].map(async project => { const p = await view(project); return { id: p.id, name: p.name, sourceFileName: p.sourceFileName, sourceDurationSeconds: p.sourceDurationSeconds, sourceUploadStatus: p.sourceUploadStatus, updatedAt: p.updatedAt, hasOutput: !!p.outputUrl }; }));
        json(res, 200, list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))); return;
      }
      if (id === "local-select" && req.method === "POST") {
        const source = await choose();
        const project: LocalProject = {
          ...source, id: "local-" + randomUUID(), name: path.parse(source.sourceFileName).name, sourceUrl: null,
          sourceObjectKey: "", sourceUploadStatus: "ready", cutStart: 0, cutEnd: null, textValue: "", textSize: 4,
          textOpacity: 1, textBox: false, textX: 50, textY: 85, outputUrl: null, outputFile: null, outputSizeBytes: null,
          outputStart: null, outputEnd: null, jobStatus: "idle", jobStage: null, jobProgress: null, jobError: null,
          createdAt: now(), updatedAt: now(), mediaKey: randomBytes(24).toString("hex"),
        };
        await save(project); json(res, 200, await view(project)); return;
      }
      const project = projects.get(id);
      if (!project) { json(res, 404, { error: "Project not found." }); return; }
      if (req.method === "GET" && (!action || action === "progress")) { json(res, 200, await view(project)); return; }
      if (req.method === "GET" && action === "download") {
        const p = await view(project); json(res, p.outputUrl ? 200 : 404, p.outputUrl ? { url: p.outputUrl } : { error: "No cut available." }); return;
      }
      if (action === "cancel" && req.method === "POST") { jobs.get(id)?.abort(); json(res, 200, null); return; }
      if (jobs.has(id)) { json(res, 409, { error: "Wait for the cut to finish." }); return; }
      if (action === "relink" && req.method === "POST") {
        const source = await choose();
        await save({ ...project, ...source, cutStart: Math.min(project.cutStart, Math.max(0, source.sourceDurationSeconds - 0.01)), cutEnd: null, mediaKey: randomBytes(24).toString("hex") });
        json(res, 200, await view(projects.get(id)!)); return;
      }
      if (req.method === "PATCH" && !action) {
        const patch = await body(req);
        const next = { ...project };
        for (const [key, min, max] of [["cutStart", 0, project.sourceDurationSeconds], ["cutEnd", 0, project.sourceDurationSeconds + 1], ["textSize", 1, 20], ["textOpacity", 0.1, 1], ["textX", 0, 100], ["textY", 0, 100]] as const) {
          if (patch[key] === undefined) continue;
          if (typeof patch[key] !== "number" || !Number.isFinite(patch[key]) || patch[key] < min || patch[key] > max) throw new Error("Invalid " + key);
          next[key] = patch[key];
        }
        if (patch.textValue !== undefined) {
          if (typeof patch.textValue !== "string" || patch.textValue.length > 300) throw new Error("Invalid text.");
          next.textValue = patch.textValue;
        }
        if (typeof patch.textBox === "boolean") next.textBox = patch.textBox;
        if ((next.cutEnd ?? next.sourceDurationSeconds) <= next.cutStart) throw new Error("End must be after start.");
        await save(next); json(res, 200, await view(next)); return;
      }
      if (req.method === "DELETE" && action === "output") {
        if (project.outputFile) await rm(path.join(folder(id), project.outputFile), { force: true });
        await save({ ...project, outputFile: null, outputSizeBytes: null, outputStart: null, outputEnd: null, jobStatus: "idle", jobError: null });
        json(res, 200, await view(projects.get(id)!)); return;
      }
      if (req.method === "DELETE" && !action) {
        await rm(folder(id), { recursive: true, force: true }); projects.delete(id); json(res, 200, null); return;
      }
      if (req.method === "POST" && action === "cut") {
        if (!await exists(project.sourcePath)) throw new Error("Source file missing. Relink the video.");
        const controller = new AbortController(); jobs.set(id, controller);
        const work = path.join(folder(id), "work");
        const ext = project.textValue.trim() ? ".mp4" : path.extname(project.sourceFileName) || ".mp4";
        const output = path.parse(project.sourceFileName).name + "-cut-" + randomUUID().slice(0, 8) + ext;
        const temporary = path.join(work, output);
        try {
          await mkdir(work, { recursive: true });
          await save({ ...project, jobStatus: "running", jobStage: "Cutting locally", jobProgress: null, jobError: null });
          await cutVideoFile(project, project.sourcePath, temporary, work, () => {}, controller.signal);
          controller.signal.throwIfAborted();
          const size = (await stat(temporary)).size;
          await rename(temporary, path.join(folder(id), output));
          await save({ ...project, outputFile: output, outputSizeBytes: size, outputStart: project.cutStart, outputEnd: Math.min(project.cutEnd ?? project.sourceDurationSeconds, project.sourceDurationSeconds), jobStatus: "done", jobStage: null, jobProgress: 1, jobError: null });
          if (project.outputFile) await rm(path.join(folder(id), project.outputFile), { force: true });
          json(res, 200, await view(projects.get(id)!));
        } catch (error) {
          const message = controller.signal.aborted ? "Cancelled." : error instanceof Error ? error.message : "Cut failed.";
          await save({ ...project, jobStatus: controller.signal.aborted ? "idle" : "failed", jobStage: null, jobProgress: null, jobError: message });
          json(res, 400, { error: message });
        } finally {
          await rm(work, { recursive: true, force: true });
          jobs.delete(id);
        }
        return;
      }
      json(res, 404, { error: "Not found." });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Request failed.";
      if (!res.headersSent) json(res, 400, { error: message.includes("(-128)") ? "Cancelled." : message });
      else res.destroy();
    }
  }).listen(4318, "127.0.0.1", () => {
    console.log("Video Cutter worker running at " + base);
    console.log("Pairing token: " + token);
  });
}

void main().catch(error => { console.error(error); process.exitCode = 1; });
