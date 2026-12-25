export type RecapSource = {
  id: string;
  url: string;
  title: string;
  used: boolean;
};

export type RecapSourcePatch = Pick<RecapSource, "used">;

export const RECAP_SOURCE_COLUMNS = "id, url, title, used";

export function youtubeId(value: string): string | null {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const host = url.hostname.replace(/^(www|m|music)\./, "");
  let id: string | null | undefined = null;
  if (host === "youtu.be") id = url.pathname.split("/")[1];
  else if (host === "youtube.com") {
    id = url.searchParams.get("v") ?? url.pathname.match(/^\/(?:shorts|embed|live)\/([^/]+)/)?.[1];
  }
  return id && /^[\w-]{11}$/.test(id) ? id : null;
}

// YouTube links collapse to one form so the same video cannot be saved twice.
export function normalizeSourceUrl(value: string): string | null {
  const text = value.trim();
  const withScheme = /^[a-z]+:\/\//i.test(text) ? text : `https://${text}`;
  const id = youtubeId(withScheme);
  if (id) return `https://www.youtube.com/watch?v=${id}`;
  try {
    const url = new URL(withScheme);
    return /^https?:$/.test(url.protocol) && url.hostname.includes(".") ? url.href : null;
  } catch {
    return null;
  }
}

const FILLER_WORDS = new Set(["a", "an", "the", "full", "movie", "film", "recap", "recapped", "explained", "video", "official", "hd", "mp4", "mov", "mkv", "webm", "360p", "480p", "720p", "1080p", "2160p"]);

const MATCH_THRESHOLD = 0.7;

// "(1)" is what a repeated download adds; four digits are a year and stay.
function titleWords(value: string) {
  const words = value.toLowerCase().replace(/\(\d{1,2}\)/g, " ").split(/[^\p{L}\p{M}\p{N}]+/u);
  return new Set(words.filter((word) => word && !FILLER_WORDS.has(word)));
}

const partNumber = (value: string) => value.match(/part[\W_]*(\d+)/i)?.[1];

/** 0 when the source is not this file, up to 1 when every word is there. */
export function matchScore(source: Pick<RecapSource, "title" | "url">, names: string[]) {
  const videoId = youtubeId(source.url);
  const title = titleWords(source.title);
  return Math.max(0, ...names.map((name) => {
    if (videoId && name.includes(videoId)) return 1;
    const [part, otherPart] = [partNumber(source.title), partNumber(name)];
    if (part && otherPart && part !== otherPart) return 0;
    const other = titleWords(name);
    const [short, long] = title.size <= other.size ? [title, other] : [other, title];
    // A single shared word matches far too much ("Tiger" against "Paper Tiger").
    if (!short.size || (short.size === 1 && long.size > 1)) return 0;
    const score = [...short].filter((word) => long.has(word)).length / short.size;
    return score >= MATCH_THRESHOLD ? score : 0;
  }));
}

const MIN_TITLE_KEY_LENGTH = 10;

function titleKey(value: string) {
  return value.normalize("NFKC").toLowerCase().replace(/\(\d{1,2}\)/g, "").replace(/[^\p{L}\p{M}\p{N}]+/gu, "");
}

/**
 * The one source this file was downloaded from, or null when unsure. Downloaders
 * cut long titles, so the file name only has to be the start of the title.
 * Stricter than matchScore because it interrupts with a dialog; see history/recap-sources.md 2026-12-26.
 */
export function findSourceForFile<T extends Pick<RecapSource, "title">>(sources: T[], fileName: string): T | null {
  const key = titleKey(fileName.replace(/\.[a-z0-9]{2,4}$/i, ""));
  if (key.length < MIN_TITLE_KEY_LENGTH) return null;
  const exact = sources.filter((source) => titleKey(source.title) === key);
  if (exact.length) return exact.length === 1 ? exact[0] : null;
  const matches = sources.filter((source) => {
    const title = titleKey(source.title);
    // "Part 1" is not the start of "Part 10".
    return title.startsWith(key) && !(/\d$/.test(key) && /^\d/.test(title.slice(key.length)));
  });
  return matches.length === 1 ? matches[0] : null;
}
