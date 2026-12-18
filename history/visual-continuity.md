# Visual continuity

Covers: `scripts/visual_continuity.py`, `scripts/test_visual_continuity.py`,
`scripts/continuity-job.ts`, `lib/visual-continuity*.ts`,
`components/VisualContinuity.tsx`, `app/api/visual-continuity/**`,
`.github/workflows/continuity-job.yml`, and the continuity schema migration.

## 2026-12-17 — Movie Recap only

Recap V2 was removed, so settings and runs belong to Movie Recap projects alone.
Entries below that mention V2 are superseded on that point.

## 2026-12-13 — Phase 1A runs locally on the finished MP4

**Decision:** Decode the final video once with PyAV and use presentation timestamps
for half-open continuity segments. Preserve a delayed video start on the exported
timeline. Run PySceneDetect's adaptive detector on every decoded frame and use
short, 8 Hz windows to look for a progressive blend of different views. Verify
candidate pairs with ORB and RANSAC, requiring matches to cover an area of the
frame so a face, caption or logo alone cannot establish continuity.

**Why:** A finished render contains the timing, crop, overlays and transitions
the viewer sees. Adaptive detection alone missed real dissolves and split a
same-view crop jump in the test footage. Adjacent-frame similarity alone can
bridge a dissolve because consecutive frames share much of the blend. Combining
those signals keeps the worker CPU-only and gives the JSON report a reason for
each proposed boundary or join.

**Rejected:** Source scene lists and clip plans require upstream inputs and
describe a different timeline. Whole-frame similarity alone was sensitive to
crop and overlays. Weak blend matches split views during movement in development
spot checks. Overlapping blend candidates sometimes reported one dissolve twice,
so the prototype retains the strongest nearby candidate.

**Consequences:** A visually invisible splice may leave a single uninterrupted
segment. ORB has less evidence in low-texture, occluded or motion-blurred
footage. The prototype can split a moving view or miss a weak dissolve. A
warning duration is supplied per run for testing. Without it the report contains
segments and transition evidence and has an empty warning list.

Phase 1B was subsequently approved on 2026-12-13.

## 2026-12-13 — Show the local report summary in the terminal

Use the same report to print a human-readable summary to stderr and preserve
stdout for JSON. This lets the caller redirect stdout to a file and still see
the warning table. Display both warning counts and the active test duration so
an omitted threshold is distinguishable from a scan with zero qualifying views.


## 2026-12-13 — Independent jobs and exact export reports

The approved Phase 1B adds project-owned settings and analysis runs, independent
of render statuses. One shared Review component serves V1/V2 full and episode
exports. Reports bind to UUID-bearing R2 object keys and the player URL must
match the current object. Retry creates a separate run, preventing an older
worker from overwriting a newer attempt. A partial unique index claims active
work atomically. The default warning duration is 4.5 seconds and auto analysis
defaults off. Preferences apply to full and episode exports in the project.

Actions uses a dedicated workflow and local development uses a detached Node
worker. Downloads report a percentage and scanning uses an indeterminate state
with a heartbeat because the existing analyzer provides completion output.
After 20 minutes without heartbeat, the UI offers retry. The original detector
and its CLI remain unchanged. Reports stay in JSONB under parent-owned RLS.

## 2026-12-13 — Horizontal warning list

Display warnings in a horizontally scrollable row of seekable cards. Long
reports stay compact while each card retains its timestamps and duration.

## 2026-12-13 — Organize the Review analysis panel

Group the analysis action and settings above a distinct report summary. The
previous full-width duration input and scattered report text obscured the
relationship between settings, results, and seekable warnings. Warning cards
remain horizontally scrollable.

## 2026-12-13 — Download the completed report from Review

Download the complete analyzer JSON already loaded for the displayed run.
This preserves the analyzer schema, including all segments and transition
evidence. A summary-only export would discard evidence that the panel does not
display, and a second API request could retrieve a different run after a retry.
The filename includes the run ID so repeated analyses produce distinct files.

## 2026-12-13 — Local analysis with GitHub recap jobs

Development uses the detached local analyzer by default even when narration and
render run on GitHub. The two jobs can be deployed independently. Inheriting the
recap setting in development made localhost analysis fail with 404 while only
the recap workflow was registered. Production keeps the recap runner as its
default, and an explicit continuity runner can override either default.

## 2026-12-13 — Sort and filter warnings by severity

Review displays High at 8 seconds and above, Medium from 6 to under 8 seconds,
and Low from 4.5 to under 6 seconds. Runs with a lower custom warning threshold
can contain shorter entries in JSON, but Review omits them from its cards and
warning count. A higher run threshold can exclude some severity bands.

Warnings default to longest first, with earliest timestamp breaking ties.
Review can switch to chronological order or filter to one severity. A card
still seeks the exact start timestamp of its warning. The filter and sort
operate on the report already loaded for the displayed export.

The warning sort and severity choices live in one Sort & filter menu. A single
trigger keeps the warning cards close to the heading on narrow screens. The
active severity also appears on the trigger while a filter is applied.

## 2026-12-18 — Development-only panel

**Decision, by the user:** the Review Visual Continuity panel only mounts in
development. The production player remains present and the independent
Advance render continuity pipeline is unaffected.

The development panel is a sibling of the video card, alongside Freeze Frame
Lab. Warning clicks still seek the active full or episode player via its ref.
