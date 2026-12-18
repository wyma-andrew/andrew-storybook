import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { FFMPEG, run } from "./movie-recap-ffmpeg";
import type { MovieRecapEpisode, MovieRecapProject } from "./api/types";
import { formatDuration } from "./movie-recap";
import type { supabaseRoute } from "./supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;
type Completion =
  | { kind: "narrative"; beats: number; failedBeats: number }
  | { kind: "render"; durationS: number; warning: string | null }
  | { kind: "tiktok"; videos: number; error: string | null };

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

async function squareCover(url: string) {
  const dir = await mkdtemp(path.join(tmpdir(), "recap-telegram-"));
  try {
    const output = path.join(dir, "cover.jpg");
    await run(FFMPEG, ["-y", "-i", url, "-vf", "scale=640:640:force_original_aspect_ratio=decrease:force_divisible_by=2,pad=640:640:(ow-iw)/2:(oh-ih)/2:color=0x15171c,setsar=1", "-frames:v", "1", "-q:v", "3", "-update", "1", output], AbortSignal.timeout(15000));
    return new Blob([new Uint8Array(await readFile(output))], { type: "image/jpeg" });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export async function notifyMovieRecapCompleted(db: Db, project: Pick<MovieRecapProject, "id" | "name" | "coverUrl">, episode: MovieRecapEpisode | undefined, completion: Completion) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const ownerId = process.env.TELEGRAM_RECAP_OWNER_ID?.trim();
  if (!token || !chatId || !ownerId) return;

  try {
    const { data, error } = await db.from("movie_recap_projects").select("owner_id").eq("id", project.id).maybeSingle();
    if (error || data?.owner_id !== ownerId) return;

    const title = completion.kind === "narrative"
      ? completion.failedBeats ? "⚠️ Narrative needs review" : "📝 Narrative ready"
      : completion.kind === "tiktok"
        ? completion.error ? "⚠️ Move to Archive failed" : "📦 Moved to Archive"
        : "🎬 Final video ready";
    const lines = [`<b>${title}</b>`, "<i>AI Storybook · Movie Recap</i>", "", `<b>${escapeHtml(project.name.slice(0, 200))}</b>`];
    if (episode) lines.push(`<b>Episode:</b> ${escapeHtml(episode.name.slice(0, 100))}`);
    lines.push("");
    if (completion.kind === "narrative") {
      lines.push(`<b>Narrative beats:</b> ${completion.beats}`);
      if (completion.failedBeats) lines.push(`⚠️ ${completion.failedBeats} beats need voice repair`);
    } else if (completion.kind === "tiktok") {
      if (completion.error) lines.push(`<b>Error:</b> ${escapeHtml(completion.error.slice(0, 300))}`, "The project was not deleted. Retry from the Archive tab.");
      else lines.push(`<b>Videos:</b> ${completion.videos}`, "The project was deleted from main storage.");
    } else {
      lines.push(`<b>Duration:</b> ${formatDuration(completion.durationS)}`);
      if (completion.warning) lines.push("⚠️ Timeline warning: review before publishing");
    }
    const appUrl = process.env.TELEGRAM_RECAP_APP_URL?.trim();
    let replyMarkup: { inline_keyboard: { text: string; url: string }[][] } | undefined;
    if (appUrl) {
      try {
        const link = new URL(completion.kind === "tiktok" ? "/movie-recap" : `/movie-recap/${project.id}`, appUrl);
        if (completion.kind === "tiktok") link.searchParams.set("tab", "archive");
        else link.searchParams.set("step", completion.kind === "narrative" ? "script" : "review");
        if (episode) link.searchParams.set("episode", episode.id);
        const label = completion.kind === "narrative" ? "Open Narrative" : completion.kind === "tiktok" ? "Open Archive" : "Open Review";
        if (["https:", "http:"].includes(link.protocol)) replyMarkup = { inline_keyboard: [[{ text: label, url: link.toString() }]] };
      } catch { /* An invalid optional link must not prevent the notification. */ }
    }

    // Telegram lists every message with a tapped hashtag, which is how old notices are found.
    const tags = [completion.kind === "tiktok" ? "#archive" : `#${completion.kind}`];
    if (completion.kind === "tiktok" && completion.error) tags.push("#failed");
    if ((completion.kind === "narrative" && completion.failedBeats) || (completion.kind === "render" && completion.warning)) tags.push("#review");
    lines.push("", tags.join(" "));

    const caption = lines.join("\n");
    const base = { chat_id: chatId, parse_mode: "HTML", reply_markup: replyMarkup };
    const sendText = () => fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...base, text: caption, link_preview_options: { is_disabled: true } }),
      signal: AbortSignal.timeout(10000),
    });
    const cover = project.coverUrl;
    const photo = cover && /^https?:\/\//i.test(cover) ? await squareCover(cover).catch(() => null) : null;
    let response: Response;
    if (photo) {
      const form = new FormData();
      form.set("chat_id", chatId);
      form.set("parse_mode", "HTML");
      form.set("caption", caption);
      if (replyMarkup) form.set("reply_markup", JSON.stringify(replyMarkup));
      form.set("photo", photo, "cover.jpg");
      response = await fetch(`https://api.telegram.org/bot${token}/sendPhoto`, { method: "POST", body: form, signal: AbortSignal.timeout(10000) });
      if (response.status === 400) response = await sendText();
    } else {
      response = await sendText();
    }
    if (!response.ok) console.warn(`[MovieRecapTelegram] project=${project.id} Telegram returned HTTP ${response.status}.`);
  } catch {
    console.warn(`[MovieRecapTelegram] project=${project.id} notification failed.`);
  }
}
