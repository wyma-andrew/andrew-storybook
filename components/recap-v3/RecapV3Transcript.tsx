"use client";

import { useState } from "react";
import { AlertTriangle, AudioLines, Copy, FileText, Languages, Loader2, ScrollText, Square } from "lucide-react";
import { ConfirmDialog, Dialog, Radio, Textarea, toast } from "@geckoui/geckoui";
import type { RecapV3Project, RecapV3SpeechLanguage } from "@/lib/api/types";
import { Button as AppButton } from "@/components/ui/Button";
import { describeStoryProblem, describeStoryWarning, parseStory, recapV3RawMode } from "@/lib/recap-v3-manual-script";
import { recapV3ScriptBudget } from "@/lib/recap-v3-recap-length";
import { formatDuration } from "@/lib/recap-v3";
import { estimateSpokenSeconds } from "@/lib/recap-v3-speech";
import { RECAP_V3_MAX_NARRATION_LINE_CHARS, RECAP_V3_RAW } from "@/lib/constants/recap-v3";
import { RecapV3TranscriptProgress } from "./RecapV3TranscriptProgress";

const STORY_LINE = /^\s*#(\d+)\s*(.*)$/;

const NARRATION_STYLE = `STYLE
- Write like a Burmese YouTube recap narrator speaking continuously over the video, as if explaining the story to a friend.
- Use everyday spoken Burmese — not formal written Burmese, news-report style, subtitle style, or textbook translation.
- Casual, clear, fast-moving, and easy to listen to.
- Link lines with natural connectors so the narration flows from one line into the next, e.g. "အဲ့ဒီနောက်", "ဒီလိုနဲ့", "အဲဒီအချိန်မှာ", "ဒါပေမယ့်", "တစ်ဖက်မှာတော့", "နောက်တစ်နေ့မှာ", "အဲ့လိုဖြစ်နေရင်း" — only where they sound natural, and without overusing the same one.
- Describe what happens directly and confidently, as if the narrator is watching it.`;

const NARRATION_WORDING = `WORDING
- Rewrite English sentence structure into natural Burmese word order. Never translate word-for-word.
- Omit subjects and pronouns where Burmese speech naturally allows it, and avoid repeating the same name unnecessarily.
- For English names, acronyms and terms that will be read aloud, use Burmese phonetic spelling when it helps TTS pronunciation (e.g. CIA → စီအိုင်အေ).
- Write every number in the narration as Burmese words, never as digits (Burmese or Arabic), so TTS reads it exactly as written: 3 years → သုံးနှစ်; in 1999 → တစ်ထောင့်ကိုးရာကိုးဆယ့်ကိုး ခုနှစ်မှာ; 80,000 feet → ပေ ရှစ်သောင်း; 2.5 → နှစ်ဒသမငါး; 50% → ငါးဆယ်ရာခိုင်နှုန်း.
- Codes and names that are read digit by digit stay digit by digit, in words: 007 → သုညသုညခုနစ်.
- Avoid formal fillers such as "ဖြစ်ကြောင်း", "ဟုဆိုသည်", "တွေ့ရှိရသည်", "လုပ်ဆောင်ခဲ့သည်".
- Avoid hearsay endings such as "တဲ့", "လို့ဆိုပါတယ်", "လို့သိရပါတယ်" when describing what happens on screen; use them only for reported speech.
- Avoid "လုပ်ရတယ်" unless the source actually means "must / has to".
- Each line is ONE flowing sentence. Chain its clauses with sequence and cause connectors so it reads as continuous narration, not a list of short facts: "ပြီး", "ကာ", "ရင်း", "လို့", "မို့", "ပေမယ့်", "ဒါပေမယ့်", "ဒါကြောင့်", "တဲ့အတွက်", "တဲ့အခါ", "ဆိုပြီး", "ဆိုကာ". Prefer cause-and-effect connectors (တဲ့အတွက်, ကြောင့်, မို့) over plain "ပြီး" where the story logic allows.

ENDINGS
- The default ending is "ပါတယ်", so the narration sounds steady and complete. Vary the verb before it, not the ending: rotate "…နေပါတယ်", "…လိုက်ပါတယ်", "…သွားပါတယ်", "…လာပါတယ်", "…ပေးပါတယ်", "…ကြပါတယ်".
- About one line in four, use a different ending for rhythm: "တာပါ" for an explanation or background fact, "တော့တယ်" / "ပါတော့တယ်" for a sudden or final action, "ပေါ့".
- Two neighbouring lines never end with the same verb + ending (e.g. not "ပြောလိုက်ပါတယ်" twice in a row).
- Always end with "ပါတယ်" on the first line, a character's firm decision or promise, a turning point, and the last line.
- Never change the tense or mood just to vary an ending.`;

const NARRATION_STYLE_REFERENCE = `STYLE REFERENCE (match its tone and rhythm only — do not copy its content):
"မြောက်ကိုရီးယားစစ်တပ်ရဲ့ တပ်စခန်းတစ်ခုမှာ စစ်သားတစ်ယောက်က လူမသိအောင် တစ်ယောက်တည်း ခိုးထွက်လာပြီး လေဝင်ပေါက်ထဲဝင်ကာ သူသိမ်းထားတဲ့မြေပုံကို ထုတ်ကြည့်ပါတယ်။ ပြီးတော့ သံလိုက်အိမ်မြှောင်ပြတဲ့လမ်းအတိုင်း လျှပ်စစ်လွှတ်ထားတဲ့ ခြံစည်းရိုးကိုကျော်ပြီး ရှေ့ဆက်သွားပါတယ်။ လမ်းတစ်လျှောက်မှာလည်း မြေပုံပေါ်မပါသေးတဲ့ မြေမြှုပ်မိုင်းနေရာတွေကို တွေ့သမျှ ထပ်မှတ်ထားရင်း အဝေးမှာ မီးတွေထိန်ထိန်လင်းနေတဲ့ နယ်စပ်ဘက်ကို မျှော်လင့်တကြီးကြည့်နေပါတယ်။"`;

// Id-locked, the way recap-en-to-mm translates (history/recap-v3.md): the
// source is already one sentence per #id, the AI returns `#id Burmese` only, and
// start/end come from our stored units — never from the AI.
function buildRecapV3TranslationPrompt(sourceText: string) {
  return `You are a Burmese recap narrator. Translate every source line below into natural spoken Burmese narration.

SOURCE FORMAT
Each line is: #ID START-END source sentence. The ID is the line's identity. START-END is where it is said in the video — context only.

${NARRATION_STYLE}

ACCURACY
- Keep the original meaning and every event, person, object and detail of a line inside that same #ID. Do not add information that is not in the source.
- Simplify complicated phrasing, not content. Do not drop details just to make it shorter.
- If part of a line is garbled ASR noise, do NOT guess or invent a storyline for it. Translate only what is clearly understandable; if nothing on a line is clear, keep its narration short and neutral — but never leave it empty.
- Keep names and story-specific terms accurate and consistent throughout.

${NARRATION_WORDING}

ID RULES — STRICT
1. Output exactly one Burmese line for every source #ID, in the same order. Never merge, split, skip, renumber or add IDs.
2. A sentence often runs across two IDs. Each ID says only its own source words: never tell the next ID's part early, never repeat what the previous ID already said.
3. Do not output any time. Return only the ID and the narration.
4. Keep each narration line to at most 6 clauses separated by "၊".
5. Never output placeholders such as "...", notes, or bracket-only text — every line is spoken Burmese.

OUTPUT FORMAT
- One line per ID: #ID Burmese narration
- Output only these lines — no headings, notes, English, or explanations.

${NARRATION_STYLE_REFERENCE}

SOURCE TEXT:
${sourceText.trim()}`;
}

function clock(seconds: number) {
  const total = Math.round(seconds);
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, "0")}`;
}

// Raw film mode: Movie Recap's two prompts, story first (history/movie-recap.md,
// 2026-10-01 — one prompt that also picked and timed moments was rejected), with
// the clip step choosing #IDs instead of timestamps (history/recap-v3.md).
function buildRecapV3ScriptPrompt(sourceText: string, sourceDurationS: number) {
  const { minShare, maxShare, minS, maxS } = recapV3ScriptBudget(sourceDurationS);
  const minLines = Math.max(3, Math.round(minS / RECAP_V3_RAW.readSecondsPerLine));
  const maxLines = Math.max(minLines, Math.round(maxS / RECAP_V3_RAW.readSecondsPerLine));
  return `You are a Burmese movie-recap narrator. Read the transcript of a film below and write a SHORT spoken Burmese recap script of its story.

ABOUT THE TRANSCRIPT
- Each line is #ID START-END text. Lines tagged [Scene] describe what is on screen; all other lines are what the characters say.
- Labels such as "Man A" or "Woman B" in [Scene] lines mark the same person every time they appear. Never say the label: use the character's name once the dialogue reveals it, otherwise a short natural description (e.g. the bearded man).
- The transcript is machine-made: some dialogue may be misheard, and it does not say who is speaking. If the transcript does not make clear who a person is or who said a line, describe them by what is certain (e.g. "the man in the pinstriped suit") instead of guessing a name or a relationship.
- Ignore the IDs and times for now. A later step matches each line of your script to the footage.

LENGTH BUDGET — this is the main constraint
- The film runs ${clock(sourceDurationS)}. The recap should run about ${clock(minS)}–${clock(maxS)} read aloud (${Math.round(minShare * 100)}–${Math.round(maxShare * 100)}% of the film).
- Write ${minLines}–${maxLines} lines. This count is already calibrated to the narrator's real reading speed, so meet it — do not cut lines to fit your own estimate of reading time. Never more than ${maxLines}, never fewer than ${minLines}. Aim for the middle.
- Keep each line to one sentence of about ${RECAP_V3_RAW.secondsPerLine} seconds (see rule 4). A line much longer than that eats into the budget.

STORY
1. First work out the story: who the main characters are, what they want, the event that starts the story, the turning points, and the climax.
2. Spend the lines on what the story needs most: the event that starts it, major turning points, reveals and twists, and the climax. Add only what is needed so it flows with no gap a viewer would notice. Skip small talk, filler, repeated scenes, and side details.
3. Tell the story in the order it happens in the film, so each line can be matched to a later part of the footage than the line before it.
4. ONE LINE = ONE ON-SCREEN MOMENT. Each line plays over a single clip, so it must describe one thing the viewer can see in one place at one time — one sentence of about ${RECAP_V3_RAW.secondsPerLine} seconds. Never join two scenes in one line (e.g. "she recovers, and later they leave for the city"). "Same moment" means the same continuous action within about ${RECAP_V3_RAW.secondsPerLine} seconds of film time — not just the same room or the same conversation. If both moments matter, give each its own line; otherwise keep the more important one.
5. The transcript may be a complete film or only one part of a longer story. Narrate only what is shown. Do not invent an ending or resolve anything the source does not resolve.
6. THE LAST LINE: if the story is resolved, end on that resolution. If it is not (the source is one part of a longer story), end on the open threat as a hook — remind the viewer who is still a danger, or what secret or rival is still waiting — so the viewer wants the next part. The hook must still describe something visible on screen near the end of the film (e.g. the rival watching, a threatening look), not only the narrator's comment.
7. Do not add information that is not in the transcript.
8. NO REPEATED BEATS. When the same kind of event happens more than once (a power is shown again, a threat is made again, a fight or a rescue happens again), keep the first time it happens and the strongest or most important later time (if different). Drop the other repeats — the viewer already understands.

${NARRATION_STYLE}

${NARRATION_WORDING}

FINAL REVIEW (do this before you output)
1. Read your draft as one recap. Remove any line that repeats an earlier beat or covers a side detail. Remove other lines, weakest first, only while the count stays at or above ${minLines} lines. Never remove the line that sets up the main character's goal or what they stand to lose. If the count falls under ${minLines}, add back a story moment you skipped — never filler.
2. Shorten any line that runs over about ${RECAP_V3_RAW.secondsPerLine} seconds by cutting words, not moments.
3. Never fix length by merging two lines into one — a merged line describes two moments but plays over one clip. Drop the weaker line instead, unless both are the same continuous action within about ${RECAP_V3_RAW.secondsPerLine} seconds.
4. Check the line count against the length budget (${minLines}–${maxLines}) once more.

OUTPUT FORMAT
- One Burmese narration line per row, in story order.
- No IDs, times, numbering, headings, notes, or explanations.

${NARRATION_STYLE_REFERENCE}

TRANSCRIPT:
${sourceText.trim()}`;
}

function buildRecapV3ClipPrompt(sourceText: string, script: string) {
  return `Match each line of a Burmese movie-recap script to the transcript line where its footage should start.

INPUTS
- TRANSCRIPT: one line per unit: #ID START-END text. Lines tagged [Scene] describe what is on screen; other lines are dialogue.
- SCRIPT: the recap, one Burmese line per row, in story order.

RULES
1. For each script line, choose the ONE transcript #ID whose footage best shows what that line is about. Prefer a [Scene] line, because its START is where that action begins on screen. The footage only needs to fit the line, not show every word of it.
2. Use only IDs that appear in the transcript. Never invent an ID.
3. IDs must strictly increase from one script line to the next.
4. Leave at least ${RECAP_V3_RAW.secondsPerLine} seconds between the START of consecutive chosen IDs, because each line plays over about ${RECAP_V3_RAW.secondsPerLine} seconds of footage from its START. If the best match is too close to the previous one, take the next suitable ID after it.
5. Never use the same ID twice.
6. Keep every script line exactly as written: do not translate, reword, merge, split, add, or drop lines.

OUTPUT FORMAT
- One line per script line, in the same order: #ID Burmese line
- Do not output any time.
- Output only these lines — no headings, notes, or explanations.

SCRIPT:
${script.trim()}

TRANSCRIPT:
${sourceText.trim()}`;
}

/**
 * The source transcript is read off the video as units with start and end; the
 * Burmese story matches them by #id. Recap video mode translates every unit;
 * raw film mode writes a shorter script and picks a unit per line. See
 * history/recap-v3.md.
 */
export function RecapV3Transcript({
  project,
  onChange,
  onReadSource,
  onCancelRead,
  cancellingRead,
  onSave,
}: {
  project: RecapV3Project;
  /** Edits land in the wizard's project draft; `onSave` writes them when a box loses focus, as Continue does. */
  onChange: (patch: { transcriptStory?: string; transcriptScript?: string }) => void;
  onReadSource: (dialogueOnly: boolean, language: RecapV3SpeechLanguage) => void;
  onCancelRead: () => void;
  cancellingRead: boolean;
  onSave: () => void;
}) {
  const reading = project.transcriptStatus === "running" && !project.transcriptStoryOnly;
  const units = (project.transcript ?? []).filter((unit) => typeof unit.id === "number");
  const text = units.length ? project.transcriptText ?? "" : "";
  const raw = units.length > 0 && recapV3RawMode(project);
  const story = project.transcriptStory ?? "";
  const script = project.transcriptScript ?? "";
  const scriptLines = script.split("\n").map((line) => line.trim()).filter(Boolean);
  const scriptS = scriptLines.reduce((total, line) => total + estimateSpokenSeconds(line), 0);
  const budget = recapV3ScriptBudget(project.sourceDurationSeconds);
  const scriptFits = scriptS >= budget.minS && scriptS <= budget.maxS;
  const { problems, warnings } = parseStory(story, units, project.sourceDurationSeconds, { raw });
  const longLines = story.split("\n").flatMap((line) => {
    const match = line.match(STORY_LINE);
    return match && match[2].trim().length > RECAP_V3_MAX_NARRATION_LINE_CHARS ? [{ id: Number(match[1]), text: match[2].trim() }] : [];
  });

  // Asked every time: the speech worker depends on the film's language, and a
  // subtitle track, when the source has one, is used whichever is chosen.
  function confirmReadSource() {
    Dialog.show({
      className: "max-w-md",
      content: ({ dismiss }) => (
        <ReadSourceDialog
          replacing={Boolean(text.trim())}
          initialRaw={raw}
          dismiss={dismiss}
          onGenerate={(dialogueOnly, language) => onReadSource(dialogueOnly, language)}
        />
      ),
    });
  }

  function confirmStop() {
    ConfirmDialog.show({
      title: "ဖတ်တာ ရပ်မလား?",
      content: "ရပ်ရင် အခုထိ ဖတ်ထားတာ မသိမ်းဘူး။ ပြန်ဖတ်ရင် အစကနေ ပြန်စရမယ်။",
      confirmButtonLabel: "ရပ်မယ်",
      cancelButtonLabel: "ဆက်ဖတ်မယ်",
      onConfirm: onCancelRead,
    });
  }

  async function copy(prompt: string, label: string) {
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
        <div className="flex flex-wrap items-center gap-3">
          {reading ? (
            <AppButton
              variant="secondary"
              disabled={cancellingRead}
              className="inline-flex items-center gap-2"
              title="Stop reading the video."
              aria-label="Stop reading the video"
              onClick={confirmStop}
            >
              <Loader2 size={15} className="animate-spin" aria-hidden="true" />
              {cancellingRead ? "Stopping…" : "Reading…"}
              <Square size={12} fill="currentColor" className="ml-1 text-fg-3" aria-hidden="true" />
            </AppButton>
          ) : (
            <AppButton
              variant="primary"
              className="inline-flex items-center gap-2"
              title="Transcribes the speech in the uploaded video into sentences with start and end times."
              onClick={confirmReadSource}
            >
              <AudioLines size={15} aria-hidden="true" />
              {units.length ? "Read again" : "Read video"}
            </AppButton>
          )}
        </div>
        {project.transcriptStatus !== "idle" && !project.transcriptStoryOnly && (
          <div className="mt-3">
            <RecapV3TranscriptProgress project={project} />
          </div>
        )}
        {project.transcriptStatus === "failed" && project.transcriptError && (
          <p className="mt-3 text-sm text-danger">{project.transcriptError}</p>
        )}
      </div>

      <div className="space-y-5">
        <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <FileText size={14} className="text-fg-3" />
            <span className="text-sm font-medium">Source transcript</span>
            <span className="text-xs text-fg-3">
              {units.length ? `${units.length} ${raw ? "lines · raw film" : "sentences"}` : "empty"}
            </span>
          </div>
          <div className="p-4">
            <Textarea value={text} readOnly rows={14} placeholder="Read the video to get the source transcript." />
            <div className="mt-3 flex flex-wrap justify-end gap-2">
              {raw ? (
                <AppButton
                  variant="secondary"
                  className="inline-flex items-center gap-2"
                  onClick={() => void copy(
                    buildRecapV3ScriptPrompt(text, project.sourceDurationSeconds),
                    "Script prompt"
                  )}
                >
                  <Copy size={15} aria-hidden="true" />
                  Copy script prompt
                </AppButton>
              ) : (
                <AppButton
                  variant="secondary"
                  className="inline-flex items-center gap-2"
                  disabled={!units.length}
                  onClick={() => void copy(buildRecapV3TranslationPrompt(text), "Translation prompt")}
                >
                  <Copy size={15} aria-hidden="true" />
                  Copy translation prompt
                </AppButton>
              )}
            </div>
          </div>
        </div>

        {raw && (
          <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
            <div className="flex items-center gap-2 border-b border-line px-4 py-3">
              <ScrollText size={14} className="text-fg-3" />
              <span className="text-sm font-medium">Recap script</span>
              <span className="text-xs text-fg-3">the script prompt&apos;s answer · no #IDs</span>
            </div>
            <div className="p-4">
              <Textarea
                value={script}
                onChange={(event) => onChange({ transcriptScript: event.target.value })}
                onBlur={onSave}
                rows={10}
                placeholder="Paste the Burmese recap script here."
              />
              <div className="mt-3 flex flex-wrap items-center justify-end gap-3">
                {scriptLines.length > 0 && (
                  <span
                    className="mr-auto text-xs text-fg-3"
                    title="Estimated from the characters at the narration voice's measured rate. Lines with many numbers read longer."
                  >
                    <span className={`font-medium tabular-nums ${scriptFits ? "text-fg-2" : "text-warn"}`}>~{formatDuration(scriptS)}</span>
                    {" · "}
                    {scriptLines.length} lines · target {formatDuration(budget.minS)}–{formatDuration(budget.maxS)}
                  </span>
                )}
                <AppButton
                  variant="secondary"
                  className="inline-flex items-center gap-2"
                  disabled={!script.trim()}
                  onClick={() => void copy(buildRecapV3ClipPrompt(text, script), "Clip prompt")}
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
            <span className="text-xs text-fg-3">
              required · {raw ? "the clip prompt's #ID lines" : "one #ID line per sentence"}
            </span>
          </div>
          <div className="p-4">
            <Textarea
              value={story}
              onChange={(event) => onChange({ transcriptStory: event.target.value })}
              onBlur={onSave}
              rows={14}
              placeholder="Paste the #ID Burmese lines here."
            />
            {story.trim() && units.length > 0 && problems.length > 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-line bg-panel p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-danger" />
                <div className="min-w-0 flex-1 text-sm text-fg-2">
                  The story does not match the source transcript ({problems.length} problem{problems.length === 1 ? "" : "s"}). Fix
                  these before building the script.
                  <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-auto">
                    {problems.map((problem, index) => (
                      <li key={index} className="truncate text-xs text-fg-3">{describeStoryProblem(problem)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {warnings.length > 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-line bg-panel p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                <div className="min-w-0 flex-1 text-sm text-fg-2">
                  {warnings.length === 1 ? "This picture starts" : "These pictures start"} less than {RECAP_V3_RAW.secondsPerLine}s after
                  the one before, so the footage may hold. Pick a later #ID if one fits.
                  <ul className="mt-1.5 max-h-40 space-y-0.5 overflow-auto">
                    {warnings.map((warning) => (
                      <li key={warning.id} className="truncate text-xs text-fg-3">{describeStoryWarning(warning)}</li>
                    ))}
                  </ul>
                </div>
              </div>
            )}
            {longLines.length > 0 && (
              <div className="mt-3 flex items-start gap-3 rounded-lg border border-line bg-panel p-3">
                <AlertTriangle size={16} className="mt-0.5 shrink-0 text-warn" />
                <div className="min-w-0 flex-1 text-sm text-fg-2">
                  {longLines.length === 1 ? "This line is" : "These lines are"} over {RECAP_V3_MAX_NARRATION_LINE_CHARS} characters and
                  will fail voice generation. Narrate {longLines.length === 1 ? "it" : "each one"} more tightly — an #ID cannot be split.
                  <ul className="mt-1.5 space-y-0.5">
                    {longLines.map((line) => (
                      <li key={line.id} className="truncate text-xs text-fg-3">
                        #{line.id} · {line.text.length} characters · {line.text.slice(0, 40)}…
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

function ReadSourceDialog({
  replacing,
  initialRaw,
  dismiss,
  onGenerate,
}: {
  replacing: boolean;
  initialRaw: boolean;
  dismiss: () => void;
  onGenerate: (dialogueOnly: boolean, language: RecapV3SpeechLanguage) => void;
}) {
  const [raw, setRaw] = useState(initialRaw);
  const [language, setLanguage] = useState<RecapV3SpeechLanguage>("chinese");
  const modes = [
    { value: false, label: "Recap video", hint: "ပြောပြီးသား recap။ စာကြောင်းတိုင်း ဘာသာပြန်မယ်။" },
    { value: true, label: "Raw film", hint: "မဖြတ်ရသေးတဲ့ ကား။ scene တွေပါ ဖတ်ပြီး အတိုချုံ့မယ်။" },
  ];
  const languages: { value: RecapV3SpeechLanguage; label: string; hint: string }[] = [
    { value: "chinese", label: "Chinese", hint: "FunASR" },
    { value: "other", label: "Other language", hint: "Whisper — ဘာသာစကား အလိုအလျောက် သိမယ်" },
  ];
  const option = "flex cursor-pointer items-center gap-3 rounded-lg border border-line px-3 py-2.5 hover:bg-panel-2";
  return (
    <div className="space-y-4">
      <div>
        <h3 className="text-base font-semibold">Video ဖတ်မယ်</h3>
        {replacing && (
          <p className="mt-1 text-sm text-fg-2">Source transcript အသစ်နဲ့ အစားထိုးမယ်။ Burmese story မပြောင်းဘူး။</p>
        )}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-fg-2">Video အမျိုးအစား</p>
        {modes.map((mode) => (
          <label key={mode.label} className={option}>
            <Radio name="source-mode" value={String(mode.value)} checked={raw === mode.value} onChange={() => setRaw(mode.value)} />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{mode.label}</span>
              <span className="block text-xs text-fg-3">{mode.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="space-y-2">
        <p className="text-xs font-medium text-fg-2">ပြောတဲ့ ဘာသာစကား</p>
        {languages.map((item) => (
          <label key={item.value} className={option}>
            <Radio name="speech-language" value={item.value} checked={language === item.value} onChange={() => setLanguage(item.value)} />
            <span className="min-w-0">
              <span className="block text-sm font-medium">{item.label}</span>
              <span className="block text-xs text-fg-3">{item.hint}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex justify-end gap-2">
        <AppButton variant="secondary" onClick={dismiss}>မလုပ်တော့ဘူး</AppButton>
        <AppButton variant="primary" onClick={() => { dismiss(); onGenerate(!raw, language); }}>စဖတ်မယ်</AppButton>
      </div>
    </div>
  );
}
