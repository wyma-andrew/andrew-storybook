# Dhamma Video

Covers: `app/(app)/(dhamma-video)/**`, `app/api/(dhamma-video)/**`,
`components/dhamma-video/**`, `lib/dhamma-video*.ts`, `lib/dhamma-codex.ts`,
`scripts/dhamma-codex-worker.mts`, and the Dhamma Video sidebar entry.

## 2026-12-18 — Copy scene prompts for external image generation

Copy prompt uses the same composition as Generate image, including the pending
prompt edits, selected style, and 16:9 framing. A copied prompt can be used
with an external generator and the result added through Choose image.

## 2026-12-18 — Generate scene images through Codex

Generate image sends the scene prompt and selected style to the signed-in
worker. Codex's built-in tool returns a PNG, which the browser prepares for the
video timeline. The worker reads artifacts from its own Codex job directory
and handles one job at a time. Direct Image API calls were removed because
image generation uses the worker's ChatGPT login. Admins with the Movie Recap
grant can generate images, and manual image replacement works without a worker.

## 2026-12-18 — Clean up duplicate caption timestamps

Import and paste remove empty timestamp rows and blank separators from timed
transcripts so copied YouTube captions are easier to review. A standalone
timestamp above its own passage still carries timing. Plain transcripts keep
their paragraph breaks, and timestamped caption cues remain source context.

## 2026-12-18 — Import downloaded transcripts

The editor shares Movie Recap's .txt picker and reads the file in the browser.
The import fills the editable transcript field and keeps the supplied timestamps
and plain text. Movie Recap's timestamp-only filter would discard valid Dhamma
transcripts, so the Dhamma import applies the same text limit as manual entry.

## 2026-12-18 — Use the Recap-style source picker

The source step follows Movie Recap's drop area, playable source preview, and
file details. Dhamma still uses the selected file locally because playback
and export run in the browser. Transcript editing spans the workspace width
and keeps twelve rows visible. The visual preview appears with the plan, when
there are scenes to show.

## 2026-12-18 — Keep the CLI controls inside the app frame

The launcher and open surface use the rounded app frame as their positioning
boundary. The shared component keeps its status and logs while the closed
surface leaves the DOM. The viewport-fixed drawer left a visible strip when
its inset shifted the translated closed panel back above the viewport edge.

## 2026-12-18 — Add Connect to the CLI panel

Connect reuses the worker's active ChatGPT login or starts the standard Codex
browser sign-in on the worker computer. A pending attempt is associated with
the initiating browser session. The panel only offers Connect because the
worker's login is shared with the operator's other Codex sessions.

## 2026-12-18 — Run the visual plan through a signed-in Codex CLI

The shared app layout keeps the worker status and plan log panel mounted.
The worker handles one visual plan at a time using its ChatGPT login, the same
instructions and response schema as the API path, and an ephemeral Codex run.
The authenticated Next.js route holds the worker token and grants access to
admins with Movie Recap enabled because jobs use the worker machine's account.
A configured worker failure is reported so a job cannot silently switch billing
providers. Other accounts and unconfigured installs retain the API path.

A browser shell was ruled out because planning needs a single structured
operation. The first version left sign-in entirely to the worker operator.
The worker keeps the signed-in process off the Vercel route lifecycle.

## 2026-12-18 — Build the first complete visual workflow

The editor uses a local video file and a manually pasted transcript. It shares
the YouTube transcript site link with Movie Recap. The planning pass uses
source timestamps when present and estimates visual start times for plain
text. Each illustration uses an existing regional style preset and can be
regenerated or replaced. Editing a visual start time only changes the image
timeline.

The source remains in the browser so the first version needs no upload job or
project storage. The editor's state lasts for the open page. Generation uses
the existing Movie Recap grant because this release serves that workflow's
accounts. Export uses FFmpeg in the browser with audio stream copy and a
variable-frame-rate picture track. Encoding every frame of a still was ruled
out to keep long talks practical. An audio codec that cannot be muxed into
MP4 fails export because re-encoding the original audio would break the source
audio requirement.

## 2026-12-18 — Add the sidebar entry first

The first increment was a landing page at `/dhamma-video` in the shared signed-in shell. The placeholder was visible to signed-in users until generation moved it under the Movie Recap grant.

The planned workflow takes an uploaded sermon video and a manually pasted transcript. Reuse Movie Recap's YouTube transcript site shortcut. The pasted text guides image generation exclusively. Automatic transcription and narration rewriting were ruled out because the output keeps the complete source audio at its original timing. The generated visuals cover that timeline. Effects are deferred.

## 2026-12-19 — Share the Codex worker with 3D blocking

The 3D Visual Continuity tool uses the same signed-in worker and shared CLI panel. Its separate structured blocking job shares the existing single-job lock and admin access. The initial local mock fallback was later removed at the user’s request; see `history/3d-continuity-poc.md`. Dhamma Video retains its established provider selection.

## 2026-12-19 — Label the shared panel Codex CLI

The shared worker now serves multiple features, so use Codex CLI as the visible name. Existing worker configuration and route contracts are retained for compatibility with current installations.

## 2026-12-19 — Character asset extraction job

The 3D blocking workflow uses the shared Codex CLI worker for a structured character extraction pass before shot planning; both job types share its login and single-job lock. Extracted persistent character identities constrain the shot plan.

## 2026-12-22 — Terminal CLI with Codex or Claude Code

The user asked to run the shared worker through Claude Code as well as Codex and to rename the panel. Supersedes the "Label the shared panel Codex CLI" entry: the visible name is now Terminal CLI, and the status line names the active provider. The worker starts with `TERMINAL_CLI_PROVIDER=codex|claude` (default codex; `npm run dhamma:worker:claude`) and can switch at runtime from the panel. One provider is active at a time for every job, keeping one job lock and one billing source; a per-request provider choice was rejected for that reason. Route contracts, env names (`DHAMMA_CODEX_*`) and file names stay for existing installations.

Claude Code runs the same schemas and prompts in print mode with `--json-schema`, no built-in tools, no MCP or session persistence, and project-only settings in an empty temp directory so the operator's user hooks, plugins and reply-language preferences do not leak into job output. The Master Location image is sent as a base64 content block over stream-json input. Image generation stays Codex-only; a Claude worker answers 501 and the app says so instead of failing silently.

## 2026-12-22 — Typed commands in the Terminal CLI panel

The panel accepts a fixed command set: `help`, `status`, `connect`, `use claude`, `use codex`, `clear`. `use …` calls an admin-gated worker `/provider` endpoint, which refuses while a job or sign-in is running. A real shell from the browser was rejected: it would give any admin session code execution on the worker computer. A runtime switch lasts until the worker restarts, which reverts to `TERMINAL_CLI_PROVIDER`.

## 2026-12-22 — Generic Studio CLI log

Expose the shared panel's job-event logger to the generic Studio editor, matching existing blocking planners' start, result and failure reporting. The panel scrolls to the newest event.
