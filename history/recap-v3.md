# Recap V3

Covers: `app/(app)/(recap-v3)/**`, `app/api/(recap-v3)/**`,
`components/recap-v3/**`, `lib/recap-v3*.ts`, `lib/constants/recap-v3.ts`,
`scripts/recap-v3-job.ts`, `.github/workflows/recap-v3-job.yml`, and
`supabase/migrations/20261205120100_recap_v3.sql`.

## 2026-12-06 — Narration endings: ပါတယ် base, verb varies, flowing lines

**Decision, by the user** (their own wording, adopted into the shared WORDING
block, so both the translation and the script prompt carry it): each line is
one flowing sentence chained with sequence/cause connectors (prefer
တဲ့အတွက်/ကြောင့်/မို့ over plain ပြီး). "ပါတယ်" is the default ending; variety
comes from the verb before it (နေ/လိုက်/သွား/လာ/ပေး/ကြ + ပါတယ်), with about one
line in four ending otherwise (တာပါ for background, တော့တယ်/ပါတော့တယ် for a
sudden or final action, ပေါ့). Neighbouring lines never share verb + ending;
the first line, a firm decision, a turning point and the last line always end
in ပါတယ်. Tense and mood never change for variety.

**Why:** the user's own raw-film recap ended 7 of 9 sentences in the same
ပါတယ်/ခဲ့ပါတယ်, which is tiring to hear. Movie Recap (history/movie-recap.md,
2026-09-16) left repetition alone because forcing other endings changed tense;
varying the verb and the sentence shape answers that.

**Superseded, same day:** a first version made plain တယ် the default and kept
ပါတယ် for weighty lines. The user chose ပါတယ် as the base instead — it sounds
steadier — with the verb carrying the variety. Not yet checked against a fresh
generation.

## 2026-12-06 — Raw film mode (supersedes "Raw Video to Recap removed")

**Decision, by the user:** V3 takes raw, uncut films as well as recap videos.
Plan: `plans/recap-v3-raw-mode.md`. The mode is chosen in the auto-generate
dialog and stored in `transcript_dialogue_only` (`false` = raw film).

- **Units:** raw mode reads speech as in recap mode **and** Movie Recap's scene
  pass (PySceneDetect + keyframe vision with the carried cast list,
  history/movie-recap.md 2026-10-01). Sentences and described scenes go into
  one list by start, renumbered from `#1`; a scene sorts first on a tie, empty
  descriptions are dropped (`mergeSceneUnits`).
- **Two prompts, story first,** as Movie Recap settled: the script prompt writes
  an untimed Burmese recap to the recommended recap-length budget (from the
  source length; no length menu — the user dropped it, the prompt's story
  priorities choose what to keep and the budget only stops it running long,
  which "keep what matters" alone did in Movie Recap); the clip
  prompt returns `#ID line`, choosing one id per line (prefer `[Scene]`, ids
  increasing, never reused, starts ~10 s apart). No times from the AI.
  *Rejected again:* one prompt that picks, condenses, times and translates —
  its rules contradicted each other in Movie Recap.
- **Parsing:** a skipped id is not a problem in raw mode (skipping is how the
  film gets shorter); unknown, repeated, out-of-order and empty ids still block.
  Chosen starts closer than 10 s are a warning, not a block.
- **Picture:** each chosen unit's window runs from its start to the next chosen
  unit's start (the last to the source end), not to its own end — a spoken
  sentence is 2–6 s and a Burmese line ~10 s, so the unit alone would mostly
  hold. Smart Sync runs with `maxSpeed: 1` (`RECAP_V3_RAW`): normal speed and the
  unused tail trimmed, never sped up; short windows still slow ≤1.35× and hold.
- Recap video mode is unchanged.

**Superseded:** the 2026-12-05 line "Removed from V3: Raw Video to Recap mode
(story-first, can't be matched one line per id)". The objection was that a
story-first script has no line per id; the clip prompt answers it by choosing
ids instead of filling every one.

**Consequences, not bugs:** the mode follows the last auto-generate run, so
re-reading the source in the other mode changes how an existing story parses
and how the render times it — rebuild the script after switching. A fresh
project shows recap mode until a raw read has run. Scene reading on a
feature-length film is slow and runs inside the transcript route
(`maxDuration = 300`); a host that enforces it can cut a long film off. Every
raw beat jumps forward in the source, so each gets the forward-skip crossfade.

## 2026-12-05 — Sentence start/end timing (Smart Sync)

**Decision, by the user:** V3 times narration the way recap-en-to-mm does
(its `app/recap_planner.py`), not Movie Recap's start-only beats and 3s/1s
cadence. Plan: `plans/recap-v3-start-end.md`.

- **Start/end strict in the transcript, id strict in the translation.** The
  speech worker is called with word stamps; `lib/recap-v3-sentences.ts` builds
  sentence units `{id, start, end, text}` (stored in `transcript`, shown as
  `#id start-end text`). The AI returns only `#id Burmese`; start/end always
  come from the stored unit, and a time it echoes is ignored. Any missing,
  duplicate, out-of-order, unknown or empty id blocks the script run — a gap
  would shift every later line onto the wrong picture.
  *Rejected:* making the AI copy `#id start-end` and checking it (the AI can
  mistype times); guessing a line's end from the next line's start (what made
  Movie Recap inexact).
- **Whole sentences**, recap-en-to-mm's current profile (a line ends at a
  sentence end, a clause after 6.5 s, a pause after 10 s, a 1.5 s gap, at most
  24 s). *Rejected:* its older 4.2/5.6 s lines, which it dropped because they
  cut sentences in two and the translation then said a sentence twice.
- **Picture windows by midpoint**: first window starts at 0, last ends at the
  source end, the gap between two sentences split in half. Nothing skipped.
- **Smart Sync per window** (`RECAP_V3_SMART_SYNC`): faster than 1.25× → play
  1.25× and trim the tail; between 1/1.35× and 1.25× → exact stretch; slower →
  1/1.35× plus held frames spread across the window (≤ 0.75 s each, at most 24;
  past that each hold grows). *Rejected:* unlimited slow motion (the tool's
  default), which looks heavy because Burmese runs longer than the source; the
  3s/1s cadence, which removes ~25 % of the source and breaks the
  sentence-to-picture match. Beat lengths stay on the cumulative frame grid.
- **Removed from V3:** Raw Video to Recap mode (story-first, can't be matched
  one line per id — SUPERSEDED 2026-12-06, raw film mode above), transcript import/Get Transcript (start-only, no end), the
  Silent Timing Test (cadence-only, no route called it). Mock Preview now
  plans with the same Smart Sync rule. Movie Recap keeps all of these.

**Consequences, not bugs:** an old V3 project whose story is start-only no
longer parses — auto-generate the transcript and translate again. A source with
long silences gives the sentence around them a long window, played slow or
trimmed. Scene descriptions (`[Scene]` lines) are no longer read; a silent
stretch is covered by its neighbours' windows, not narrated. FunASR's character
stamps go through the same builder (CJK joined without spaces); how well they
split into sentences on real Chinese sources is not yet measured.

## 2026-12-05 — Recap V3 starts as a full copy of Movie Recap

**Decision, by the user:** a new "Recap V3" menu that copies every Movie Recap
flow as it stands today, so the user can change V3 (for example towards
recap-en-to-mm's sentence-level Smart Sync, see `history/recap-v2.md`) without
touching Movie Recap.

**How:** the files were copied with a mechanical rename (`movie-recap` →
`recap-v3`, `MovieRecap` → `RecapV3`, `movie_recap_*` → `recap_v3_*`).
V3 owns `recap_v3_projects`, `recap_v3_episodes` and `recap_v3_social_posts`,
created with `like movie_recap_* including all` plus the same foreign keys,
ownership policies and `movie_recap` feature gate. Its R2 prefix is
`recap-v3/<id>/` and its GitHub job is its own workflow
(`recap-v3-job.yml`), dispatched only by V3 — sharing Movie Recap's workflow
would have run the Movie Recap pipeline against a V3 id.

**Shared on purpose:** logo templates (`movie_recap_logo_templates`; V3 has its
own `recap-v3-logo-templates` routes because applying a template writes to the
project table), the `movie_recap` feature flag, `lib/tts/`, the OpenAI passes
and their prompts, `history/movie-recap.md` (V3's code comments still point
there for the reasoning behind each rule).

**Rejected:** V3 reading and writing Movie Recap's tables — a schema change for
V3 would then change Movie Recap too, and projects would show in both menus.

**Consequence:** a fix made in Movie Recap is not in V3, and the other way
round. `movie_recap_range_renders` (legacy, unread) was not copied.
