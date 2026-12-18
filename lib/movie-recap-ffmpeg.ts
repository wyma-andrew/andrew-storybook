import { execFile } from "node:child_process";
import { promisify } from "node:util";
import ffmpegStatic from "ffmpeg-static";
import ffprobeStatic from "ffprobe-static";
import { ffprobeFor } from "./movie-recap-captions";

const execFileAsync = promisify(execFile);

// Vercel has no system ffmpeg; the static builds are the fallback there. See history/movie-recap.md.
export const FFMPEG = process.env.FFMPEG_PATH || ffmpegStatic || "ffmpeg";
export const FFPROBE = process.env.FFMPEG_PATH ? ffprobeFor(process.env.FFMPEG_PATH) : ffprobeStatic.path;

export async function run(cmd: string, args: string[], signal?: AbortSignal) {
  await execFileAsync(cmd, args, { maxBuffer: 1024 * 1024 * 64, signal });
}

// Same call, but hands back what ffmpeg SAID. Several filters report their
// findings on stderr rather than producing output — `cropdetect` is one — so a
// caller that needs those has to read them.
export async function runReadingStderr(cmd: string, args: string[], signal?: AbortSignal) {
  const { stderr } = await execFileAsync(cmd, args, { maxBuffer: 1024 * 1024 * 64, signal });
  return stderr;
}

export async function runReportingFrames(cmd: string, args: string[], signal: AbortSignal | undefined, report: (frames: number) => PromiseLike<unknown>) {
  let buffer = "";
  let latest = 0;
  let reported = 0;
  let inFlight: Promise<void> | undefined;
  const flush = () => {
    if (inFlight || latest <= reported) return;
    reported = latest;
    inFlight = Promise.resolve().then(() => report(reported)).then(() => undefined, () => undefined).finally(() => {
      inFlight = undefined;
      flush();
    });
  };

  const execution = new Promise<void>((resolve, reject) => {
    const child = execFile(cmd, ["-progress", "pipe:1", "-stats_period", "2", "-nostats", ...args], { maxBuffer: 1024 * 1024 * 64, signal }, error => error ? reject(error) : resolve());
    child.stdout?.on("data", (chunk: Buffer | string) => {
      buffer += chunk.toString();
      const lines = buffer.split(/\r?\n/);
      buffer = lines.pop() ?? "";
      for (const line of lines) {
        const match = /^frame=\s*(\d+)$/.exec(line);
        if (match) latest = Math.max(latest, Number(match[1]));
      }
      flush();
    });
  });
  try {
    await execution;
  } finally {
    while (inFlight) await inFlight;
  }
}
