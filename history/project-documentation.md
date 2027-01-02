# Project documentation

Covers: `ARCHITECTURE.md`, `PROJECT_MEMORY.md`, `AGENTS.md` (documentation map), `README.md`,
`scripts/check-doc-size.sh`.

## 2026-09-09 — Separate current architecture from rules and decision history

**Decision:** maintain a concise root `ARCHITECTURE.md` as the living map of
the current product, code ownership, request flows, and schema relationships.
`AGENTS.md` remains the source of mandatory implementation rules, `history/`
remains the source of feature decisions and rejected alternatives, and
`README.md` remains the place for human setup and onboarding.

This lets a new human or AI session orient itself without rediscovering the
whole repository, while preserving the detailed reasoning that cannot be
reconstructed from code. Architecture changes must update the map, but ordinary
file edits and implementation details should not, so maintenance stays small.

Rejected: putting the complete tree, feature summaries, rules, and historical
reasoning into one large README or AGENTS file. That duplicates sources of
truth, makes mandatory instructions harder to scan, and increases the chance
that one copy becomes stale. Also rejected: listing every repository file or
keeping a broad `done / in progress / planned` board in `ARCHITECTURE.md`; both
change too frequently for a concise orientation document, and planned work
belongs in issues or a dedicated roadmap.

Consequence: feature work may require two short documentation updates for two
different reasons—`ARCHITECTURE.md` when the current system map changes, and the
matching `history/` file when a behavioral decision or constraint changes.

## 2026-12-27 — Generic root-cause resolution is a permanent rule

**Decision:** the user made it a permanent requirement for all development:
fix confirmed system defects and capability gaps before repairing individual
AI outputs. `AGENTS.md` holds the full rule, because it owns mandatory working
rules and is loaded in every session. `PROJECT_MEMORY.md` holds a short pointer.

**Why:** in the 2026-12-27 visual review work, most unresolved 3D shots shared
one cause in the camera code, while their plans were valid. Repairing each
shot's plan would have hidden that defect and left it for the next story.

It extends the earlier requirement for generic, reusable, metadata-driven and
story-independent solutions, which stays in force.

Rejected: writing the full rule in both files. Two copies drift apart, which
the entry above already rules out.

## 2027-01-01 — Condense the two documents read in every session

**Decision:** `PROJECT_MEMORY.md` and `ARCHITECTURE.md` were shortened at the
user's request. Together they were 85 KB and were read again and again, which
filled long sessions.

Removed: text repeated from `AGENTS.md`, closed PoC and validation reports,
export paths, the older change log, and step-by-step behavior that code and
`history/` own. Kept: decisions in force, superseded rules that could return by
mistake, known limits, open defects, and file ownership.

The full earlier text is `git show c042cd2:PROJECT_MEMORY.md` and
`git show c042cd2:ARCHITECTURE.md`. Rejected: an archive copy in `history/`,
because git already holds it and searches would return both copies.

Consequence: `PROJECT_MEMORY.md` keeps only the latest decisions in its change
log. Move a closed result to its history file instead of adding a section.

## 2027-01-02 — Size limits for the two documents

**Decision:** `PROJECT_MEMORY.md` may have 16,000 bytes and `ARCHITECTURE.md`
40,000. The local pre-commit hook runs `scripts/check-doc-size.sh`, which checks
the staged version. `AGENTS.md` holds the writing rules.

**Why:** the files grew because each session added a section and none removed
one. A written rule alone did not stop that. The limits leave some room above the
sizes after the 2027-01-01 condensing (13 KB and 35 KB).

Large history files are searched by heading and read in part. All entries that
match the task must still be read.

Consequence: the hook itself is in `.git/hooks` and is not in the repository. A
new clone needs a `pre-commit` hook that calls the script.
