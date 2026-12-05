# Recap V3

Covers: `app/(app)/(recap-v3)/**`, `app/api/(recap-v3)/**`,
`components/recap-v3/**`, `lib/recap-v3*.ts`, `lib/constants/recap-v3.ts`,
`scripts/recap-v3-job.ts`, `.github/workflows/recap-v3-job.yml`, and
`supabase/migrations/20261205120100_recap_v3.sql`.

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
  one line per id), transcript import/Get Transcript (start-only, no end), the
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
