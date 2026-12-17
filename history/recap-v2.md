# Recap V2

Covers of the old, removed V2 (2026-12-05): `app/(app)/(recap-v2)/**`, `app/api/(recap-v2)/**`,
`components/recap-v2/**`, `lib/recap-v2*.ts`,
`lib/prompts/recap-v2-translation.ts`, `lib/video-framing.ts`, and the
`recap_v2_projects` migrations (`20261114120000_recap_v2_restore.sql`).

Covers (current, from 2026-12-11): `app/(app)/(recap-v2)/**`,
`app/api/(recap-v2)/**`, `components/recap-v2/**`, `lib/recap-v2*.ts`,
`lib/constants/recap-v2.ts`, `lib/prompts/recap-v2-*.ts`,
`scripts/recap-v2-job.ts`, `.github/workflows/recap-v2-job.yml`, and
`supabase/migrations/20261211120000_recap_v2.sql`.

## 2026-12-17 — Removed

Recap V2 and V3 are deleted, code and tables (see `history/movie-recap.md`). The
entries below describe code that no longer exists.

## 2026-12-17 — Info bar above the source transcript

**Decision, by the user:** when the source transcript has text, a bar above it
shows the line count, the last line's time, the video length, the time left
after the last line as its own badge, and a track of how far the transcript
reaches (`components/TranscriptInfoBar.tsx`, shared by Movie Recap and Recap V2).
The badge is there because the user could not see the difference from the two
times alone. A separate warning appears when the last import or paste left out
lines with words, with their count and the first three.

**Why:** an import that drops lines must say so; the 99:58 cut below was silent.
Any dropped line with a letter counts, so a stamp format nobody has seen yet is
caught too. Stamps on their own do not count.

**Rejected, by the user:** warning when the transcript ends before the video.
The two rarely end together (credits, music), so it would fire all the time.
The times and the badge stay plain information at any size of gap.

**Consequence:** the dropped lines are not stored. The warning goes away on
reload or when the text is edited.

## 2026-12-17 — Timestamps past 99:59 are read

**Bug:** caption downloads keep counting minutes (`100:16`), but import, paste
and `parseTimestampedBlocks` read at most two minute digits. A 108-minute
transcript stopped at 99:58 with no error, losing 193 lines. In the Burmese
story such a line joined the block before it.

**Decision, approved by the user:** all three accept three minute digits. The
source transcript rewrites `100:16` as `1:40:16`, the form auto-generated
transcripts already use. `75:10` stays as the file has it. The story text is not
rewritten; its parser reads both forms.

**Consequence:** a transcript imported before this fix is still cut short and
must be imported again. Movie Recap has the same fix.

## 2026-12-11 — Scene-aware rendering and bounded slowdown

The render, timing preview and mock now share the clip planner. When saved cuts
exist, retain groups end on nearby film cuts and split at every intervening cut;
only a skip within the same shot dissolves. Missing cuts retain the blind 3/1
cadence. Each beat stays inside its assigned timestamp window.

Short footage slows to at most 0.5x, then holds the last frame with motion;
previously it could slow indefinitely to avoid holds. Non-blocking hints mark
speeds below 0.6x or small holds, and a warning marks holds over 20% of narration.
These V2 decisions supersede the inherited Movie Recap decisions against
cut-aware edits, slow-down floors and overrun warnings; the original reasoning
remains in `history/movie-recap.md`. The soft-skip alternative was rejected to
keep the 3/1 cadence. The 2.5s, 0.5s and 0.3s cut-selection thresholds and
warning thresholds remain provisional pending measurements on a real render.

The 14:44 scene description covers an interval, while the timestamp remains
its starting second. The selector preserves that boundary except for a leading
piece under 0.3s; it cannot identify which shot semantically matches narration.
No change was made to timestamp matching.

## 2026-12-11 — Center video in fullscreen

The Sutro player removes the inline preview's size limits in fullscreen and
fits the video within the screen. The preview limits remain outside fullscreen;
otherwise a portrait render can appear off-center when expanded.

## 2026-12-11 — Scene cuts are kept for a scene-aware clip planner (step 1 of 8)

**Decision, by the user:** the fixed 3 s retain / 1 s skip cadence will become
cut-aware (retain groups of ~3 s ending on a natural cut in 2.5-3 s, 1 s skip,
resume snapped to a cut within 0.5 s, dissolve only when the skip stays inside
one shot, 0.5x speed floor with a held last frame for the rest, Hint / Warning
when a beat is slowed or held). The full plan was agreed in chat; it supersedes
parts of history/movie-recap.md 2026-09-21, 2026-10-01 and 2026-11-12 for V2,
and each will be recorded when its step lands.

**This step only stores data; nothing reads it yet.** After the Auto read's
`detectScenes`, every raw cut is written to
`recap-v2/<id>/analysis/scene-cuts.json` with the source object key and
duration it came from. `loadRecapV2Cuts` returns null when the file is missing
or belongs to another source (replaced video). A failed write only logs.

**Step 2, same day: the selector was built, initially unwired.**
`selectSceneAwareClips` (`lib/recap-v2-clip-plan.ts`) is pure; its numbers are
`RECAP_V2_SCENE_EDIT` beside `RECAP_V2_EDIT`. With no cuts it returns exactly
the blind cadence (a test holds it to `retainedRecapV2Timeline`), which is what
makes the fallback safe. `afterSkip` compares the shot before and after a skip:
same shot = visible jump = dissolve; a block's first clip is always false
because the block boundary is judged in the render. The 2.5 / 0.5 / 0.3
constants are guesses until a real film is measured.
The later entry above records its connection to rendering.

**Viewing them, by the user's request:** a "Scene cuts" button on the Source
transcript header opens a read-only modal listing every shot (start, end,
length) from `GET recap-v2-projects/:id/scene-cuts`. It says so plainly when
there are none, since a project without cuts silently keeps the blind cadence.

**Consequence a later reader might "fix":** manual transcripts and
dialogue-only reads never produce cuts, so those projects keep the blind
cadence. That is the planned fallback, not a bug. No column: the key is fixed
per project, so nothing in the database points at it.

## 2026-12-11 — V2 videos use the player.style Sutro theme (on media-chrome) through `components/ui/VideoPlayer.tsx`

**Decision, requested by the user:** V2's videos get one real player instead of
the browser's bare `controls`. `media-chrome` was chosen because it only adds a
control bar around the existing `<video slot="media">`, so refs (`sourceVideoRef`
reads `currentTime`), `crossOrigin`, `muted` and the V2 preview CSS keep working.
*Not chosen:* Plyr and Video.js, which wrap the element in their own markup.
The bare media-chrome control bar looked wrong to the user, who wanted the
look of player.style's floating bar, so `@player.style/sutro` (a theme over
media-chrome) replaced it; its colours are the theme's own, not app tokens.

**Not converted on purpose:** `RecapV2Preview`'s two videos (the blur background
and the framed picture). They are driven by that component's own time display
and have no native controls to replace.

**Consequence:** only V2 uses it; V1 and V3 still use bare `<video controls>`.
Not checked in a browser yet: the bar's theme tokens, the 9:16 Facebook preview,
and autohide over the burned-in captions.

## 2026-12-11 — Script prompt covers the whole film, still without a line count

**Decision, by the user:** the Auto script prompt was replaced with a
coverage-first ChatGPT draft. Its opening sentence is the user's own: "covers
the whole story from beginning to end. Be selective about individual moments,
but never skip an entire stretch of the film or an entire storyline." Added:
storylines for multi-episode films, "when in doubt keep it" for moments that
move a storyline, a LINE DURATION rule (8-10 s of speech, lengthen short
lines), and a COVERAGE step in the final review.

**Rejected:** the draft's "one line per 45-60 s (60-80 an hour)" and "every
ten-minute stretch must have several lines". The user found "never skip any
part of the film" tedious, and a number in the prompt anchors the model, so the
no-line-count decision below stands; only "never skip a whole stretch or
storyline" guards coverage.

**Why:** the "shortest recap" wording risked compressing late parts of a film.
Not run against a real film: whether this over-writes (too many lines) is not
checked.

**Follow-up, same day:** the pasted output ran to well over a hundred lines for one film, so "when in doubt keep it" was dropped, SUPPORTING became "retain only what the viewer needs", and similar storylines get problem / turning point / outcome only. "Never skip a whole stretch or storyline" stays.

**Supersedes** the "Length — decided by the story" wording and the "prefer
fewer lines" / COMPRESSION step of the entry below; its other decisions hold.

## 2026-12-11 — Script prompt is Auto only; the % length mode is removed

**Decision, by the user:** V2's script prompt is the ChatGPT-drafted "Auto"
template: no target line count and no share of the film — the story decides
("the shortest recap that still delivers a coherent, complete story"). The
Recap length menu (`RecapLengthMenu`, 10-30% presets, Custom) and the
line-budget prompt are removed from V2. The user will judge results before
deciding whether any length control comes back. V1 keeps its menu.

**Kept on purpose:** one line = one on-screen moment of about 10 s, in order,
never merged, last-line hook, no repeated beats. The clip prompt places each
line at a timestamp at least 10 s after the previous one, so these are
structural, not editorial. The template limits a narrative bridge to a clause
inside one line for that reason.

**Ceiling:** `recapLineCeiling` (source seconds / 10, min 3) is only a warning
beside the pasted script, never in the prompt, because a number in the prompt
anchors the model.

**Consequence a reader might mistake for a bug:** `recap_share`, the PATCH
field and the `recapShare` type still exist but nothing reads them. Script
length now varies between runs and films. Not run against a real film: whether
the model over-compresses ("prefer fewer lines", "shortest recap") is not
checked. Rejected: keeping manual % as a second mode for now.

## 2026-12-11 — Recap V2 returns as a full copy of Recap V1

**Decision, requested by the user and approved over the entry below:** "Recap
V2" is a name for a second, independent copy of Recap V1 (Movie Recap). Every
file V1 owns was cloned with a rename (`movie-recap` -> `recap-v2`,
`MovieRecap` -> `RecapV2`, `movie_recap_projects` -> `recap_v2_projects`), the
same recipe `e414359` used for Recap V3: its own routes, API
(`recap-v2-projects`), components, lib, constants, prompts, OpenAI passes
(`describeRecapV2*`, `retellRecapV2InBurmese`), R2 prefix `recap-v2/`, GitHub
job (`recap-v2-job.yml`, `scripts/recap-v2-job.ts`), and the three tables
`recap_v2_projects`, `recap_v2_episodes`, `recap_v2_social_posts`
(`like movie_recap_* including all`, same RLS and feature gate).

**Shared on purpose, same as V3:** the `movie_recap` access flag, logo
templates (`movie_recap_logo_templates`, via `recap-v2-logo-templates`
routes), voice profiles and `resolveMovieRecapVoice`, the
`MOVIE_RECAP_SUBTITLE_FONT*` env vars, `public/movie-recap/voices`, and the
Video Cutter page. Sidebar order is Recap V1, Recap V2, Recap V3, Stories;
landing stays `/movie-recap`.

**Why:** the user wants a V1-identical copy to change without touching V1 or
V3. **Consequence a reader might mistake for a bug:** V2 duplicates V1's code
and prompts, so a fix to V1 does not reach V2 and the reverse. Not run against
a real render yet; the migration is not pushed until `supabase db push`.

**Supersedes:** the removal below. It stays as the record of the old V2 (a
different tool, Smart Sync port), whose code and `recap_v2_projects` table
were deleted; the new tables reuse the name but share nothing with it.

## 2026-12-05 — Recap V2 removed again, for Recap V3 *(supersedes the 2026-11-14 restore)*

**Decision, requested by the user:** Recap V2 is deleted completely — page, nav
item, API, `components/recap-v2/`, `lib/recap-v2*.ts`, its translation prompt,
`lib/gemini.ts` (only V2 used the free-key pool), the word-stamp Whisper call,
the Spoosh schema and the R2 key helpers. Migration
`20261205120000_drop_recap_v2_projects_again.sql` drops `recap_v2_projects`,
and every object under `recap-v2/` in R2 is deleted. Both were confirmed by the
user as permanent, knowing V2 had been restored once before.

**Why:** the user is starting Recap V3 from Movie Recap's flow instead (see
`history/recap-v3.md`).

**Kept:** Splitter used V2's job slot; it moved to `lib/splitter-job.ts`,
Splitter-only. `lib/video-framing.ts` stays for Splitter.

**Consequence:** the entries below describe code that no longer exists. They
stay as the record of the Smart Sync port (recap-en-to-mm), which is the likely
reference if V3 takes on sentence-level timing.

## 2026-11-15 — No Title / Extra text; settings in V1-style tabs

**Decision, by the user:** Title and Extra text are removed completely (UI,
preview, render, PATCH, and the `title_*` / `extra_*` columns, dropped in
`20261115120000_recap_v2_v1_logo.sql`). The settings panel is one card with
Movie Recap's icon-only tab row: Voice, Frame, Subtitle, Logo, Blur.

**Consequence:** this supersedes the tool's "Title / Extra text" kept in the
2026-11-14 restore. Text on the video is now only the captions and the logo's
watermark. The Splitter still has its own draggable text; its
`OverlayHandle` now lives in `components/splitter/`.

## 2026-11-15 — The logo works like Movie Recap's (V1), not the tool's

**Decision, by the user:** Recap V2's logo is Movie Recap's logo system:
a logo template (`movie_recap_logo_templates`: select, Create, Edit, Delete)
or a one-off file, an Add Logo switch, an optional watermark text, one of
four corner placements, and opacity 0–100. It draws in Movie Recap's fixed
box (`MOVIE_RECAP_LOGO_BOX`) and the watermark is Movie Recap's centred
30% white capitals (`MOVIE_RECAP_WATERMARK`). Title and Extra text stayed the
tool's draggable overlays at first (removed later the same day).

This supersedes the 2026-11-14 "Production tools" logo (free drag, size %),
which was the tool's; migration `20261115120000_recap_v2_v1_logo.sql` drops
`logo_size`/`logo_x`/`logo_y` and rescales `logo_opacity` from 0–1 to 0–100.

**Rejected:** a "Saved logos" picker on top of the tool's draggable logo (built
the same day, replaced by this).

**Consequences:**
- The template API (`movie-recap-logo-templates`) also takes the image inline
  as base64 (`lib/logo-upload.ts`), since a V2 project has no Movie Recap
  project to copy a logo from. Templates are shared between the two tools.
- Applying a template copies its file and watermark into the project, so a
  later template edit does not change a project until it is applied again.
  Deleting the selected template removes the logo from this project, as
  Movie Recap does.
- An "original" frame uses the 16:9 or 9:16 logo/watermark sizes by its shape.

## 2026-11-15 — Smaller text sizes: 1% and 1.5%

**Decision, by the user:** caption sizes start at 1% (then 1.5, 2, 2.6 …) and
Title/Extra sizes at 1% (then 1.5, 2 …). The DB and PATCH already allowed 1%.

**Consequence:** the render clamps an ASS Fontsize below 12, so at 480p a 1%
caption (≈10.5) draws slightly larger than the preview. Not a bug.

## 2026-11-14 — Translation runs on free Gemini keys, not OpenAI

**Decision, by the user:** OpenAI cost about $0.30 per 10 minutes of source
(gpt-6-sol translate + audit). The tool pays nothing because it uses free-tier
Gemini keys, so Recap V2 does the same: `lib/gemini.ts` reads
`GEMINI_API_KEYS` (comma-separated; also `GEMINI_API_KEY` and
`GEMINI_API_KEY_<n>`), and walks the tool's model chain
(3.5-flash → 3.5-flash-lite → 3.6-flash → 3.7-flash → 3.1-flash-lite).
A 401/403/429 or quota error moves to the next key on the same model; when
every key is rejected, the next model starts at key 1; a 5xx, overload or
timeout skips to the next model. Called through REST, no SDK.

**Differences from the tool:** when every model is busy it waits 10s then 20s
(the tool waits up to 5 minutes, more than a 300s request allows) and then
fails; a rejected key/model pair is skipped for an hour by later requests in the
same server process. When everything is used up the step fails with a message
to add a key or try later — there is no checkpoint to resume from, so Translate
starts over.

**Consequences:** free-tier prompts may be used by Google for training. A key
from the same Google project as another adds no quota.

## 2026-11-14 — Recap V2 is back, following recap-en-to-mm's current flow

**Decision, by the user:** add the "Recap V2" menu again and take the whole
flow of the tool (now at its 2026-10-24 version), using this app's own
services where the tool's differ. Asked first because it reverses the
2026-11-10 removal; the user chose to restore the old code and update it.
The table is recreated by `20261114120000_recap_v2_restore.sql` (the old rows
and R2 files are gone for good).

**Services:** speech is FunASR for Chinese and whisper-mm (large-v3, now with
`?words=true`) for every other language; "Auto-detect" asks Whisper and, if it
hears Chinese, listens again with FunASR. Story memory, translation and audit
run on Gemini free-tier keys (see the next entry). The voice is the shared TTS
catalog (VoicePicker, Azure and VoxCPM). The tool's Edge and Gemini TTS are not
used.

**What changed from the 2026-10-09 port, to match the tool:**

- **Lines are whole sentences** (tool profile `v33_sentence_locked_6p5_10_24`,
  2026-10-12): a line ends at a sentence mark or a ≥1.5s pause, at a clause
  mark only after 6.5s, at a 0.35s breath or (non-English) an ASR segment end
  only after 10s, and never runs past 24s. With few marks, a segment end over
  2s is a sentence end. *Supersedes* the 4.2s/5.6s units below: the tool
  measured that short lines cut 20–35% of sentences in two, and the second half
  was then told twice or every next line slid one early.
- **Any source language** (`source_language`, `detected_language`). Burmese
  stops with a message; a transcript where a quarter of the lines repeat one of
  the five before it stops before translation (the tool's
  `_check_heard_speech`).
- **Translation checks** (`lib/recap-v2-checks.ts`): placeholders, letters of
  another script, English words, translator notes, a line repeating the end of
  the one before, two nearby lines saying the same thing, and runs of lines slid
  one early each re-ask the batch with the problem named. The last ID-complete
  answer is kept, with stray letters dropped. Prompt rules 11–12 and the story
  memory's `nameConsistency`/`unresolved` are the tool's. One unreadable story
  memory chunk is left out instead of failing the step.
- **Output**: Ratio adds Original; Fill is Blur background / Black bars / Crop to
  fill; Quality 1080/720/480 sets the short side; Flip works on every ratio.
- **Production tools**: Title and Extra text placed by dragging on the preview
  (both removed, and the logo replaced by Movie Recap's, 2026-11-15); Voice volume 50–300%; an SRT is written with every render
  (download from the editor; English glosses in ( ) are left off captions).
- **Edit Text**: lines with English or another script are outlined, and "Next
  problem" jumps to them. A re-render re-voices only changed lines (the clip
  cache is content-addressed).

**Rejected / not ported:**

- The house colour grade (`MOVIE_RECAP_LOOK`) is no longer applied: the tool
  has none, and the user asked for its flow.
- Gemini TTS and Edge TTS: this app's TTS catalog is used instead.
- The tool's subtitle styling panel (font, colours, box): captions keep this
  app's yellow preset with size and position.
- Batch folder processing and "Save final to": a web project is one video.
- Translation batches still run three at a time with source-only context,
  unlike the tool's sequential batches, so a long video fits the route's
  300s limit; the repeat and near-duplicate checks therefore do not look
  across a batch boundary.
- Hindi/Urdu: an auto-detected Urdu is not rewritten as Hindi.

**Consequences:**

- whisper-mm must be redeployed (`modal deploy workers/whisper-mm/modal_app.py`)
  before non-Chinese sources work; an old deployment returns no word stamps,
  so every segment is spread evenly.
- Projects re-split from a saved FunASR transcript get the sentence rules too.

## 2026-11-10 — Recap V2 removed entirely *(superseded 2026-11-14 — restored)*

**Decision, requested by the user:** Recap V2 is gone — page, nav item, API,
`components/recap-v2/`, `lib/recap-v2*.ts`, its prompt, the Spoosh schema and
the R2 key helpers. Migration `20261110140000_drop_recap_v2_projects.sql`
dropped `recap_v2_projects` (2 projects) and every object under `recap-v2/`
in R2 (95 files, 0.71 GB) was deleted. Both were confirmed by the user as
permanent.

**Why:** the user no longer uses it; Movie Recap is the recap flow.

**Consequence:** the entries below describe code that no longer exists. They
stay as the record of what was tried, should a Chinese-to-Burmese re-narration
flow come back. The two `recap_v2` create migrations remain in
`supabase/migrations/` because migration history is append-only.

## 2026-11-05 — The poller reads progress columns, not the whole row

**Decision, approved by the user:** the editor's tick reads
`GET recap-v2-projects/:id/progress` every 10 seconds, down from the full row
every 2. When the job leaves `running` it fetches the full row once and adopts it.
A tick that finds the row orphaned by `RECAP_V2_STALE_JOB_MS` stops the timer.

**Why:** the Vercel account was paused at 10.28 GB of Fast Origin Transfer against
Hobby's 10 GB, 95.6% of it outgoing and 99.1% from this app. Every tick sent all
of `units`, and a stuck row kept sending them while the tab stayed open. The
Usage page did not break this down by route, so polling is the likely cause
rather than a measured one. Same reasoning as `history/movie-recap.md` 2026-11-05.

**Rejected:** merging only `job_stage` and `job_progress` while dropping the
settled row. Transcribe, Translate, and Render all replace `units` or the output,
and a reloaded tab has no POST response to learn that from.

**Consequences:** progress on screen can lag the row by up to 10 seconds. The bar
stays "running" after the timer stops on an orphaned row, until a reload or a new
job, because this entry changes the poller and not how `running` is displayed. A
column the UI needs during a job must be added to `RECAP_V2_PROGRESS_COLUMNS`.

## 2026-10-09 — Lines can be muted, keeping their picture

**Decision, by the user:** some ASR lines say nothing worth narrating. A line
can be muted (and restored) from the Lines list. Chosen over two rejected
options: handing its picture to the neighbouring lines (their narration would
not change, so their picture would slow down), and cutting its picture out
(a jump cut, and a shorter video).

- A muted line's picture plays at 1.0x over silence of the same length, with
  no caption, so cuts and every other line's sync are unchanged.
- Translate skips muted lines (story memory included) and leaves their old
  text in place, so restoring a line brings its Burmese back. Render needs
  text only for unmuted lines.
- Mutes are saved per unit (`muted` on the units JSON) with the line edits;
  Transcribe and Re-split rebuild units and clear them.

## 2026-10-09 — Captions are timed from the measured voice

**Bug (reported by the user — captions a little early):** each line's first
caption started at the clip's start, ahead of the voice's own lead silence,
and later pieces switched at a length-proportional estimate, which ran ahead
of the speech. Now the first piece waits for the voice onset (−50dB, 10ms
blocks) and each later piece switches where the voice resumes after the pause
(≥0.12s) nearest its estimate; TTS pauses at "။"/"၊", which is where pieces
are cut. With no pause within max(1s, 25% of the speech) the estimate stands.
The preview (source timing, not rendered) was early for the same kind of
reason: it showed a line from its picture window's start — the middle of the
silence before the speech. It now shows a line from its Chinese speech start,
splits it by length across that speech, and shows a faint sample when
nothing is being said (so it can be dragged).

**Captions clear when the voice stops (by the user — text stayed on after the
line was said):** render and preview both clear a line's caption 0.3s after
its speech ends instead of holding it through the following silence.

## 2026-10-09 — Raw speech transcript is kept; lines can be re-split

**Decision, by the user:** the comma bug showed that units alone cannot be
re-split — they keep text and unit bounds but not the per-character stamps,
and spreading characters evenly would put cuts where nobody is speaking.
Transcribe now saves FunASR's raw segments and stamps to
`recap-v2/<id>/asr/transcript.json` (tagged with the source object key), and
"Re-split lines from saved transcript" (`POST …/resplit`) rebuilds units from
it with the current rules, without calling the worker. It shares the
transcribe job slot and, like Transcribe, clears translations and the render
(IDs change). Projects transcribed before this have no saved transcript and
must be transcribed once more.

## 2026-10-09 — Step progress: coalesced writes, indeterminate stages

**Bug (reported by the user):** progress bars stalled and skipped stages. The
job dropped every progress write within 1.5s of the last one, with no trailing
write, so a new stage could be lost and the bar sat on an old value. Now a new
stage is written at once and repeats are coalesced into one trailing write;
pending writes are flushed before the job's final save.

Stages that cannot be measured — FunASR, a single ffmpeg pass, the upload —
report a null fraction and show an indeterminate bar instead of a frozen one.
Downloads report bytes; Translate reports each batch twice (translated,
audited). Each step shows its own bar under its button, with an elapsed timer
that restarts on reload (it is client-side).

## 2026-10-09 — Bug fixed: commas inside a FunASR segment were dropped; captions split by sentence

**Bug (found on a real render):** FunASR often returns one segment with several
"，" inside (`我饱了，先去学校问妈妈，慢用二十岁了，…`, 5.3s). Only the segment's
closing mark was put back on the stamped characters, so the tool's "close on a
clause mark past 1.68s" rule never saw the inner commas and the unit ran to the
5.6s cap — its Burmese came out as four sentences. Every mark in the segment
text is now put back on the character before it; stamps that do not line up
with the text fall back to the closing mark only. Projects transcribed before
this keep their old units until transcribed again.

**Captions (by the user, from the same render):** a line's whole translation
was one 6-row caption. It is now shown a sentence at a time (split after "။";
a piece over 40 characters splits after "၊" or at spaces), each for its share
of the line's audio by length. The preview splits across the line's picture
window the same way. The tool itself burns no captions, so this is not a port.

## 2026-10-09 — Translation audit added; models are GPT-6

**Decision, by the user:** the tool's `audit_and_repair_batch` runs after
every translation batch, on `gpt-6-sol` (the translation model — repaired
lines are heard, so they need the same prose quality). Each ID is checked for
omissions, events borrowed from neighbours, shifted chains and adjacent
duplicates; a failing ID is rewritten, a passing one kept byte-for-byte. Two
attempts, then the same rows are re-audited in halves; an unvalidated window
fails the step, as the tool does. Roughly doubles the Translate step's cost.
The story-memory pass is `gpt-6-luna`.

## 2026-10-09 — Smart Sync timing is recap-en-to-mm's, rule for rule (supersedes parts of the entry below)

**Decision, by the user ("exactly like the original tool"):** three
deviations from the tool in the first build were reverted.

- **Segmentation** is the tool's `atomicize_timestamp_segments` on FunASR's
  character stamps: close on a ≥1s pause, on a sentence mark, on a clause mark
  once past 1.68s, past 1.68s with a ≥0.5s gap, past 4.2s with a ≥0.16s gap,
  or at 5.6s; then fold ≤0.5s, ≤2-token units into the next one (dropping a
  repeated name). FunASR's stamps carry no punctuation, so each segment's
  closing mark is put back on its last stamped character. *Superseded:* the
  first build's segment merging with an equal-share split of long segments.
- **Picture past 1.25× is cut**, as the tool's `_sync_filter` does: play at
  1.25× and trim the window to the line. *Superseded:* padding every short
  line with unlimited silence so no picture was ever cut, plus a fixed 0.25s
  gap after every line.
- **Short pauses** is the tool's `trim_edge_silence`: RMS over 10ms at −50dB,
  keep 0.05s before and 0.20s after the speech, but not below window/1.25 —
  only as far as the raw clip reaches, so a cut can still happen. It is a
  per-project switch, on by default (the tool's UI default). The R2 cache now
  holds the voice's **raw** clip (24kHz mono) so the switch needs no new TTS.
- Part filter order, `tpad` 0.5s and `-shortest` at the mux match the tool.

- **ASR loop filter** (2026-10-09, by the user — FunASR produces the same
  "我我我…" loops as Whisper): the tool's `_filter_local_whisper_artifact_units`
  with its thresholds (segment ≥4s, ≥24 letters, top letter ≥72%, unique
  ≤18%; unit dropped only if all its segments are such loops and it is
  low-information), but without the tool's Whisper-only gate. Dropped units'
  picture goes to their neighbours via full coverage. It is deliberately
  conservative: shorter or phrase-level loops pass through.
- **Voice rate is +0%** (2026-10-09, by the user): the tool speaks at Edge
  TTS's default +0%, and Edge's Thiha/Nilar are the same Microsoft neural
  voices Azure serves. The catalog's +20% (Movie Recap's measured pace) is
  overridden for Recap V2 only.

**Still different from the tool (not timing):** Azure instead of Edge TTS as
the service, blur boxes on the source frame rather
than the output frame, concurrent translation batches (source-only context),
 no voice volume, no title/logo/extra text.

## 2026-10-08 — Recap V2 is a separate menu built on recap-en-to-mm's Smart Sync

**Decision, by the user:** port the timing approach of the user's Windows tool
`recap-en-to-mm` as its own menu ("Recap V2") instead of changing Movie Recap.
Source is a **Chinese**-narrated recap video; translation is in-app AI; voices
are the existing Azure catalog.

**Why a separate feature:** Movie Recap's planner was built for raw movies —
shot borrowing, motion scoring, a 3s-kept/1s-skipped cadence — and its Recap
Video mode inherits all of it, which is where picture and narration drifted
apart. Smart Sync is much simpler and owns no shared code paths, so a new
feature avoids re-arguing ~7000 lines of `history/movie-recap.md`.

**The pipeline (three requests, one shared job slot on the row):**

1. **Transcribe** — FunASR worker with `words=true`. Sentence/clause segments
   are merged into units of ~4.2s (cap 5.6s); a segment longer than the cap is
   split into equal shares on its character timestamps. Equal shares, not
   greedy 4.2s pieces: greedy left a short tail whose only fix was pushing a
   piece past the cap (caught by the test).
2. **Translate** — a story-memory pass (Chinese name → fixed Burmese name),
   then ID-locked batches of 40 with 6 units of read-only context either side.
   A batch whose IDs come back wrong is retried with a correction, then split
   in half. Batches run three at a time with **source-only** context, unlike
   recap-en-to-mm's sequential batches, so a long source fits the request.
   *(Superseded 2026-10-09 — the audit pass is now ported.)* recap-en-to-mm's separate audit pass was **not** ported (it doubles cost);
   every line is editable instead.
3. **Render (Smart Sync)** — every unit owns a window of source picture; the
   silence between two units is split at its middle, so windows tile the whole
   source. Narration leads: each window's picture is `setpts`-retimed to its
   line. Picture never plays faster than **1.25×**; a line shorter than
   window/1.25 is **padded with silence** instead of cutting picture (the
   tool's "short pauses" rule), and every line gets 0.25s of trailing room.
   Frame counts come from the cumulative narration clock at 30fps, so hundreds
   of units stay within half a frame of the audio.

**Accepted consequences:**

- No slow-down cap: a long Burmese line slows its window as far as needed.
  recap-en-to-mm's freeze fallback was off by default there too.
- Blur areas are drawn and applied on the **source** frame, before framing,
  zoom and mirror, because their job is covering the source's burned-in
  Chinese subtitles.
- Only 16:9 / 9:16 / 1:1 (Movie Recap's output sizes and `buildShotFilter`);
  the tool's "Original" ratio is not offered.
- Gated by the `movie_recap` feature flag, like Video Cutter.
- Jobs run inside their request (`maxDuration` 300 committed) and ignore client
  disconnects, so a reload keeps polling the same job. A row stuck `running`
  for over 2 hours is treated as orphaned.
- Not yet ported: logo, title/extra text, voice volume, per-line re-render.

## 2026-10-09 — Output preview with a draggable subtitle

**Decision, by the user:** the editor shows the output frame before rendering,
and the subtitle height is set by dragging it there (the 80–93% select is
gone). The user's condition: nothing about Smart Sync changes — this is
editor-only.

- `RecapV2OutputPreview` draws the render's order in CSS: blur boxes on the
  source picture, fit into the frame, zoom the fitted picture, mirror, colour
  grade, then the caption on the finished frame. Its caption sizing is the
  same mapping Translate uses for the same ASS style.
- Blur boxes are edited inside the output preview too (2026-10-09, by the
  user — switching to a separate source view with native video controls read
  as the preview resetting). They sit in the mirrored picture box and are
  stored in source coordinates; a drag is flipped when mirrored. With "Crop to
  fill", parts of the source outside the frame cannot be reached.
- **Known gap:** the preview plays at source timing and shows the line under
  the source playhead; only the render retimes picture to narration.

## 2026-12-12 — Auto read can describe scenes with Qwen3-VL

The read dialog offers OpenAI (default) or the Qwen3-VL Modal worker for the
scene-description pass only. The reasoning, validation numbers and known misses
are in `history/qwen3-vl.md`. Scene cuts, dialogue reading, the transcript
format and everything after it are unchanged.


## 2026-12-13 — Optional final-export visual continuity analysis

Approved Phase 1B attaches an independent analysis dispatch after a successful
full or episode output save. It reads the final MP4 and never feeds a result
back into planning or rendering. Automatic analysis defaults off and failures
are stored in analysis runs. See `history/visual-continuity.md`.
