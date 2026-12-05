# Recap V3 — Raw film mode

Status: implemented 2026-12-06 (approved by the user, raw at `maxSpeed: 1`).

## Goal

V3 takes two kinds of source:

- **Recap video** (exists today): a source that is already a narrated recap.
  Every sentence is translated, one Burmese line per `#ID`, and the picture
  windows tile the whole source.
- **Raw film** (new): an uncut film. The recap is shorter than the film: only
  the moments the story needs are narrated, and the footage between them is
  dropped.

Both modes share sentence/scene units with measured start/end, `#ID`-locked
Burmese lines, Smart Sync, the look filters, voice and render.

## Conflict with a recorded decision

`history/recap-v3.md`, entry "2026-12-05 — Sentence start/end timing (Smart
Sync)", says: *Removed from V3: Raw Video to Recap mode (story-first, can't be
matched one line per id)*. This plan brings raw mode back. The objection
("can't be matched one line per id") is answered by the matching step below:
the clip prompt picks an `#ID` per script line instead of every id getting a
line. On approval, that entry's raw-mode line is superseded (the old reasoning
is kept as superseded).

## What is taken from Movie Recap (V1), and what is not

Taken, because it was tuned on real runs (`history/movie-recap.md`, entry
"2026-10-01 — Transcript step has Manual and Auto source transcripts"):

- **Scene reading**: PySceneDetect + three-keyframe vision pass with the
  carried cast list, empty descriptions allowed
  (`lib/movie-recap-transcript.ts:172` `readSourceScenes`,
  `describeMovieRecapTranscriptScenes`). V3 already has the copied
  `lib/recap-v3-scenes.ts` (`detectScenes` :141, `extractKeyframes` :188).
- **Two prompts, story first**: Prompt A writes the untimed recap script to a
  length budget; Prompt B matches each line to the footage
  (`components/movie-recap/MovieRecapTranscript.tsx:149`
  `buildRecapScriptPrompt`, :199 `buildRecapClipPrompt`). The single-prompt
  "select + condense + time + translate" version was rejected in V1 because its
  rules contradicted each other — do not merge them back.
- **Recap length budget** (`recapShare`, `lib/movie-recap-recap-length.ts`).
  V3 deleted its copy (`RecapLengthMenu`, `lib/recap-v3-recap-length.ts`) in
  the sentence-timing change; raw mode needs it back. The `recap_share` and
  `transcript_script` columns still exist on `recap_v3_projects`
  (`lib/api/types.ts:666`, :699) — no migration.

Not taken: start-only `MM:SS` timestamps, the 3s/1s cadence, the fixed 0.75×.

## Design

### 1. Transcript: one id list with scenes and sentences

Raw mode's auto-generate runs speech (as today) **and** scene reading. Units are
merged into one list sorted by start and numbered `#1..N`:

- sentence unit: `{id, start, end, text}` as today (`buildSentenceUnits`);
- scene unit: `{id, start, end, text: "[Scene] <visual>", kind: "scene"}` from
  each detected scene with a non-empty description.

`transcript_text` shows `#12 01:02.4-01:06.1 [Scene] ...` lines with the same
formatter (`buildUnitTranscript`). The mode is the existing
`transcript_dialogue_only` column: `true` = recap video, `false` = raw film. The
auto-generate dialog asks for the mode along with the language; today the route
always sets `dialogueOnly = !storyOnly`
(`app/api/(recap-v3)/recap-v3-projects/[id]/transcript/route.ts:15`).

### 2. Prompts (raw mode only)

- **Prompt A — "Copy script prompt"**: V1's script prompt, unchanged in story
  rules and budget, reading the `#ID` transcript. Output: untimed Burmese
  lines, stored in `transcript_script` ("Recap script" box).
- **Prompt B — "Copy clip prompt"**: returns `#ID Burmese line` per script
  line. Rules: copy the line unchanged; the id must exist; ids strictly
  increase and are never reused; prefer a `[Scene]` id; leave about
  `RECAP_SECONDS_PER_LINE` seconds between the starts of consecutive chosen
  ids. No times in the output — start/end come from the stored unit, as in
  recap mode.

Recap mode keeps today's single id-locked translation prompt.

### 3. Parsing: `parseStory` gets a mode

`lib/recap-v3-manual-script.ts:40`:

- recap mode: unchanged (every id required, midpoint windows).
- raw mode: `missing` is not a problem (skipping ids is the point); `unknown`,
  `duplicate`, `out_of_order`, `empty`, `no_id` still block. A new warning
  (not a block) lists chosen ids whose start is closer than
  `RECAP_SECONDS_PER_LINE` to the previous one.
- raw window: from the chosen unit's start to the **next chosen unit's start**
  (the last one to the source end). Skipped footage is never pulled into a
  neighbour's window except as the tail that Smart Sync trims.

`storyBlocksOrThrow`, the Wizard's Continue gate and the episodes route
(`beatCount` via `parseStory`) pass the project's mode.

### 4. Smart Sync per mode

`smartSyncWindow(window, targetS, rules)` (`lib/recap-v3-scene-plan.ts:351`)
already takes the rules. Raw mode passes `maxSpeed: 1`: a raw window is usually
much longer than its line, so the footage plays at normal speed from the chosen
start and the tail is trimmed — V1's "footage starts at its timestamp and runs
as long as the narration". Short windows still slow to ≤1.35× and spread holds.
The render and the scene-plan route read the mode from the project.

### 5. UI (Transcript step)

- Auto-generate dialog: mode (Recap video / Raw film) + language.
- Raw mode shows: recap length menu, "Copy script prompt", Recap script box,
  "Copy clip prompt", Burmese story box (with raw problems + gap warning).
- Recap mode: unchanged.
- Progress: raw shows Source / Dialogue / Scenes steps (the skipped-step filter
  already hides what does not run).

### 6. Docs

- `history/recap-v3.md`: new dated entry for raw mode; mark the "Removed from
  V3: Raw Video to Recap mode" line superseded, keep its reasoning.
- `ARCHITECTURE.md`: V3 "Where V3 differs" paragraph gets the two modes.

## Tests

- merged unit list: order, numbering, empty scene descriptions dropped.
- `parseStory` raw: gaps allowed, window to next chosen start, last to source
  end, unknown/out-of-order still block, close-gap warning.
- `smartSyncWindow` with `maxSpeed: 1`: long window → speed 1 + trim; short
  window → slow + holds.
- Prompt builders: snapshot that Prompt B asks for `#ID` and no times.

## Risks / open

- **Run length**: scene detection + vision on a feature-length film is slow;
  the transcript route has `maxDuration = 300` (route.ts:7). Whether V3's
  transcript run goes through the GitHub job runner is not checked — if it
  runs in the route, long films will time out on a host that enforces it.
- **Vision cost** per film, same as V1.
- **Scene start vs. action start**: the window starts at the chosen unit's
  start; a payoff late in a long scene can be trimmed (accepted in V1 too).
- **FunASR sentence splitting** on Chinese raw films is not measured yet (same
  open item as recap mode).

## Decisions for the user

1. Approve reversing "Raw Video to Recap removed from V3".
2. Raw mode at `maxSpeed: 1` (normal speed + trim) vs. the recap-mode 1.25×.
   Recommended: 1.
