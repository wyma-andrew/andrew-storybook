import { afterEach, describe, expect, it, vi } from "vitest";
import { notifyMovieRecapCompleted } from "./movie-recap-telegram";
import { run } from "./movie-recap-ffmpeg";
import type { MovieRecapProject } from "./api/types";

vi.mock("./movie-recap-ffmpeg", () => ({
  FFMPEG: "ffmpeg",
  run: vi.fn(async (_command: string, args: string[]) => {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(args.at(-1)!, new Uint8Array([255, 216, 255, 217]));
  }),
}));

const project = { id: "project-1", name: "My recap" } as MovieRecapProject;
const db = (owner: string) => ({ from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { owner_id: owner }, error: null }) }) }) }) }) as unknown as Parameters<typeof notifyMovieRecapCompleted>[0];

function configure() {
  vi.stubEnv("TELEGRAM_BOT_TOKEN", "test-token");
  vi.stubEnv("TELEGRAM_CHAT_ID", "@test-channel");
  vi.stubEnv("TELEGRAM_RECAP_OWNER_ID", "owner-1");
  vi.stubEnv("TELEGRAM_RECAP_APP_URL", "https://example.com");
}

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("Movie Recap Telegram notifications", () => {
  it("does not notify about another account or when configuration is incomplete", async () => {
    configure();
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    await notifyMovieRecapCompleted(db("owner-2"), project, undefined, { kind: "narrative", beats: 12, failedBeats: 0 });
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "");
    await notifyMovieRecapCompleted(db("owner-1"), project, undefined, { kind: "render", durationS: 60, warning: null });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("posts completion details and the applicable project step", async () => {
    configure();
    const fetch = vi.fn<(url: string, options: RequestInit) => Promise<{ ok: boolean }>>(async () => ({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await notifyMovieRecapCompleted(db("owner-1"), project, undefined, { kind: "narrative", beats: 12, failedBeats: 0 });
    await notifyMovieRecapCompleted(db("owner-1"), project, undefined, { kind: "render", durationS: 75, warning: null });
    const bodies = fetch.mock.calls.map(([, options]) => JSON.parse(String(options.body)));
    expect(bodies[0]).toMatchObject({ chat_id: "@test-channel", text: expect.stringContaining("Narrative ready") });
    expect(bodies[0].reply_markup.inline_keyboard[0][0].url).toContain("?step=script");
    expect(bodies[1].text).toContain("Final video ready");
    expect(bodies[1].reply_markup.inline_keyboard[0][0].url).toContain("?step=review");
    expect(bodies[0].text).toContain("#narrative");
    expect(bodies[1].text).toContain("#render");
  });

  it("tags a failed archive move and links to the Archive tab", async () => {
    configure();
    const fetch = vi.fn<(url: string, options: RequestInit) => Promise<{ ok: boolean }>>(async () => ({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    await notifyMovieRecapCompleted(db("owner-1"), project, undefined, { kind: "archive", videos: 1, error: "Access Denied" });
    const body = JSON.parse(String(fetch.mock.calls[0][1].body));
    expect(body.text).toContain("#archive #failed");
    expect(body.reply_markup.inline_keyboard[0][0].url).toContain("?tab=archive");
  });

  it("sends the project cover with a formatted caption and review button", async () => {
    configure();
    const fetch = vi.fn<(url: string, options: RequestInit) => Promise<{ ok: boolean; status: number }>>(async () => ({ ok: true, status: 200 }));
    vi.stubGlobal("fetch", fetch);
    await notifyMovieRecapCompleted(db("owner-1"), { ...project, name: "Film & family", coverUrl: "https://example.com/cover.jpg" }, undefined, { kind: "render", durationS: 75, warning: null });
    const [url, options] = fetch.mock.calls[0];
    const body = options.body as FormData;
    expect(url).toMatch(/sendPhoto$/);
    expect(body.get("photo")).toBeInstanceOf(Blob);
    expect(body.get("caption")).toContain("<b>Film &amp; family</b>");
    expect(JSON.parse(String(body.get("reply_markup"))).inline_keyboard[0][0].text).toBe("Open Review");
    expect(run).toHaveBeenCalledWith("ffmpeg", expect.arrayContaining([expect.stringContaining("scale=640:640:force_original_aspect_ratio=decrease")]), expect.any(AbortSignal));
  });
});
