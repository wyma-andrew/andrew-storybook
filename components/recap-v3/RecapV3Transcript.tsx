"use client";

import { useState } from "react";
import { AlertTriangle, AudioLines, Copy, FileText, Languages } from "lucide-react";
import { Dialog, Radio, Textarea, toast } from "@geckoui/geckoui";
import type { RecapV3Project, RecapV3SpeechLanguage } from "@/lib/api/types";
import { Button as AppButton, LoadingButton } from "@/components/ui/Button";
import { describeStoryProblem, parseStory } from "@/lib/recap-v3-manual-script";
import { RECAP_V3_MAX_NARRATION_LINE_CHARS } from "@/lib/constants/recap-v3";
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
- Avoid "လုပ်ရတယ်" unless the source actually means "must / has to".`;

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

/**
 * The source transcript is read off the video as sentence units with start and
 * end; the Burmese story matches them line for line by #id. See
 * history/recap-v3.md.
 */
export function RecapV3Transcript({
  project,
  onChange,
  onReadSource,
  onCancelRead,
  cancellingRead,
}: {
  project: RecapV3Project;
  /** Edits land in the wizard's project draft; Continue is what writes them. */
  onChange: (patch: { transcriptStory?: string }) => void;
  onReadSource: (dialogueOnly: boolean, language: RecapV3SpeechLanguage) => void;
  onCancelRead: () => void;
  cancellingRead: boolean;
}) {
  const reading = project.transcriptStatus === "running" && !project.transcriptStoryOnly;
  const units = (project.transcript ?? []).filter((unit) => typeof unit.id === "number");
  const text = units.length ? project.transcriptText ?? "" : "";
  const story = project.transcriptStory ?? "";
  const { problems } = parseStory(story, units, project.sourceDurationSeconds);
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
        <SpeechLanguageDialog
          replacing={Boolean(text.trim())}
          dismiss={dismiss}
          onGenerate={(language) => onReadSource(true, language)}
        />
      ),
    });
  }

  async function copyPrompt() {
    try {
      await navigator.clipboard.writeText(buildRecapV3TranslationPrompt(text));
      toast.success("Translation prompt copied.");
    } catch {
      toast.error("Could not copy the translation prompt.");
    }
  }

  return (
    <div>
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-panel-2 p-3">
          <LoadingButton
            variant="primary"
            loading={reading}
            disabled={reading}
            className="inline-flex items-center gap-2"
            title="Transcribes the speech in the uploaded video into sentences with start and end times."
            onClick={confirmReadSource}
          >
            <AudioLines size={15} aria-hidden="true" />
            {units.length ? "Auto-generate again" : "Auto-generate from video"}
          </LoadingButton>
          {reading && <LoadingButton variant="danger" loading={cancellingRead} onClick={onCancelRead}>Cancel</LoadingButton>}
          <p className="min-w-60 flex-1 text-xs text-fg-3">
            Reads the video&apos;s speech into numbered sentences. Copy the translation prompt, then paste its #ID lines into
            the Burmese story.
          </p>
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
            <span className="text-xs text-fg-3">{units.length ? `${units.length} sentences` : "empty"}</span>
          </div>
          <div className="p-4">
            <Textarea value={text} readOnly rows={14} placeholder="Auto-generate the source transcript from the video." />
            <div className="mt-3 flex justify-end">
              <AppButton variant="secondary" className="inline-flex items-center gap-2" disabled={!units.length} onClick={() => void copyPrompt()}>
                <Copy size={15} aria-hidden="true" />
                Copy translation prompt
              </AppButton>
            </div>
          </div>
        </div>

        <div className="overflow-hidden rounded-xl border border-line bg-panel-2">
          <div className="flex items-center gap-2 border-b border-line px-4 py-3">
            <Languages size={14} className="text-fg-3" />
            <span className="text-sm font-medium">Burmese story</span>
            <span className="text-xs text-fg-3">required · one #ID line per sentence</span>
          </div>
          <div className="p-4">
            <Textarea
              value={story}
              onChange={(event) => onChange({ transcriptStory: event.target.value })}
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

function SpeechLanguageDialog({
  replacing,
  dismiss,
  onGenerate,
}: {
  replacing: boolean;
  dismiss: () => void;
  onGenerate: (language: RecapV3SpeechLanguage) => void;
}) {
  const [language, setLanguage] = useState<RecapV3SpeechLanguage>("chinese");
  const options: { value: RecapV3SpeechLanguage; label: string; hint: string }[] = [
    { value: "chinese", label: "Chinese", hint: "FunASR" },
    { value: "other", label: "Other language", hint: "Whisper, language detected automatically" },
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
      <div className="flex justify-end gap-2">
        <AppButton variant="secondary" onClick={dismiss}>Cancel</AppButton>
        <AppButton variant="primary" onClick={() => { dismiss(); onGenerate(language); }}>Generate</AppButton>
      </div>
    </div>
  );
}
