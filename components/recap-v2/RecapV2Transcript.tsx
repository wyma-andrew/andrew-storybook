"use client";

import { useState } from "react";
import { AlertTriangle, AudioLines, Check, Clapperboard, ChevronDown, ChevronRight, Copy, ExternalLink, FileText, Languages, ScrollText, Sparkles, Upload } from "lucide-react";
import { Dialog, Radio, Menu, MenuItem, MenuTrigger, Select, SelectOption, Textarea, toast, useFilePicker } from "@geckoui/geckoui";
import type { RecapV2Project, RecapV2SpeechLanguage, RecapV2VisionProvider } from "@/lib/api/types";
import { Button as AppButton, LoadingButton } from "@/components/ui/Button";
import { RECAP_V2_SCENE_TAG, formatRecapV2SourceTranscript } from "@/lib/recap-v2-source-transcript";
import { parseTimestampedBlocks } from "@/lib/recap-v2-manual-script";
import { RECAP_V2_MAX_NARRATION_LINE_CHARS } from "@/lib/constants/recap-v2";
import { RecapV2TranscriptProgress } from "./RecapV2TranscriptProgress";
import { showRecapV2SceneCuts } from "./RecapV2SceneCutsDialog";
import { recapLineCeiling } from "@/lib/recap-v2-recap-length";

type TranscriptMode = "manual" | "auto";

function cleanImportedTranscript(raw: string) {
  return formatRecapV2SourceTranscript(raw.replace(/&#x20;|&#32;|&nbsp;/gi, " "));
}


function SavedMark({ saved }: { saved: boolean }) {
  return (
    <Check
      size={14}
      aria-label={saved ? "Saved" : "Not saved yet"}
      className={`transition-colors duration-300 ${saved ? "text-ok" : "text-fg-3"}`}
    />
  );
}

function formatStamp(seconds: number) {
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
}

function formatTimestampedStoryPaste(raw: string) {
  return raw
    .replace(/\r\n?/g, "\n")
    .replace(/([^\n])[\t ]+(?=\d{1,2}:\d{2}\b)/g, "$1\n");
}

// Shared by every prompt below so the three never drift apart in voice.
const NARRATION_STYLE = `STYLE
- Write like a Burmese YouTube movie-recap narrator speaking continuously over the video, as if explaining the story to a friend.
- Use everyday spoken Burmese — not formal written Burmese, news-report style, subtitle style, or textbook translation.
- Casual, clear, fast-moving, and easy to listen to.
- Link lines with natural connectors so the narration flows from one line into the next, e.g. "အဲ့ဒီနောက်", "ဒီလိုနဲ့", "အဲဒီအချိန်မှာ", "ဒါပေမယ့်", "တစ်ဖက်မှာတော့", "နောက်တစ်နေ့မှာ", "အဲ့လိုဖြစ်နေရင်း" — only where they sound natural, and without overusing the same one.
- Describe what happens directly and confidently, as if the narrator is watching it.
- Labels such as "Man A" or "Woman B" in [Scene] lines mark the same person every time they appear. Never say the label: use the character's name once the dialogue reveals it, otherwise a short natural description (e.g. the bearded man).`;

const NARRATION_WORDING = `WORDING
- Rewrite English sentence structure into natural Burmese word order. Never translate word-for-word.
- Omit subjects and pronouns where Burmese speech naturally allows it, and avoid repeating the same name unnecessarily.
- For English names, acronyms and terms that will be read aloud, use Burmese phonetic spelling when it helps TTS pronunciation (e.g. CIA → စီအိုင်အေ).
- Write every number in the narration as Burmese words, never as digits (Burmese or Arabic), so TTS reads it exactly as written: 3 years → သုံးနှစ်; in 1999 → တစ်ထောင့်ကိုးရာကိုးဆယ့်ကိုး ခုနှစ်မှာ; 80,000 feet → ပေ ရှစ်သောင်း; 2.5 → နှစ်ဒသမငါး; 50% → ငါးဆယ်ရာခိုင်နှုန်း.
- Codes and names that are read digit by digit stay digit by digit, in words: 007 → သုညသုညခုနစ်.
- Timestamps stay exactly as they are.
- Avoid formal fillers such as "ဖြစ်ကြောင်း", "ဟုဆိုသည်", "တွေ့ရှိရသည်", "လုပ်ဆောင်ခဲ့သည်".
- Avoid hearsay endings such as "တဲ့", "လို့ဆိုပါတယ်", "လို့သိရပါတယ်" when describing what happens on screen; use them only for reported speech.
- Avoid "လုပ်ရတယ်" unless the source actually means "must / has to".`;

const NARRATION_STYLE_REFERENCE = `STYLE REFERENCE (match its tone and rhythm only — do not copy its content):
"မြောက်ကိုရီးယားစစ်တပ်ရဲ့ တပ်စခန်းတစ်ခုမှာ စစ်သားတစ်ယောက်က လူမသိအောင် တစ်ယောက်တည်း ခိုးထွက်လာပြီး လေဝင်ပေါက်ထဲဝင်ကာ သူသိမ်းထားတဲ့မြေပုံကို ထုတ်ကြည့်ပါတယ်။ ပြီးတော့ သံလိုက်အိမ်မြှောင်ပြတဲ့လမ်းအတိုင်း လျှပ်စစ်လွှတ်ထားတဲ့ ခြံစည်းရိုးကိုကျော်ပြီး ရှေ့ဆက်သွားပါတယ်။ လမ်းတစ်လျှောက်မှာလည်း မြေပုံပေါ်မပါသေးတဲ့ မြေမြှုပ်မိုင်းနေရာတွေကို တွေ့သမျှ ထပ်မှတ်ထားရင်း အဝေးမှာ မီးတွေထိန်ထိန်လင်းနေတဲ့ နယ်စပ်ဘက်ကို မျှော်လင့်တကြီးကြည့်နေပါတယ်။"`;

function buildRecapV2TranslationPrompt(sourceText: string) {
  return `You are a Burmese movie-recap narrator. Convert the raw auto-generated transcript below into natural spoken Burmese narration, synchronized with timestamps.

STEP 1 — CLEAN THE SOURCE (do this internally; do not output it)
1. Remove sound tags such as [music], [applause], [laughter], and speaker markers ">>". Drop any line with no spoken text left.
2. Join the caption fragments and re-split them so that each line holds exactly ONE complete sentence (ending in ".", "?" or "!", including when followed by a closing quote).
3. Give each sentence the timestamp of the caption line where its first word appears. Exception: if the sentence starts in the last 1–2 words of a caption line, use the NEXT caption line's timestamp.
4. If a quote contains several sentences, split them into separate lines.
5. If two cleaned lines would get the same timestamp, join them into one line. Every timestamp must be used only once.
6. Lines tagged [Scene] describe what is on screen, not speech. Keep each one as its own line with its own timestamp — never join it with dialogue, never drop it as a sound tag.

Example:
Raw:
02:45 "I've always been able to hear.
02:46 >> [music]
02:46 >> I just thought you were deaf." Although
02:48 the man was delighted, he suddenly
02:49 remembered his confession the day
02:51 before. The girl had heard every single
02:53 word.

Cleaned:
02:45  "I've always been able to hear.
02:46  I just thought you were deaf."
02:48  Although the man was delighted, he suddenly remembered his confession the day before.
02:51  The girl had heard every single word.

STEP 2 — TRANSLATE INTO SPOKEN BURMESE NARRATION

${NARRATION_STYLE}

ACCURACY
- Keep the original meaning and order of events. Do not add information that is not in the source.
- Simplify complicated phrasing, not content. Do not drop details just to make it shorter.
- If part of the source is garbled or unclear ASR noise, do NOT guess or invent a storyline for it. Translate only what is clearly understandable; if nothing on a line is clear, keep its narration short and neutral.
- Keep names and story-specific terms (people, places, organizations, objects, technical terms) accurate and consistent throughout.

${NARRATION_WORDING}

TIMESTAMP RULES
1. Output exactly one line per cleaned source line, with the same timestamp, in the same order. Never merge, skip, or add lines.
2. Every timestamp must be followed by its narration on the same line. No timestamp may stand alone.
3. Each line must read as a complete, natural spoken chunk. Do not end a line with a word that grammatically belongs to the next line.
4. Keep each narration line to at most 6 clauses separated by "၊". If a source line is longer, narrate it more tightly in one line (keep every event, drop repetition) — never split it into new timestamps.
5. Seconds in a timestamp are 00–59 (never 31:60).

OUTPUT FORMAT
- One line per timestamp: MM:SS  Burmese narration
- Two spaces between the timestamp and the text.
- Output only the Burmese narration lines — no cleaned English, headings, notes, or explanations.

[SCENE HANDLING DIRECTIVE - STRICT]

When processing [Scene] tags in the transcript, follow these strictly:

1. UNDERSTAND THE ROLE OF [Scene]:
   - [Scene] lines are VISUAL ACTIONS (what happens on screen), NOT spoken dialogue.
   - Do NOT translate [Scene] lines directly as characters speaking.
   - Do NOT output the word "[Scene]" or any tag.
   - Instead, convert the action into fluent, natural narrative prose (e.g., "ကောင်လေးက ဆိုင်ကယ်ကို စစ်ဆေးကြည့်ပေးပါတယ်") as a movie-recap narrator describing the visual.

2. TREATMENT OF DIALOGUE LINES:
   - Lines without [Scene] tags (or following a [Scene] tag) represent what characters say.
   - Do NOT use rigid quote markers or literal repetition like "ဟုပြောသည်" or "လို့ဆိုသည်".
   - Retell the dialog naturally as part of the continuous narration flow.

3. PRESERVE LINE-BY-LINE TIMESTAMPS:
   - Keep 1-to-1 alignment with each cleaned timestamp line.
   - Output ONLY: MM:SS  [Burmese narration text]

${NARRATION_STYLE_REFERENCE}

SOURCE TEXT:
${sourceText.trim()}`;
}

// Auto mode reads a raw, uncut film and works story-first, the way recap
// channels do: Prompt A writes the narration with no timestamps, Prompt B then
// picks a source timestamp for each line. One prompt doing both kept growing
// rules that contradicted each other. See history/recap-v2.md.
const RECAP_SECONDS_PER_LINE = 10;

function buildRecapScriptPrompt(sourceText: string) {
  return `You are a Burmese movie-recap narrator. Read the transcript of a film below and write an engaging spoken Burmese recap script of its story.

ABOUT THE TRANSCRIPT
- Each line starts with a timestamp. Lines tagged [Scene] describe what is on screen; all other lines are what the characters say.
- Labels such as "Man A" or "Woman B" in [Scene] lines mark the same person every time they appear. Never say the label: use the character's name once the dialogue reveals it, otherwise use a short, natural description (e.g. the bearded man).
- The transcript is machine-made: some dialogue may be misheard, and it does not say who is speaking. If the transcript does not make clear who a person is or who said a line, describe them by what is certain instead of guessing a name, identity, or relationship.
- Use the timestamps to understand chronological order, visual changes, and the temporal distance between events. Do not include timestamps in the output. A later step will match each narration line to the corresponding source footage.

EDITORIAL OBJECTIVE
Create an engaging, self-contained movie recap that covers the whole story from beginning to end. Be selective about individual moments, but never skip an entire stretch of the film or an entire storyline.
This is a story-driven recap, NOT a scene-by-scene transcript.
- Preserve narrative continuity, character motivations, important relationships, stakes, and cause-and-effect relationships.
- Preserve setups, turning points, revelations, plot twists, climax, and resolution.
- Remove only truly redundant dialogue, filler, and pure transitions.
- When intermediate scenes are omitted, ensure that the retained story moments still connect naturally.
- Every narration line must contribute new story information.

STORY ANALYSIS
Before writing the recap, internally identify:
- The main characters and their goals.
- The central conflict and what is at stake.
- The event that starts the main story.
- Important character motivations and relationships.
- Essential setups and their later consequences.
- Major turning points, revelations, and plot twists.
- The climax, resolution, or unresolved conflict.
- For a film made of several episodes or storylines, each separate storyline and its beginning, struggle, and outcome.
Do not output this analysis.

SCENE SELECTION
Classify source moments internally:
1. ESSENTIAL — Main plot events, critical decisions, major character and relationship turning points, major revelations, climax, and resolution. Always retain.
2. SUPPORTING — Character motivations, relationships, setups, causal connections, and the key beats of each storyline (the problem, how the character faces it, and the result). Retain only what the viewer needs to follow the story; fold the rest into a short narrative bridge.
3. COMPRESSIBLE — Travel, preparation, and minor conversations. Convey their information through a short narrative bridge.
4. DISPOSABLE — Only clear filler: pure repetition, small talk with no story value, and moments that change nothing. Omit these.
Do not retain a moment merely because it is visually interesting. Retain it because it serves the story.

NARRATIVE NECESSITY TEST
Before omitting any story moment, ask: would removing this moment cause the viewer to misunderstand a later event, a character's motivation, an important relationship, a major revelation, or the outcome?
- If yes, retain it.
- If its essential information can be conveyed naturally through a short narrative bridge, omit the separate visual moment.
- Never remove an essential setup simply because its importance becomes apparent only later.
Preserve narrative dependencies, not scene coverage.

NARRATIVE CONTINUITY
- Tell the story in the order it is presented in the source film, so each narration line can be matched to a later part of the footage than the preceding line.
- Maintain clear cause-and-effect relationships between retained moments.
- Avoid unexplained changes in character motivations, relationships, locations, or circumstances.
- Preserve meaningful developments in character behavior and relationships as the story progresses, when supported by the transcript.
- When two retained moments would not connect naturally, include a short narrative bridge within the narration line.
- A narrative bridge may briefly reference an omitted event supported by the transcript, but the line must remain visually anchored to one primary on-screen moment.
- Never invent events, motivations, relationships, or information not supported by the transcript.

LENGTH AND COVERAGE
- There is no target line count and no fixed percentage of the source film. The story decides the length.
- Spread the lines across the whole film. Never skip an entire stretch of the film or an entire storyline, and do not spend many lines early and then rush or skip the later parts.
- Do not stop the recap early. The final line must come from the last part of the transcript.
- Do not pad with filler narration, and do not drop essential story information. If a stretch of the film truly has no story content, skip it.

ONE LINE = ONE ON-SCREEN MOMENT
This is a strict technical requirement.
- Each narration line must correspond to one distinct, identifiable on-screen moment supported by the transcript and its [Scene] descriptions.
- Each line describes one primary action, event, or visual situation that can be represented by a single continuous source clip of about 10 seconds.
- Never combine separate scenes, locations, or temporally separated actions into one narration line.
- If two distinct moments are essential, give each its own narration line.
- Do not merge separate moments merely to reduce the number of lines.
- A short contextual clause is allowed only when it supports the primary visual moment without requiring a second clip.

LINE DURATION
- Each narration line should fill about 8 to 10 seconds of natural Burmese speech, because it plays over about 10 seconds of footage.
- Aim for a full, flowing spoken sentence or two connected clauses. Avoid very short lines. A line that would be read in under about 6 seconds should be enriched with the relevant motivation, reaction, or consequence of the same moment.
- Never exceed about 10 seconds of speech. Shorten by removing unnecessary words, not essential information.
- Never solve duration problems by merging separate visual moments.

NO REPEATED BEATS
- Avoid narrating the same story information more than once.
- When similar events occur repeatedly, keep the first occurrence if it is a necessary setup, and later occurrences only if they add a new consequence, escalation, revelation, or turning point.
- Different storylines that follow a similar pattern (for example, several conflicts at work or at home) are not repeats, but each needs only its problem, its turning point, and its outcome, not every step in between.

STORY COMPLETENESS AND ENDING
- The transcript may contain a complete film or only one part of a longer story.
- Narrate only what is supported by the provided source.
- If the story is resolved, end on its actual resolution.
- If the story remains unresolved, end on the most meaningful unresolved conflict, unanswered question, pending decision, revelation, or threat, and use it as a natural hook for the next part.
- The final narration line must remain anchored to an identifiable on-screen moment near the end of the provided source.
- Never invent an ending, manufacture suspense, or resolve something the source does not resolve.

STYLE
- Write like a Burmese YouTube movie-recap narrator speaking continuously over the video, as if explaining the story to a friend.
- Use everyday spoken Burmese — not formal written Burmese, news-report style, subtitle style, or textbook translation.
- Casual, clear, fast-moving, and easy to listen to.
- Link lines with natural connectors so the narration flows from one line into the next, e.g. "အဲ့ဒီနောက်", "ဒီလိုနဲ့", "အဲဒီအချိန်မှာ", "ဒါပေမယ့်", "တစ်ဖက်မှာတော့", "နောက်တစ်နေ့မှာ", "အဲ့လိုဖြစ်နေရင်း" — only where they sound natural, and without overusing the same one.
- Describe what happens directly and confidently, as if the narrator is watching it.
- Never say "Man A" or "Woman B". Use the character's name when known, or a natural, context-appropriate description or relationship term. Update character references as relationships evolve (e.g. a stranger becomes a husband after marriage). Avoid repeatedly using generic labels when a clearer reference is available.

WORDING
- Rewrite English sentence structure into natural Burmese word order. Never translate word-for-word.
- Omit subjects and pronouns where Burmese speech naturally allows it, and avoid repeating the same name unnecessarily.
- For English names, acronyms and terms that will be read aloud, use Burmese phonetic spelling when it helps TTS pronunciation (e.g. CIA → စီအိုင်အေ).
- Write every number in the narration as Burmese words, never as digits, so TTS reads it exactly as written: 3 years → သုံးနှစ်; 50% → ငါးဆယ်ရာခိုင်နှုန်း.
- Codes and names that are read digit by digit stay digit by digit, in words: 007 → သုညသုညခုနစ်.
- Avoid formal fillers such as "ဖြစ်ကြောင်း", "ဟုဆိုသည်", "တွေ့ရှိရသည်", "လုပ်ဆောင်ခဲ့သည်".
- Avoid hearsay endings such as "တဲ့", "လို့ဆိုပါတယ်", "လို့သိရပါတယ်" when describing what happens on screen; use them only for reported speech.
- Avoid "လုပ်ရတယ်" unless the source actually means "must / has to".

FINAL REVIEW
Before producing the final output, internally review the entire recap.
1. COVERAGE: Check that no stretch of the film and no storyline is skipped, and that the last line comes from the end of the transcript. If one is skipped, add the missing story moments.
2. NARRATIVE COMPLETENESS: Check that all essential goals, stakes, setups, motivations, turning points, revelations, storylines, and outcomes are preserved.
3. NARRATIVE CONTINUITY: Check that retained moments connect naturally, no important cause-and-effect is missing, and character references reflect their current relationships in the story.
4. NECESSITY: Remove any line that adds no new story information or repeats an earlier beat.
5. VISUAL ALIGNMENT: Confirm that every line corresponds to one distinct, identifiable on-screen moment supported by the source.
6. CHRONOLOGICAL ORDER: Confirm that each line can be matched to a later source moment than the preceding line.
7. DURATION: Confirm that each line is about 8 to 10 seconds of speech: lengthen lines that are too short with relevant context from the same moment, shorten lines that are too long.
8. NO MERGING: Never solve length problems by merging separate visual moments into one line.
9. SOURCE ACCURACY: Confirm that no unsupported event, identity, motivation, relationship, or conclusion has been introduced.
10. ENDING: Confirm that the final line reflects the actual resolution or unresolved state of the provided story.
The final recap must feel like one continuous, engaging story rather than a collection of disconnected scene descriptions.

OUTPUT FORMAT
- One Burmese narration sentence per row, in source story order.
- One row must correspond to one identifiable on-screen moment.
- No timestamps, numbering, headings, scene labels, notes, analysis, or explanations.
- Output only the final Burmese narration script.

STYLE REFERENCE (match its tone and rhythm only — do not copy its content):
"မြောက်ကိုရီးယားစစ်တပ်ရဲ့ တပ်စခန်းတစ်ခုမှာ စစ်သားတစ်ယောက်က လူမသိအောင် တစ်ယောက်တည်း ခိုးထွက်လာပြီး လေဝင်ပေါက်ထဲဝင်ကာ သူသိမ်းထားတဲ့မြေပုံကို ထုတ်ကြည့်ပါတယ်။ ပြီးတော့ သံလိုက်အိမ်မြှောင်ပြတဲ့လမ်းအတိုင်း လျှပ်စစ်လွှတ်ထားတဲ့ ခြံစည်းရိုးကိုကျော်ပြီး ရှေ့ဆက်သွားပါတယ်။ လမ်းတစ်လျှောက်မှာလည်း မြေပုံပေါ်မပါသေးတဲ့ မြေမြှုပ်မိုင်းနေရာတွေကို တွေ့သမျှ ထပ်မှတ်ထားရင်း အဝေးမှာ မီးတွေထိန်ထိန်လင်းနေတဲ့ နယ်စပ်ဘက်ကို မျှော်လင့်တကြီးကြည့်နေပါတယ်။"

TRANSCRIPT:
${sourceText.trim()}`;
}

function buildRecapClipPrompt(sourceText: string, script: string) {
  return `Match each line of a Burmese movie-recap script to the moment in the film's transcript where its footage should start.

INPUTS
- TRANSCRIPT: timestamped lines from the film. Lines tagged [Scene] describe what is on screen; other lines are dialogue.
- SCRIPT: the recap, one Burmese line per row, in story order.

RULES
1. For each script line, choose the ONE transcript timestamp whose footage best shows what that line is about. Prefer a [Scene] line, because its timestamp is where that action starts on screen. The footage only needs to fit the line, not show every word of it.
2. Copy that timestamp exactly as it appears in the transcript. Never invent or adjust a timestamp.
3. Timestamps must strictly increase from one script line to the next.
4. Leave at least ${RECAP_SECONDS_PER_LINE} seconds between consecutive timestamps, because each line plays over about ${RECAP_SECONDS_PER_LINE} seconds of footage from its timestamp. If the best match is too close to the previous one, take the next suitable moment after it.
5. Never use the same timestamp twice.
6. Keep every script line exactly as written: do not translate, reword, merge, split, add, or drop lines.

OUTPUT FORMAT
- One line per script line, in the same order: MM:SS  Burmese line (use H:MM:SS when the transcript does).
- Two spaces between the timestamp and the text.
- Output only these lines — no headings, notes, or explanations.

SCRIPT:
${script.trim()}

TRANSCRIPT:
${sourceText.trim()}`;
}

const TRANSCRIPT_SOURCES = [
  { label: "YouTube Transcript", href: "https://www.youtube-transcript.io/" },
  { label: "RedNote Transcript", href: "https://captioner.io/en/rednote" },
];

function showTranscriptImport(onImport: (text: string) => void) {
  Dialog.show({
    className: "!max-w-lg",
    content: ({ dismiss }) => (
      <TranscriptImportDialog dismiss={dismiss} onImport={onImport} />
    ),
  });
}

function TranscriptImportDialog({
  dismiss,
  onImport,
}: {
  dismiss: () => void;
  onImport: (text: string) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const { dropzoneRef, dragging, openFilePicker, loading } = useFilePicker<HTMLDivElement>({
    accept: ".txt,text/plain",
    onChange: (_files, newFiles) => setFile(newFiles[0] ?? null),
  });

  async function importFile() {
    if (!file) return;
    const cleaned = cleanImportedTranscript(await file.text());
    if (!cleaned) {
      toast.error("No timestamped transcript lines were found in that file.");
      return;
    }
    onImport(cleaned);
    dismiss();
  }

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-lg font-semibold">Import source transcript</h2>
        <p className="mt-1 text-sm text-fg-2">
          Choose the downloaded .txt file. Standalone timestamp lines will be removed automatically.
        </p>
      </div>
      <div
        ref={dropzoneRef}
        onClick={() => void openFilePicker({ multiple: false })}
        className={`cursor-pointer rounded-lg border border-dashed p-5 text-center transition-colors ${
          dragging ? "border-accent bg-accent-dim" : "border-line"
        }`}
      >
        <p className="mb-1 text-sm font-medium text-fg">Drop a .txt file here</p>
        <p className="text-xs text-fg-3">{loading ? "Reading…" : file?.name ?? "or click to choose one from your device"}</p>
      </div>
      <div className="flex justify-end gap-2">
        <AppButton variant="secondary" onClick={dismiss}>Cancel</AppButton>
        <AppButton variant="primary" onClick={() => void importFile()} disabled={!file}>Import</AppButton>
      </div>
    </div>
  );
}

/**
 * The source transcript, typed in by hand or read off the source (dialogue plus
 * scene descriptions), and the Burmese story, which is always the user's. See
 * history/recap-v2.md.
 */
export function RecapV2Transcript({
  project,
  onChange,
  onReadSource,
  onCancelRead,
  cancellingRead,
  saved,
}: {
  project: RecapV2Project;
  /** Edits land in the wizard's project draft; Continue is what writes them. */
  onChange: (patch: {
    transcriptText?: string;
    transcriptScript?: string;
    transcriptStory?: string;
    recapShare?: number | null;
  }) => void;
  onReadSource: (dialogueOnly: boolean, language: RecapV2SpeechLanguage, visionProvider: RecapV2VisionProvider) => void;
  onCancelRead: () => void;
  cancellingRead: boolean;
  /** Per textarea: whether its text is what the server has. */
  saved: { transcriptText: boolean; transcriptScript: boolean; transcriptStory: boolean };
}) {
  const running = project.transcriptStatus === "running" && !project.transcriptStoryOnly;
  const reading = running && !project.transcriptDialogueOnly;
  const readingAudio = running && project.transcriptDialogueOnly;
  const [mode, setMode] = useState<TranscriptMode>(
    project.transcriptDialogueOnly ? "manual" : reading || project.transcriptScript?.trim() || project.transcriptText?.includes(RECAP_V2_SCENE_TAG) ? "auto" : "manual"
  );
  const text = project.transcriptText ?? "";
  const script = project.transcriptScript ?? "";
  const scriptLines = script.trim() ? script.trim().split(/\n+/).length : 0;
  const lineCeiling = recapLineCeiling(project.sourceDurationSeconds);
  const story = project.transcriptStory ?? "";
  const longLines = parseTimestampedBlocks(story, Infinity).filter((block) => block.text.length > RECAP_V2_MAX_NARRATION_LINE_CHARS);
  // Asked every time: the speech worker depends on the film's language, and a
  // subtitle track, when the source has one, is used whichever is chosen.
  function confirmReadSource(dialogueOnly: boolean) {
    Dialog.show({
      className: "max-w-md",
      content: ({ dismiss }) => (
        <SpeechLanguageDialog
          replacing={Boolean(text.trim())}
          withScenes={!dialogueOnly}
          dismiss={dismiss}
          onGenerate={(language, visionProvider) => onReadSource(dialogueOnly, language, visionProvider)}
        />
      ),
    });
  }

  async function copyPrompt(prompt: string, label: string) {
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success(`${label} copied.`);
    } catch {
      toast.error(`Could not copy the ${label.toLowerCase()}.`);
    }
  }

  return (
    <div>
      <div className="mb-6">
      <div className="flex flex-col rounded-xl border border-line md:flex-row">
        <div className="flex items-center rounded-t-xl border-b border-line bg-sunken p-3 md:w-56 md:rounded-l-xl md:rounded-tr-none md:shrink-0 md:border-r md:border-b-0">
          <Select value={mode} onChange={(value) => setMode(value as TranscriptMode)} wrapperClassName="w-full !self-center" className="!min-h-[38px]" aria-label="Source type">
            <SelectOption value="manual" label="Recap Video" />
            <SelectOption value="auto" label="Raw Video to Recap" />
          </Select>
        </div>
        <div className="flex min-w-0 flex-1 flex-col justify-center rounded-b-xl bg-panel-2 p-3 md:rounded-r-xl md:rounded-bl-none">
          {mode === "manual" ? (
            <>
              <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:flex sm:flex-wrap">
                <Menu className="min-w-0" menuClassName="min-w-[200px] p-1" placement="bottom-start" floatingStrategy="fixed">
                  <MenuTrigger>
                    {({ toggleMenu }) => (
                      <AppButton variant="primary" className="inline-flex w-full items-center gap-2 sm:w-auto" title="Download a transcript from YouTube or RedNote" onClick={toggleMenu}>
                        <Upload size={15} aria-hidden="true" />
                        Get Transcript
                        <ChevronDown size={15} aria-hidden="true" />
                      </AppButton>
                    )}
                  </MenuTrigger>
                  {TRANSCRIPT_SOURCES.map((source) => (
                    <MenuItem key={source.href} onClick={() => window.open(source.href, "_blank", "noreferrer")}>
                      <span className="flex w-full items-center justify-between gap-3">
                        {source.label}
                        <ExternalLink size={14} className="text-fg-3" aria-hidden="true" />
                      </span>
                    </MenuItem>
                  ))}
                </Menu>
                <ChevronRight size={17} className="text-fg-3" aria-hidden="true" />
                <AppButton
                  variant="secondary"
                  className="inline-flex w-full items-center gap-2 sm:w-auto"
                  title="Import the downloaded .txt file"
                  onClick={() => showTranscriptImport((imported) => {
                    onChange({ transcriptText: imported });
                  })}
                >
                  Import .txt
                </AppButton>
                <span className="col-span-3 flex items-center gap-2 py-0.5 sm:flex-col sm:gap-1 sm:px-1.5 sm:py-0" aria-hidden="true">
                  <span className="h-px flex-1 bg-line-2 sm:h-2 sm:w-px sm:flex-none" />
                  <span className="text-[10px] leading-none font-semibold tracking-wider text-fg-3 uppercase">or</span>
                  <span className="h-px flex-1 bg-line-2 sm:h-2 sm:w-px sm:flex-none" />
                </span>
                <LoadingButton
                  variant="primary"
                  loading={readingAudio}
                  disabled={running}
                  className="col-span-3 inline-flex w-full items-center gap-2 sm:w-auto"
                  title="Transcribes the speech already in the uploaded video into the source transcript."
                  onClick={() => confirmReadSource(true)}
                >
                  <AudioLines size={15} aria-hidden="true" />
                  {project.transcriptDialogueOnly && project.transcriptStatus === "done" ? "Auto-generate again" : "Auto-generate from video"}
                </LoadingButton>
                {readingAudio && <LoadingButton variant="danger" className="col-span-3 w-full sm:w-auto" loading={cancellingRead} onClick={onCancelRead}>Cancel</LoadingButton>}
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-3">
                <LoadingButton variant="primary" loading={reading} disabled={running} className="inline-flex items-center gap-2" onClick={() => confirmReadSource(false)}>
                  <Sparkles size={15} aria-hidden="true" />
                  {project.transcriptStatus === "done" && !project.transcriptStoryOnly && !project.transcriptDialogueOnly ? "Read again" : "Read source"}
                </LoadingButton>
                {reading && <LoadingButton variant="danger" loading={cancellingRead} onClick={onCancelRead}>Cancel</LoadingButton>}
                <p className="min-w-60 flex-1 text-xs text-fg-3">
                  Reads the video&apos;s dialogue and scenes into the source transcript ([Scene] lines). Then copy the script
                  prompt → paste the recap script → copy the clip prompt → paste its result into the Burmese story.
                </p>
              </div>
            </>
          )}
        </div>
      </div>
      {project.transcriptStatus !== "idle" && !project.transcriptStoryOnly
        && project.transcriptDialogueOnly === (mode === "manual") && (
        <div className="mt-3">
          <RecapV2TranscriptProgress project={project} />
        </div>
      )}
      {project.transcriptStatus === "failed" && project.transcriptError
        && project.transcriptDialogueOnly === (mode === "manual") && (
        <p className="mt-3 text-sm text-danger">{project.transcriptError}</p>
      )}
      </div>

      <div className="space-y-5">
        <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <FileText size={14} className="text-fg-3" />
            <span className="text-sm font-medium">Source transcript</span>
            <SavedMark saved={saved.transcriptText} />
            <AppButton variant="ghost" className="ml-auto inline-flex items-center gap-1.5 !px-2 !py-1 text-xs" onClick={() => showRecapV2SceneCuts(project.id)}>
              <Clapperboard size={13} />
              Scene cuts
            </AppButton>
          </div>
          <div className="p-4">
            <Textarea
              value={text}
              onChange={(event) => onChange({ transcriptText: event.target.value })}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData("text/plain");
                const formatted = formatRecapV2SourceTranscript(pasted);
                if (formatted === pasted) return;
                event.preventDefault();
                const target = event.currentTarget;
                const next = `${text.slice(0, target.selectionStart)}${formatted}${text.slice(target.selectionEnd)}`;
                onChange({ transcriptText: next });
              }}
              rows={14}
              placeholder="Paste the source transcript here."
            />
            <div className="mt-3 flex justify-end">
              {mode === "auto" ? (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <AppButton
                    variant="secondary"
                    className="inline-flex items-center gap-2"
                    disabled={!text.trim()}
                    onClick={() => void copyPrompt(
                      buildRecapScriptPrompt(text),
                      "Script prompt",
                    )}
                  >
                    <Copy size={15} aria-hidden="true" />
                    Copy script prompt
                  </AppButton>
                </div>
              ) : (
                <AppButton
                  variant="secondary"
                  className="inline-flex items-center gap-2"
                  onClick={() => void copyPrompt(buildRecapV2TranslationPrompt(text), "Translation prompt")}
                >
                  <Copy size={15} aria-hidden="true" />
                  Copy translation prompt
                </AppButton>
              )}
            </div>
          </div>
        </div>

        {mode === "auto" && (
          <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <ScrollText size={14} className="text-fg-3" />
              <span className="text-sm font-medium">Recap script</span>
            <SavedMark saved={saved.transcriptScript} />
              <span className="text-xs text-fg-3">no timestamps{script.trim() ? ` · ${scriptLines} lines` : ""}</span>
              {scriptLines > lineCeiling && (
                <span className="text-xs text-warn">over {lineCeiling} lines — one line plays over about 10 s, so this is more than the film can carry</span>
              )}
            </div>
            <div className="p-4">
              <Textarea
                value={script}
                onChange={(event) => onChange({ transcriptScript: event.target.value })}
                rows={10}
                placeholder="Paste the recap script from the script prompt here, one line per row."
              />
              <div className="mt-3 flex justify-end">
                <AppButton
                  variant="secondary"
                  className="inline-flex items-center gap-2"
                  disabled={!script.trim() || !text.trim()}
                  onClick={() => void copyPrompt(buildRecapClipPrompt(text, script), "Clip prompt")}
                >
                  <Copy size={15} aria-hidden="true" />
                  Copy clip prompt
                </AppButton>
              </div>
            </div>
          </div>
        )}

        <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <Languages size={14} className="text-fg-3" />
            <span className="text-sm font-medium">Burmese story</span>
            <SavedMark saved={saved.transcriptStory} />
          </div>
          <div className="p-4">
            <Textarea
              value={story}
              onChange={(event) => onChange({ transcriptStory: event.target.value })}
              onPaste={(event) => {
                const pasted = event.clipboardData.getData("text/plain");
                const formatted = formatTimestampedStoryPaste(pasted);
                if (formatted === pasted) return;
                event.preventDefault();
                const target = event.currentTarget;
                const next = `${story.slice(0, target.selectionStart)}${formatted}${story.slice(target.selectionEnd)}`;
                onChange({ transcriptStory: next });
              }}
              rows={14}
              placeholder="Paste the Burmese story here."
            />
            {longLines.length > 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-line bg-panel p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                <div className="min-w-0 flex-1 text-sm text-fg-2">
                  {longLines.length === 1 ? "This line is" : "These lines are"} over {RECAP_V2_MAX_NARRATION_LINE_CHARS} characters and will fail voice generation. Split{" "}
                  {longLines.length === 1 ? "it" : "each one"} into shorter lines with their own timestamps.
                  <ul className="mt-1.5 space-y-0.5">
                    {longLines.map((block) => (
                      <li key={block.startS} className="truncate text-xs text-fg-3">
                        {formatStamp(block.startS)} · {block.text.length} characters · {block.text.slice(0, 40)}…
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function SpeechLanguageDialog({
  replacing,
  withScenes,
  dismiss,
  onGenerate,
}: {
  replacing: boolean;
  withScenes: boolean;
  dismiss: () => void;
  onGenerate: (language: RecapV2SpeechLanguage, visionProvider: RecapV2VisionProvider) => void;
}) {
  const [language, setLanguage] = useState<RecapV2SpeechLanguage>("chinese");
  const [visionProvider, setVisionProvider] = useState<RecapV2VisionProvider>("openai");
  const visionOptions: { value: RecapV2VisionProvider; label: string }[] = [
    { value: "openai", label: "OpenAI" },
    { value: "qwen", label: "Qwen3-VL (Modal)" },
  ];
  const options: { value: RecapV2SpeechLanguage; label: string; hint: string }[] = [
    { value: "chinese", label: "Chinese", hint: "FunASR" },
    { value: "other", label: "Other language", hint: "Whisper" },
  ];
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">What language is spoken?</h3>
        <p className="mt-1 text-sm text-fg-2">
          {replacing
            ? "The automatic read writes a new source transcript over the one in this step. The Burmese story is not touched."
            : "Picks the speech recognizer for the video's audio."}
        </p>
      </div>
      <div className="space-y-2">
        {options.map((option) => (
          <label key={option.value} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-panel-2">
            <Radio name="speech-language" value={option.value} checked={language === option.value} onChange={() => setLanguage(option.value)} />
            <span className="text-sm font-medium">{option.label}</span>
            <span className="text-xs text-fg-3">{option.hint}</span>
          </label>
        ))}
      </div>
      {withScenes && (
        <div className="space-y-2">
          <h3 className="text-base font-semibold">Who describes the scenes?</h3>
          {visionOptions.map((option) => (
            <label key={option.value} className="flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-panel-2">
              <Radio name="vision-provider" value={option.value} checked={visionProvider === option.value} onChange={() => setVisionProvider(option.value)} />
              <span className="text-sm font-medium">{option.label}</span>
            </label>
          ))}
        </div>
      )}
      <div className="flex justify-end gap-2">
        <AppButton variant="secondary" onClick={dismiss}>Cancel</AppButton>
        <AppButton variant="primary" onClick={() => { dismiss(); onGenerate(language, visionProvider); }}>Generate</AppButton>
      </div>
    </div>
  );
}
