# Plan — Recap V3: sentence start/end timing (Smart Sync)

Goal: in Recap V3, each Burmese narration line sits on exactly the picture where
the source narrator said that sentence, the way recap-en-to-mm does it. Movie
Recap is not touched.

## Where V3 is today (verified)

- **Beats carry only a start.** The parser reads one `MM:SS` / `H:MM:SS` stamp per
  line (`lib/recap-v3-manual-script.ts:19`); a beat's end is the next beat's start,
  the last runs to the end of the source (`lib/recap-v3-manual-script.ts:62`).
- **Whisper start/end exist but are thrown away.** The speech read keeps
  `{start, end, text}` per segment (`lib/recap-v3-transcript.ts:76`), but the
  transcript text written for the user has the start only
  (`lib/recap-v3-source-transcript.ts:53`). Segments, not words: the worker is
  called without word stamps (`lib/recap-v3-transcript.ts:75`), although it
  supports them (`workers/whisper-mm/modal_app.py:46-52`, `?words=true`).
- **The AI picks the stamps.** The copied translation prompt re-splits captions
  into sentences and gives each the start of its first caption line
  (`components/recap-v3/RecapV3Transcript.tsx:55-100`). Whole seconds only.
- **Picture timing is cadence-based.** Every beat window goes through the
  3s-kept / 1s-skipped cadence at 0.75× (`lib/constants/recap-v3.ts:138-140`,
  `lib/recap-v3-shots.ts:487`, `lib/recap-v3-scene-plan.ts:363`). A beat with
  footage to spare speeds up to at most 1.1× then trims
  (`lib/constants/recap-v3.ts:153`, `lib/recap-v3-scene-plan.ts:383`); a beat
  short of footage is slowed with no limit (`lib/recap-v3-scene-plan.ts:381`).
- **Frame lock already matches the tool.** Beat lengths are rounded on the
  cumulative timeline (`lib/recap-v3-scene-plan.ts:372`), the same idea as
  recap-en-to-mm's `round(audio_cursor*30) - frames_done`.

## recap-en-to-mm's rule (from the repo, `app/core.py`, `app/recap_planner.py`)

1. Whisper word stamps → one unit per sentence with `speech_start` / `speech_end`.
2. Picture windows tile the source: first starts at 0, last ends at the source
   end, and the gap between two sentences is split at its midpoint
   (`assign_full_coverage_boundaries`). Nothing is skipped.
3. Per window: `factor = TTS length ÷ window length`.
   - factor < 1/1.25 → play at 1.25×, cut the tail.
   - otherwise → stretch to the TTS length exactly.
   - factor > 1.35 with "smooth freeze" on → slow to 1.35×, then spread the rest
     as holds of ≤ 0.75 s (max 24) across the window (`tpad=stop_mode=clone`).
4. Look: mirror + zoom 1.05; source audio dropped.

## Steps

### 1. Sentence units from the speech worker
- `lib/transcript-worker.ts`: bring back the word-stamp call
  (`?words=true`, returns `segments`, `words`, `language`) — removed with V2,
  still in git.
- New `lib/recap-v3-sentences.ts`: words → sentence units `{ id, start, end, text }`,
  recap-en-to-mm's current whole-sentence profile (sentence end; clause after
  6.5 s; pause after 10 s; 1.5 s gap; max 24 s). FunASR (Chinese) gives character
  stamps: same builder, CJK punctuation.
- Subtitle-track sources: cue words are spread over each cue's range, then the
  same builder.
- `lib/recap-v3-transcript.ts`: store the units in `transcript`, and write
  `transcript_text` as one line per unit:
  `#12 01:02.4-01:06.1 source sentence`.

### 2. Burmese translation: strict on id, ranges from our data
Same split as recap-en-to-mm (`app/recap_planner.py:1211-1260, 1263-1380`):
the AI never handles timing.
- **Transcript (English, from Whisper)** owns start/end — strict, stored on the
  server per unit (step 1).
- **Translation (Burmese, from the AI)** returns only `#id text`, e.g.
  `#12 သူ တံခါးဖွင့်လိုက်တယ်။`
- Translation prompt (`RecapV3Transcript.tsx`): units are already sentences, so
  STEP 1 (re-splitting, picking stamps) goes. New rule: exactly one Burmese line
  per source id, in order, never merging, splitting, adding or returning times.
  Each id says only its own source words (no telling the next id early).
- Parser (`lib/recap-v3-manual-script.ts`): **strict on id** — every line must
  be `#id text`. Start/end are filled by id from the stored units
  (`speechStartS` / `speechEndS`). A time typed in the line is ignored.
  Start-only stories (hand-typed, or copied from Movie Recap) are not accepted
  in V3.
- Transcript step check, blocking: list ids that are missing, duplicated, out
  of order or unknown, and empty lines. Generation does not start until the list
  is empty.

### 3. Windows by midpoint
- After parsing: window `startS` / `endS` from the midpoint rule above
  (first 0, last = source duration). These replace `blockStartS` / `blockEndS`
  in `lib/recap-v3-script.ts:143-186`.

### 4. Smart Sync timing in the planner and render
- `lib/recap-v3-scene-plan.ts`: per beat, `factor = audioS ÷ windowS`.
  - Fast: speed ≤ 1.25×, then trim.
  - Normal: exact stretch.
  - Slow: ≤ 1.35×, then distributed holds ≤ 0.75 s.
- No 3s/1s cadence and no 0.75× baseline in V3 (`RECAP_V3_EDIT`).
- `lib/recap-v3-render.ts` / `lib/recap-v3-shots.ts`: build the distributed-hold
  graph (split window into N chunks, slow each, `tpad` clone hold, concat).
  Keep the existing per-shot look (mirror, zoom, grade, blur fill) and the
  cumulative frame rounding.
- Silent Timing Test and Mock Preview are cadence-based today: switch them to
  the same window rule, or remove them from V3.

### 5. UI
- Transcript step: show each line's range.
- Narrative Script: show each beat's window, factor and hold seconds (the
  existing scene-plan view).

### 6. Docs and tests
- `history/recap-v3.md`: the decision, what was rejected (cadence, unlimited
  slow), and that V3 now differs from Movie Recap on purpose.
- `ARCHITECTURE.md`: V3 section.
- Tests: sentence builder, strict `#id text` parser (fills ranges by id;
  rejects missing, duplicate, out-of-order and unknown ids), midpoint windows,
  factor rules (fast/normal/slow/hold).

## Decided

- **Start/end strict in the transcript, id strict in the translation
  (2026-12-05).** Whisper's stored range is the only source of start/end; the
  Burmese line carries only its id. Reason: an end guessed from the next start
  makes V3 inexact, and an AI that copies times can mistype them. Rejected:
  making the AI copy `#id start-end` and checking it (first version of this
  plan). Accepted cost: hand-typed start-only stories no longer work in V3, and
  a translation with a missing or duplicate id must be fixed before generation.

- **No 3s/1s cadence in V3 (2026-12-05).** It removes ~25 % of the source,
  which is what breaks the sentence-to-picture match. Mirror, zoom and colour
  grade still change the picture.
- **Long Burmese lines: slow to ≤ 1.35×, then spread holds ≤ 0.75 s
  (2026-12-05).** Rejected: unlimited slow motion (the tool's default), which
  looks heavy because Burmese usually runs longer than English.
- **Speed-up cap 1.25×, then trim (2026-12-05).** Replaces V3's copied 1.1×.

## Not checked

- Burmese TTS length vs English windows on a real source (how often the slow
  path is hit).
- How FunASR character stamps split into sentences on real Chinese sources.
- Whether any V3 UI besides those named above reads `blockStartS` / cadence.
- Whether any V3 project already exists with a start-only story (it would stop
  parsing).
