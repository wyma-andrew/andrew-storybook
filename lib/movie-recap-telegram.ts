import type { MovieRecapEpisode, MovieRecapProject } from "./api/types";
import { formatDuration } from "./movie-recap";
import type { supabaseRoute } from "./supabase/route";

type Db = Awaited<ReturnType<typeof supabaseRoute>>;
type Completion =
  | { kind: "narrative"; beats: number; failedBeats: number }
  | { kind: "render"; durationS: number; warning: string | null };

function escapeHtml(value: string) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
}

export async function notifyMovieRecapCompleted(db: Db, project: MovieRecapProject, episode: MovieRecapEpisode | undefined, completion: Completion) {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  const ownerId = process.env.TELEGRAM_RECAP_OWNER_ID?.trim();
  if (!token || !chatId || !ownerId) return;

  try {
    const { data, error } = await db.from("movie_recap_projects").select("owner_id").eq("id", project.id).maybeSingle();
    if (error || data?.owner_id !== ownerId) return;

    const title = completion.kind === "narrative"
      ? completion.failedBeats ? "⚠️ Narrative needs review" : "📝 Narrative ready"
      : "🎬 Final video ready";
    const lines = [`<b>${title}</b>`, "<i>AI Storybook · Movie Recap</i>", "", `<b>${escapeHtml(project.name.slice(0, 200))}</b>`];
    if (episode) lines.push(`<b>Episode:</b> ${escapeHtml(episode.name.slice(0, 100))}`);
    if (completion.kind === "narrative") {
      lines.push(`<b>Narrative beats:</b> ${completion.beats}`);
      if (completion.failedBeats) lines.push(`⚠️ ${completion.failedBeats} beats need voice repair`);
    } else {
      lines.push(`<b>Duration:</b> ${formatDuration(completion.durationS)}`);
      if (completion.warning) lines.push("⚠️ Timeline warning: review before publishing");
    }
    const appUrl = process.env.TELEGRAM_RECAP_APP_URL?.trim();
    let replyMarkup: { inline_keyboard: { text: string; url: string }[][] } | undefined;
    if (appUrl) {
      try {
        const link = new URL(`/movie-recap/${project.id}`, appUrl);
        link.searchParams.set("step", completion.kind === "narrative" ? "script" : "review");
        if (episode) link.searchParams.set("episode", episode.id);
        if (["https:", "http:"].includes(link.protocol)) replyMarkup = { inline_keyboard: [[{ text: completion.kind === "narrative" ? "Open Narrative" : "Open Review", url: link.toString() }]] };
      } catch { /* An invalid optional link must not prevent the notification. */ }
    }

    const caption = lines.join("\n");
    const base = { chat_id: chatId, parse_mode: "HTML", reply_markup: replyMarkup };
    const send = (method: "sendPhoto" | "sendMessage", content: object) => fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...base, ...content }),
      signal: AbortSignal.timeout(10000),
    });
    const cover = project.coverUrl;
    const usePhoto = Boolean(cover && /^https?:\/\//i.test(cover));
    let response = usePhoto
      ? await send("sendPhoto", { photo: cover, caption })
      : await send("sendMessage", { text: caption, link_preview_options: { is_disabled: true } });
    if (usePhoto && response.status === 400) response = await send("sendMessage", { text: caption, link_preview_options: { is_disabled: true } });
    if (!response.ok) console.warn(`[MovieRecapTelegram] project=${project.id} Telegram returned HTTP ${response.status}.`);
  } catch {
    console.warn(`[MovieRecapTelegram] project=${project.id} notification failed.`);
  }
}
