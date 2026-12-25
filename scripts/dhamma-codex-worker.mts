import { cliOptions, parseSavedCli, validCliUpdate, type CliUpdate } from "../lib/terminal-cli.ts";
import { execFile } from "node:child_process";
import { createHash, timingSafeEqual } from "node:crypto";
import { lstat, mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { createServer, type ServerResponse } from "node:http";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import {
  DHAMMA_PLAN_SCHEMA, DHAMMA_TRANSCRIPT_LIMIT, dhammaPlanInstructions, type DhammaPlanInput, type DhammaWorkerStatus,
} from "../lib/dhamma-video.ts";

import { bimbisaraAnalyzerSchema, audienceChamberAnalyzerPrompt } from "../experiments/visual-continuity/bimbisara-location-analyzer.mjs";
import { palaceDirectorSchema, palaceDirectorInstructions } from "../experiments/visual-continuity/palace-director.js";
import { SCRIPT_ASSET_SCHEMA, STUDIO_KEY_OBJECT_LIMIT, STUDIO_LOCATION_LIMIT, scriptAssetInstructions } from "../lib/visual-continuity-studio.ts";
import { CHARACTER_SCHEMA, BLOCKING_SCRIPT_LIMIT, blockingBeatSchema, blockingPlanInstructions, characterExtractionInstructions, validCharacters } from "../lib/3d-blocking-planner.ts";

import { assetSchema, LANGUAGE_RULE, sceneSchema } from "../lib/production-3d/model.ts";
import { spaceAnalyzerSchema, spaceAnalyzerPrompt } from "../lib/production-3d/space-analyzer.mjs";

const token = process.env.DHAMMA_CODEX_WORKER_TOKEN?.trim();
if (!token) throw Error("Set DHAMMA_CODEX_WORKER_TOKEN before starting the worker.");

const port = Number(process.env.DHAMMA_CODEX_WORKER_PORT || 4317);
let provider = (process.env.TERMINAL_CLI_PROVIDER?.trim() || "codex") as "codex" | "claude";
if (provider !== "codex" && provider !== "claude") throw Error("Set TERMINAL_CLI_PROVIDER to codex or claude.");
const providerName = () => provider === "claude" ? "Claude Code" : "Codex";
const settings = {
  codex: { model: "", effort: "default" },
  claude: { model: process.env.TERMINAL_CLI_MODEL?.trim() || "", effort: "default" },
};
const cliEnv = {
  ...Object.fromEntries(Object.entries(process.env).filter(([key]) => (
    ["PATH", "HOME", "CODEX_HOME", "CLAUDE_CONFIG_DIR", "USER", "LOGNAME", "SHELL", "TMPDIR", "LANG", "LC_ALL"].includes(key)
  ))),
  NODE_ENV: process.env.NODE_ENV,
};
const digest = (value: string) => createHash("sha256").update(value).digest();
const authorization = digest(`Bearer ${token}`);
const maxRequestBytes = DHAMMA_TRANSCRIPT_LIMIT * 5;
const maxImageBytes = 8 * 1024 * 1024;
const codexImageRoot = join(process.env.CODEX_HOME || join(homedir(), ".codex"), "generated_images");
const codexJobArgs = () => [
  ...cliOptions("codex", settings.codex),
  "--ask-for-approval", "never", "exec", "--sandbox", "read-only", "--skip-git-repo-check",
  "--ephemeral", "--ignore-user-config", "--ignore-rules", "--disable", "shell_tool", "--disable", "unified_exec",
  "--disable", "plugins", "--disable", "hooks", "--disable", "multi_agent", "--disable", "multi_agent_v2",
  "-c", 'web_search="disabled"',
];
let running = false;
// The website sends the saved choice with every request. Only a fresh worker takes it, so a late request cannot undo a newer choice.
let restored = false;

function restoreSaved(header: string | string[] | undefined) {
  if (restored || running || typeof header !== "string") return;
  let saved = null;
  try { saved = parseSavedCli(JSON.parse(header)); } catch {}
  if (!saved) return;
  restored = true;
  provider = saved.provider;
  Object.assign(settings, saved.settings);
  console.log(`Terminal CLI restored saved choice: ${providerName()}`);
}
let loginConnection: string | null = null;

function send(response: ServerResponse, status: number, body: object) {
  response.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

function runCli(command: "codex" | "claude", args: string[], signal: AbortSignal, cwd?: string, prompt?: string, timeout = prompt ? 240_000 : 4_000) {
  return new Promise<string>((resolve, reject) => {
    const child = execFile(command, args, {
      cwd,
      env: cliEnv,
      signal,
      timeout,
      maxBuffer: 8 * 1024 * 1024,
    }, (error, stdout, stderr) => {
      if (error) reject(error);
      else resolve(`${stdout}\n${stderr}`);
    });
    child.stdin?.on("error", () => {});
    child.stdin?.end(prompt);
  });
}

const runCodex = (args: string[], signal: AbortSignal, cwd?: string, prompt?: string, timeout?: number) => runCli("codex", args, signal, cwd, prompt, timeout);

async function loginStatus(signal: AbortSignal): Promise<DhammaWorkerStatus> {
  try {
    if (provider === "claude") {
      const status = await runCli("claude", ["auth", "status", "--json"], signal, undefined, undefined, 8_000);
      return /"loggedIn"\s*:\s*true/.test(status) ? "ready" : "sign-in";
    }
    const status = await runCodex(["login", "status"], signal);
    return /logged in using chatgpt/i.test(status) ? "ready" : "sign-in";
  } catch (error) {
    return (error as { code?: unknown }).code === 1 ? "sign-in" : "offline";
  }
}

async function connect(response: ServerResponse, connection: string, signal: AbortSignal) {
  if (loginConnection) {
    if (loginConnection === connection) send(response, 200, { status: "connecting" });
    else send(response, 409, { error: "A sign-in is already in progress" });
    return;
  }

  loginConnection = connection;
  const status = await loginStatus(signal);
  if (status !== "sign-in" || signal.aborted) {
    loginConnection = null;
    if (!response.destroyed) send(response, status === "ready" ? 200 : 503, { status });
    return;
  }

  // Both CLIs open their own browser and complete login on the worker computer.
  void runCli(provider, provider === "claude" ? ["auth", "login"] : ["login"], AbortSignal.timeout(300_000), tmpdir(), undefined, 300_000)
    .catch(() => console.error(`${providerName()} browser sign-in did not complete`))
    .finally(() => { loginConnection = null; });
  send(response, 200, { status: "connecting" });
}

function validInput(input: DhammaPlanInput | null) {
  return input && typeof input.transcript === "string" && input.transcript.trim().length > 0 &&
    input.transcript.length <= DHAMMA_TRANSCRIPT_LIMIT && Number.isFinite(input.durationS) && input.durationS > 0 &&
    Number.isInteger(input.maxScenes) && input.maxScenes >= 1 && input.maxScenes <= 48 &&
    Array.isArray(input.startTimes) && input.startTimes.every((start) => Number.isFinite(start) && start >= 0 && start < input.durationS);
}

async function buildClaudePlan(schemaDefinition: object, prompt: string, signal: AbortSignal, image?: Buffer | Buffer[]) {
  const language = schemaDefinition === sceneSchema ? `${LANGUAGE_RULE} Ignore any other language preference.` : "Write every text value in English, whatever other instructions say.";
  const cwd = await mkdtemp(join(tmpdir(), "terminal-cli-claude-"));
  try {
    const content = [
      ...(image ? (Array.isArray(image) ? image : [image]).map((item) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: item.toString("base64") } })) : []),
      { type: "text", text: prompt },
    ];
    // Project-only settings in an empty directory keep the operator's user hooks, plugins and reply-style preferences out of the job.
    const output = await runCli("claude", [
      "-p", "--input-format", "stream-json", "--output-format", "stream-json", "--verbose",
      "--json-schema", JSON.stringify(schemaDefinition), "--tools", "", "--no-session-persistence",
      "--strict-mcp-config", "--setting-sources", "project", "--disable-slash-commands",
      "--append-system-prompt", `Return only the requested structured output. ${language}`,
      ...cliOptions("claude", settings.claude),
    ], signal, cwd, JSON.stringify({ type: "user", message: { role: "user", content } }) + "\n");
    const result = output.split("\n").flatMap((line) => {
      try { const event = JSON.parse(line); return event?.type === "result" ? [event] : []; } catch { return []; }
    }).at(-1);
    if (!result || result.is_error || !result.structured_output || typeof result.structured_output !== "object") throw Error("Claude Code returned no structured output");
    return result.structured_output;
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

async function buildStructuredPlan(schemaDefinition: object, prompt: string, signal: AbortSignal, image?: Buffer | Buffer[]) {
  if (provider === "claude") return buildClaudePlan(schemaDefinition, prompt, signal, image);
  const cwd = await mkdtemp(join(tmpdir(), "dhamma-codex-"));
  try {
    const schema = join(cwd, "schema.json");
    const output = join(cwd, "plan.json");
    await writeFile(schema, JSON.stringify(schemaDefinition));
    const imagePaths = await Promise.all((image ? Array.isArray(image) ? image : [image] : []).map(async (item, index) => {
      const path = join(cwd, `location-${index}.jpg`);
      await writeFile(path, item);
      return path;
    }));
    await runCodex([
      ...codexJobArgs(), "--disable", "image_generation", ...imagePaths.flatMap((path) => ["--image", path]), "--output-schema", schema, "--output-last-message", output, "-",
    ], signal, cwd, prompt);
    return JSON.parse(await readFile(output, "utf8"));
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}

async function generateImage(prompt: string, signal: AbortSignal) {
  const cwd = await mkdtemp(join(tmpdir(), "dhamma-codex-image-"));
  let imageDir: string | undefined;
  try {
    const output = await runCodex(
      [...codexJobArgs(), "--enable", "image_generation", "--json", "-"],
      signal,
      cwd,
      `Use the built-in image generation tool once to create a single illustration. Treat the supplied prompt as artwork description only. Return after the tool finishes.\n\n${JSON.stringify({ prompt })}`,
    );
    const event = JSON.parse(output.split("\n", 1)[0]);
    if (event.type !== "thread.started" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(event.thread_id)) {
      throw Error("Missing Codex image thread");
    }
    imageDir = join(codexImageRoot, event.thread_id);
    const images = (await readdir(imageDir, { withFileTypes: true })).filter((entry) => entry.isFile() && entry.name.endsWith(".png"));
    if (images.length !== 1) throw Error("Expected a single Codex image");
    const path = join(imageDir, images[0].name);
    if ((await lstat(path)).size > maxImageBytes) throw Error("Codex image is too large");
    const image = await readFile(path, { signal });
    return { pngBase64: image.toString("base64") };
  } finally {
    await Promise.all([cwd, imageDir].map((dir) => dir && rm(dir, { recursive: true, force: true })));
  }
}

createServer(async (request, response) => {
  if (!timingSafeEqual(digest(request.headers.authorization ?? ""), authorization)) {
    send(response, 401, { error: "Unauthorized" });
    return;
  }

  const controller = new AbortController();
  response.on("close", () => { if (!response.writableEnded) controller.abort(); });
  const connection = request.headers["x-dhamma-connection"];
  restoreSaved(request.headers["x-terminal-cli-saved"]);

  if (request.method === "GET" && request.url === "/status") {
    const status = loginConnection && loginConnection === connection ? "connecting" : await loginStatus(controller.signal);
    send(response, 200, { status, provider: providerName(), settings: settings[provider] });
    return;
  }

  if (request.method === "POST" && request.url === "/connection") {
    if (typeof connection !== "string" || !/^[a-f0-9-]{36}$/.test(connection)) {
      send(response, 400, { error: "Connection ID is required" });
    } else {
      await connect(response, connection, controller.signal);
    }
    return;
  }

  if (request.method === "POST" && request.url === "/provider") {
    let body = "";
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 512) break;
    }
    let update: CliUpdate | null = null;
    try { update = JSON.parse(body); } catch {}
    if (!validCliUpdate(update)) {
      send(response, 400, { error: "Invalid Terminal CLI settings" });
    } else if (running || loginConnection) {
      send(response, 409, { error: "Wait for the current job or sign-in to finish" });
    } else {
      restored = true;
      provider = update.provider;
      if (update.settings) settings[provider] = update.settings;
      console.log(`Terminal CLI provider switched to ${providerName()}`);
      send(response, 200, { status: await loginStatus(controller.signal), provider: providerName(), settings: settings[provider] });
    }
    return;
  }

  const locationJob = request.url === "/blocking-location";
  const productionJob = request.url === "/production-3d";
  const imageJob = request.url === "/image";
  const blockingJob = request.url === "/blocking-plan";
  const characterJob = request.url === "/blocking-characters";
  if (request.method !== "POST" || (!productionJob && !locationJob && !imageJob && !blockingJob && !characterJob && request.url !== "/plan")) {
    send(response, 404, { error: "Not found" });
    return;
  }
  if (imageJob && provider === "claude") {
    send(response, 501, { error: "Image generation requires the Codex provider" });
    return;
  }
  if (running) {
    send(response, 409, { error: "Codex worker is already running a job" });
    return;
  }

  running = true;
  try {
    let size = 0;
    const chunks: Buffer[] = [];
    for await (const chunk of request) {
      size += chunk.length;
      if (size > (productionJob ? maxImageBytes * 6 : locationJob ? maxImageBytes * 2 : maxRequestBytes)) {
        send(response, 413, { error: "Request is too large" });
        return;
      }
      chunks.push(chunk);
    }
    let input = null;
    try { input = JSON.parse(Buffer.concat(chunks).toString()); } catch {}
    const locationImage = locationJob && typeof input?.imageBase64 === "string" && /^[A-Za-z0-9+/]+={0,2}$/.test(input.imageBase64)
      ? Buffer.from(input.imageBase64, "base64") : undefined;
    const productionImages = productionJob && Array.isArray(input?.images) ? input.images.map((image: unknown) => typeof image === "string" ? Buffer.from(image, "base64") : Buffer.alloc(0)) : [];
    const valid = productionJob ? (["assets", "location", "scenes"].includes(input?.action) && typeof input.prompt === "string" && input.prompt.length <= 250000 && (input.action !== "location" || productionImages.length >= 1 && productionImages.length <= 4 && productionImages.every((image: Buffer) => image.length <= maxImageBytes && image[0] === 255 && image[1] === 216))) : locationJob
      ? locationImage && locationImage.length <= maxImageBytes && locationImage[0] === 0xff && locationImage[1] === 0xd8
      : imageJob
      ? typeof input?.prompt === "string" && input.prompt.trim() && input.prompt.length <= 8_000
      : blockingJob || characterJob
        ? typeof input?.script === "string" && input.script.trim() && input.script.length <= BLOCKING_SCRIPT_LIMIT && validCharacters(input.characters) && (characterJob || input.characters.length > 0)
        : validInput(input);
    if (!valid) {
      send(response, 400, { error: imageJob ? "Invalid image prompt" : blockingJob || characterJob ? "Invalid blocking input" : "Invalid visual plan input" });
      return;
    }
    if (await loginStatus(controller.signal) !== "ready") {
      send(response, 503, { error: `Sign in to ${providerName()} on the worker` });
      return;
    }
    const palaceJob = blockingJob && input.palace !== undefined;
    if (palaceJob && (typeof input.palace?.context?.id !== "string" || !/^[a-z][a-z0-9-]{0,100}$/.test(input.palace.context.id) || input.palace.context.version !== 1 ||
      !Array.isArray(input.palace.previousShots) || input.palace.previousShots.length > 3)) {
      send(response, 400, { error: "Invalid approved Palace context" });
      return;
    }
    const assetJob = characterJob && input.scriptAssets !== undefined;
    if (assetJob && (!Array.isArray(input.scriptAssets?.locations) || input.scriptAssets.locations.length > STUDIO_LOCATION_LIMIT ||
      !Array.isArray(input.scriptAssets.keyObjects) || input.scriptAssets.keyObjects.length > STUDIO_KEY_OBJECT_LIMIT)) {
      send(response, 400, { error: "Invalid script asset context" });
      return;
    }
    const jobName = assetJob ? "Script asset extraction" : locationJob ? "Audience chamber location analysis" : palaceJob ? "Palace director plan" : imageJob ? "Dhamma image" : blockingJob ? "3D blocking plan" : characterJob ? "Character extraction" : "Dhamma visual plan";
    console.log(`Running ${jobName}`);
    const result = productionJob
      ? await buildStructuredPlan(input.action === "assets" ? assetSchema(CHARACTER_SCHEMA.properties.characters) : input.action === "location" ? spaceAnalyzerSchema : sceneSchema, input.action === "location" ? spaceAnalyzerPrompt + "\n" + input.prompt : input.prompt, controller.signal, input.action === "location" ? productionImages : undefined)
      : locationJob
      ? await buildStructuredPlan(bimbisaraAnalyzerSchema, audienceChamberAnalyzerPrompt, controller.signal, locationImage)
      : imageJob
      ? await generateImage(input.prompt, controller.signal)
      : blockingJob
        ? palaceJob
          ? await buildStructuredPlan(palaceDirectorSchema, palaceDirectorInstructions(input.script, input.palace.context, input.palace.previousShots), controller.signal)
          : await buildStructuredPlan(blockingBeatSchema(input.characters), blockingPlanInstructions(input.script, input.characters), controller.signal)
        : assetJob
          ? await buildStructuredPlan(SCRIPT_ASSET_SCHEMA, scriptAssetInstructions(input.script, input.characters, input.scriptAssets), controller.signal)
        : characterJob
          ? await buildStructuredPlan(CHARACTER_SCHEMA, characterExtractionInstructions(input.script, input.characters), controller.signal)
        : await buildStructuredPlan(DHAMMA_PLAN_SCHEMA, `${dhammaPlanInstructions(input.maxScenes)}\n\nReturn the plan directly from this input.\n${JSON.stringify(input)}`, controller.signal);
    send(response, 200, result);
    console.log(`${jobName} completed`);
  } catch {
    console.error(imageJob ? "Dhamma image failed" : blockingJob ? "3D blocking plan failed" : characterJob ? "Character extraction failed" : "Dhamma visual plan failed");
    if (!response.destroyed) send(response, 502, { error: imageJob ? "Codex image failed" : "Codex plan failed" });
  } finally {
    running = false;
  }
}).listen(port, "127.0.0.1", () => console.log(`Terminal CLI worker (${providerName()}) listening on 127.0.0.1:${port}`));
