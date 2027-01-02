# AI Storybook architecture

This is the concise, current map of the application. It explains **where**
features live and **how** data moves. Read the matching `history/` record before
changing a feature; history explains **why** its behavior was chosen.

## Product model

One user owns many stories. A story holds shared settings and exactly one working
`chapters` row (hidden in the UI; it stores the script, assets and storyboard).
Each story follows this flow:

```text
Tiptap screenplay
  -> AI asset extraction
  -> chapter characters / locations / props
  -> AI storyboard generation
  -> scenes
  -> numbered shots with image + video prompts and continuity metadata
  -> second AI pass maps Voice Over blocks across shot ranges
```

The story's visual style and region (English, Myanmar, or historically grounded,
iconographically recognizable Buddha-era) guide AI generation. The literal style text is composed with an
asset or shot prompt at copy time, keeping stored generated text reusable when
the style changes. A story-wide motion style (Natural, Sacred Cinematic)
does the same for movement: each shot is tagged with a motion mode and the
matching predefined motion paragraph is appended at copy time. A story-wide
format (Cinematic, Cozy POV ASMR) changes what the storyboard pass produces:
the ASMR format appends first-person hands/process/pacing rules to the same
prompt and adds a per-shot sound prompt. Aspect ratio
is set at story level (`chapters.aspect_ratio` still overrides it but has no UI).

## Repository map

```text
app/
  api/                         Next Route Handlers; browser data boundary
    auth/                      Email/password session operations
    admin/users/               Admin-only: list/create accounts, set feature flags, delete
    (story)/stories/           Story list, detail, trash, chapters (URL: /api/stories)
    (story)/stories/:id/export  One story as a portable JSON bundle
    (story)/stories/import      Rebuilds a bundle as a new story owned by the caller
    chapters/                  Script persistence, extraction, sync, storyboard
    chapters/:id/images/       List + record uploaded renders; /presign mints R2 PUT URLs
    chapter-images/:id         Delete one uploaded render (row + R2 object)
    chapter-assets/            Edit, delete, regenerate, add image
    chapter-asset-images/      Edit/delete chapter location images
    shots/                     Store/clear user prompt overrides
    voice-overs/               Edit narration text overrides and shot ranges
    (movie-recap)/movie-recaps/ Recap CRUD, source/logo upload, episodes, default and episode render
    (dhamma-video)/dhamma-video/worker/ Terminal CLI status, sign-in and provider settings (path kept from the retired Dhamma Video)
    3d-blocking/                Project CRUD, admin-gated Codex CLI character extraction and semantic shot planning
    visual-continuity/         Production project CRUD, generic 3D jobs and private reference uploads
    labs/voice/                Authenticated proxy to the VoxCPM2 lab worker
    (app)/                       Shared layout.tsx keeps Sidebar, mobile nav, and the Codex CLI panel
                               mounted across client-side navigation
    (story)/
      stories/                 Story list; /stories/:id redirects to (workspace)/script|assets|storyboard|images
    (movie-recap)/
      movie-recap/             Recap project list + five-step editor (URL: /movie-recap)
    account/                   Email display and password change
    tools/                     Grid of secondary tools; legacy visual-continuity URLs redirect to the Lab
    visual-continuity/         Buddha Stories list, /new create page and /:id generic 3D production editor
    admin/                     User manager: accounts and per-user feature access
    no-access/                 Shown when a feature is not enabled for the account
    labs/voice/                Burmese narration test bench: project list + per-project line editor
    labs/visual-continuity/    Experimental Palace template and comparison controls using separate Lab records
    settings/                  Read-only styles and system prompts
  sign-in/, sign-up/           Supabase Auth UI (standalone Frame, no sidebar, no session yet)

components/
  Frame.tsx                    Standalone page shell for sign-in/sign-up only (no Sidebar)
  Sidebar.tsx                  Persistent left nav: Movie Recap, Stories, Buddha Stories, Tools (`/tools`: Voices, Video Cutter via `components/other-tools.ts`; admins only), Users (`/admin`).
                               Collapsible rail from md up; off-canvas Drawer below md
  MobileNav.tsx                Mobile drawer open state + the md:hidden hamburger button
                               (rendered by TopBar and ChapterHeader)
  StoryChapterProvider.tsx     Resolves (or creates) the story's one chapter for workspace pages
  ScriptEditor.tsx             Tiptap screenplay editor and import UI
  StoryTransfer.tsx            Export-story menu item and import-file button
  ChapterHeader.tsx            Story title, workflow tabs, Story options
  StoryControlsMenu.tsx        Story style, motion style, region, aspect, export, delete
  dhamma-video/                Shared Terminal CLI panel (folder name kept from the retired Dhamma Video)
  ui/                          Shared GeckoUI-backed presentation primitives

lib/
  spoosh.ts                    Typed client API schema and plugins
  openai.ts                    OpenAI client and structured generation calls
  prompts/                     Asset, regeneration, and storyboard instructions
  constants/                   Styles, motion styles, story formats, system presets, regions, aspect ratios
  prompt-copy.ts               Final copied-prompt composition
  storyboard-inputs.ts         Chapter -> storyboard-pass inputs (Generate route)
  dhamma-codex.ts               Server-side connection to the shared Terminal CLI worker (Buddha Story Studio and 3D blocking)
  story-transfer.ts            Story bundle build/parse/import (cross-account transfer)
  tiptap-text.ts               Tiptap JSON -> role-tagged AI input
  tiptap/                      Custom screenplay nodes and text importer
  api/                         API types, row mappers, matching, auth guards
  supabase/                    Session-bound route/server/middleware clients

supabase/migrations/           Ordered, authoritative database schema history
scripts/visual_continuity.py   CPU detection core with local JSON and terminal reports
scripts/continuity-job.ts      Independent final-MP4 worker, dispatched locally or by continuity-job.yml
components/VisualContinuity.tsx Full and episode reports and playback seeking
lib/modal-account.ts           Picks each worker URL by MODAL_ACCOUNT
workers/voice-lab/             Optional Python VoxCPM2 inference service for lab tests
workers/funasr/                FunASR Paraformer-zh speech worker (Chinese, character stamps)
workers/whisper-mm/            Whisper large-v3 speech worker (Burmese; auto language for Movie Recap "Other")
history/                       Feature decisions and rejected alternatives
demo/                          Static visual references; not part of the app
experiments/visual-continuity/  Three.js blocking PoC; location registry, character reference prompts, shot planner, camera geometry, Google Flow prompts and standalone Vite entry
proxy.ts                       Session refresh and page-route auth redirects
```

## Runtime boundaries

### Deployment

Production deploys on Vercel from `main`. There is no CI deploy workflow.
`RECAP_JOB_RUNNER=github` sends recap script and render jobs to Actions
(`.github/workflows/recap-job.yml`).
Migrations are not part of deploy.

### Browser to API

All React client reads and writes go through the typed Spoosh client in
`lib/spoosh.ts`. It registers cache, invalidation, and optimistic-update
plugins. Components must not call `fetch`, Axios, Supabase, React Query, or SWR
directly.

Spoosh auto-invalidation follows the mutated URL's first segment. Mutations
whose result is embedded under another endpoint must explicitly invalidate that
parent cache—for example, a chapter mutation may also need to invalidate
`stories/:id` because that response embeds `chapters[]`.

### API to database

Route handlers use `supabaseRoute()`, an anon-key client bound to the request's
session cookies. Postgres RLS is the authorization boundary; handlers do not
repeat story-owner checks in application code. Missing or inaccessible owned
rows therefore generally surface as not found or database errors.

`proxy.ts` refreshes the Supabase session on every request. Signed-out page
requests redirect to `/sign-in`; `/api/*` remains reachable so handlers can
return normal API authentication errors.
The root page sends signed-in users to their first enabled feature (or Admin
when they have no feature), and sign-in returns there after authentication.

### Feature access

Stories, Movie Recap, and Voice Lab are granted per user. The flags live on
`profiles` (one row per auth user, created by trigger) and are enforced by the
`has_feature()` SQL function, applied as a restrictive policy on every gated
table — `movie_recap_projects` and `stories` with each story-scoped child.
`requireFeature()` in `lib/api/auth-guard.ts` adds a 403 that names the feature,
and is the only boundary for Voice Lab, which owns no table. A
`layout.tsx` per feature route group redirects to `/no-access`, and the sidebar
lists only the features the account has.

The admin routes under `app/api/admin/` are the one place that touches other
users' rows: they use `supabaseAdmin()` and are gated by `requireAdmin()` in
application code, against `profiles.is_admin` — with the `ADMIN_EMAILS` env
allowlist kept as break-glass, so the last admin cannot be locked out. Nothing
is granted by default, including to accounts that predate the feature — see
`history/admin-users.md`.

### API to AI

`lib/openai.ts` calls `gpt-6-luna` through Chat Completions with strict JSON
schemas. The operations are:

- `extractAssets()` — characters, locations, and story-relevant props.
- `regenerateAssetPrompt()` — one existing chapter asset.
- `generateStoryboard()` — the chapter site map, then scenes and shots, from script plus known assets.
  The story format picks the schema: only `cozy-asmr` adds `soundPrompt`.
- `regenerateSceneShots()` — replacement shots for one existing scene.
- `assignVoiceOvers()` — ordered, non-overlapping narration ranges over finalized shots.

The storyboard and asset-extraction passes are each split into a message
builder (`storyboardMessages()`, `extractAssetsMessages()`) and a call
(`runStoryboardPass()`, `runExtractAssetsPass()`); both system prompts are
built as ordered labeled blocks (`lib/prompts/parts.ts`).

Tiptap JSON is flattened by `tiptapToText()` into tagged lines such as
`[SCENE]`, `[ACTION]`, and `[DIALOG]`, so models receive explicit screenplay
roles rather than inferring them from formatting.

Extracted asset names stay verbatim from the script because synchronization and
storyboard references are name-based. A recognized real, historical, or
religious character may carry a separate English `KNOWN IDENTITY` line inside
its visual prompt to improve image-model recognition without changing that key.

## Visual continuity analysis (Movie Recap)

Review wraps its players in `components/VisualContinuity.tsx`.
`/api/visual-continuity/:variant/:id` resolves the current MP4 through RLS.
`continuity_settings` holds default-off automatic analysis and the warning
duration; `continuity_runs` holds status and JSON reports keyed to the exact R2
object. `scripts/continuity-job.ts` runs `scripts/visual_continuity.py` locally or
through `continuity-job.yml`. Retries create new runs. See
`history/visual-continuity.md`.

## Buddha Story Studio

- UI: `/visual-continuity/:id`, `components/visual-continuity/ProductionEditor.tsx` (Script tab: `NarrativeEditor.tsx`)
- API: `/api/visual-continuity/production`, a revisioned action route
- State: `visual_continuity_projects.state.production` (version 2); private JPEGs in the owner-scoped `studio-references` bucket, viewed via signed URLs
- AI: the shared Terminal CLI worker extracts assets, builds 3D locations from the script or from photos, and plans scenes and shots
- Engine: `lib/production-3d/`, deterministic, in the browser

Current decisions and limits are in `PROJECT_MEMORY.md`. Engine files:

| File | Responsibility |
|---|---|
| `geometry.js` | Primitives used for staging and the usual camera choice |
| `natural-geometry.js`, `built-geometry.js`, `object-shapes.js`, `period-shapes.js`, `form-tools.js`, `display-part.js` | Recognizable shapes for display and the wider camera search |
| `part-names.js` | Classifies objects by meaning |
| `camera-intent.js`, `camera-frame.js` | Camera from `Shot.camera` wishes; shared camera geometry |
| `visibility.js` | Object-ID depth pass: visible regions, crop edges, walkable faces |
| `spatial-relationships.js` | Physical contacts, nearest landmark, stair directions |
| `prompts.js`, `environment.js`, `semantic-colors.ts` | Flow prompt, setting text, marker colors and legend |
| `space-designer.mjs`, `space-analyzer.mjs` | Request for a 3D place from the script, or from master images |
| `period-guide.js` | Background knowledge per period for the 3D designer, the scene planner and the image prompts; text for `Scene.life` |
| `period-places.js` | Cities, sites and countries of the Buddha's time, found by name in Pali, English or Burmese |
| `ground.js` | Ground under the whole place, around lower water and valleys; the land scenery may stand on |
| `backdrop.js` | Repeated scenery past the parts of a designed place: layout, drawing and camera check |
| `place-views.js` | Views around a place and the prompt that turns a 3D view into its photo |
| `look-around.js` | The place in a window that the mouse turns, moves and zooms (`PlaceViewer.tsx`) |
| `design-sheet.js` | Location sheet prompt (building elements or swatches) and recorded surface materials |
| `prop-associations.ts` | Carries material and object images to a new location version |
| `render.js` | Rendering, measured marker colors, `createShotPainter` |
| `review-issues.ts`, `acceptance.ts` | Review cards; "Accept as is" in `shot.accepted` |
| `observe.ts`, `diagnose.ts`, `invariants.ts` | Draw frames and find the cause of a problem |
| `repair.ts`, `apply-repair.ts` | Ask for, judge, re-check and save a repair |
| `director-skills/` | Skill texts added to the director request |

Thumbnails (`ShotThumbnail.tsx`) and diagnosis (`ShotDiagnosis.tsx`,
`RepairReview.tsx`) each run in their own Web Worker: `thumbnail-client.ts`,
`thumbnail-queue.ts`, `thumbnail.worker.ts`, `thumbnail-draw.ts`, and
`diagnosis-client.ts`, `diagnosis.worker.ts`. Each thumbnail also gives the shot's
review status. The `repair` action only passes the request to the worker;
`apply-repair` checks the changes again before saving.

Prior Palace, Forest and Studio v1 state stays available through the legacy
editor. Project lists support confirmed permanent deletion, which also removes
the project's private reference files.

## Main feature flows

### Video sources

A vertical tab on the right edge of every `(app)` page (accounts with `movie_recap`) opens a
dialog of saved source video links: `components/RecapSources.tsx`,
`app/api/(movie-recap)/recap-sources/`, `lib/recap-sources.ts`, table
`recap_sources` (per user). See `history/recap-sources.md`.

### Movie Recap

- UI: `app/(app)/(movie-recap)/movie-recap/` and `components/movie-recap/`
- API: `app/api/(movie-recap)/movie-recaps/`
- Storage: Cloudflare R2 (multipart source upload, presigned logo PUT)
- Decisions: `history/movie-recap.md`, which is very large; search it by topic

Wizard: Add Source → Transcript → Narrative Script → Customize Video → Review.
The step and sub-tab are nuqs query state (`?step=`, `?tab=`); the row stores
`current_step` and the furthest `max_step`. Project name, output language and
voice are in Customize Video.

**Source.** Uploads go straight to R2 in resumable parts. Replace video keeps the
transcript, script, narration and Customize settings, and clears the crop, render
artifacts, browser render history and cover. Duplicate copies source and
Transcript data only.

**Transcript.** The Burmese story is always typed or pasted by the user.
`transcript_mode` is Recap Video, Dialog Video, or Raw Video to Recap; the last
calls `POST movie-recaps/:id/transcript` (`lib/movie-recap-transcript.ts`,
`lib/movie-recap-scenes.ts`) for timestamped dialogue plus `[Scene]` lines, then
works story-first through copied prompts (`transcript_script`). The AI Burmese
retelling (`storyOnly`) is parked.

**Script run** (`lib/movie-recap-script.ts`, `POST movie-recaps/:id/script`).
- Each timestamped story block becomes one beat (`lib/movie-recap-manual-script.ts`). The source is only read for letterbox bars; there is no scene detection, vision pass or spare-footage planning.
- Beats are spoken through `lib/tts/`, cached by content, and joined into `narration.wav`. Narration is the master timeline at a fixed 1.0x rate; source length never changes it, and video speed is in neither audio cache key.
- Re Build this beat (`script/beat`) and Re Build N beats (`script/beats/rebuild`, batches of 4) re-speak only those beats and do not touch the master. The render builds it from cached clips, and reuses a cached master only when every beat's text matches. Rebuild clicks queue and run one at a time.
- Previews come from `script/beat/preview`. Only Resync with Main Script replaces beats from the story; `script/clear` deletes them and their audio.
- Rebuild Scene Timing Plan returns the shared trim/freeze plan from saved beats, without TTS or text changes.

**Render** (`lib/movie-recap-render.ts`, planner `lib/movie-recap-scene-plan.ts`).
- Default timing keeps 3 source seconds and skips 1, at a 0.75x baseline: slower for shortages, up to 1.1x for surplus. Advance timing adds up to 3 seconds of freeze with slow zoom in eligible shot tails, within the same frame budget; its detection report is cached in R2 and its freeze report is linked from Review.
- Source audio is muted. Mirroring and held-frame motion are per clip; captions, blur and logo are overlaid after concatenation, so they are never mirrored. Every shot gets `MOVIE_RECAP_LOOK` (`lib/movie-recap-transform.ts`), with no toggle.
- A render stores the combined MP4, the footage-only MP4 and the narration WAV. Downloads check RLS, then return short-lived R2 URLs. The per-shot log stays in localStorage (`lib/movie-recap-render-history.ts`).
- `render_script` and `render_analysis_key` let Review edit lines and re-render with `reuse`, skipping detection. Only the text is patchable.
- A mock render skips TTS and is silent. Render Silent Timing Test runs the full source at the fixed cadence, without the script, and replaces the preview output.

**Jobs.** With `RECAP_JOB_RUNNER=github`, script and render routes claim the row
and dispatch `recap-job.yml` (`lib/recap-job-dispatch.ts` → `scripts/recap-job.ts`).
The wizard polls `GET movie-recaps/:id/progress` either way.

**Episodes** (`movie_recap_episodes`, `lib/movie-recap-episode.ts`; `?mode=`,
`?episode=`). A named beat range with its own script and one output video. It uses
the same script routes with `episodeId` and never touches the Normal script. Runs
borrow the project's `script_*` / `render_*` columns as claim and progress, then
restore them. Customize is shared; Mock Preview is Default only.

**Logo.** A per-user template (logo and optional watermark text, saved at once) or
a one-off project logo; placement and opacity are project settings.

**Publishing.** Admins can schedule the full render as a Facebook Reel
(`lib/facebook.ts`, `lib/movie-recap-social.ts`, `movie_recap_social_posts`), per
project or episode. Move to TikTok copies the final MP4s and cover to a second R2
account (`R2_ARCHIVE_*`), then deletes the whole project; moved videos are
`archive_videos` rows at `/movie-recap?tab=archive` (`lib/movie-recap-archive.ts`).

**Freeze Frame Lab** (`lib/freeze-frame-lab.ts`, development Review only) builds
isolated A/B previews of up to 30 seconds from cached audio, without AI calls.

### Video Cutter

`/video-cutter`, `components/video-cutter/VideoCutterEditor.tsx`, API
`app/api/(cutter)/cutter-projects/`, table `cutter_projects`, R2
`video-cutter/<id>/`. One range per project is cut losslessly by
`lib/video-cutter-render.ts`; optional text re-encodes it. Projects can also live
on this Mac: `npm run cutter:worker` (`scripts/local-cutter-worker.ts`,
`127.0.0.1:4318`) serves the same paths from `~/.ai-storybook/video-cutter/`,
reached through `lib/spoosh-local-cutter.ts` and `local-` project ids. See
`history/video-cutter.md`.

### Burmese Voice Lab

- UI: `app/(app)/labs/voice/` (project list, `[id]` editor) and `components/voice-lab/VoiceLabEditor.tsx`
- API proxy: `app/api/labs/voice/`
- Worker: `workers/voice-lab/` (deployed to Modal scale-to-zero GPU via `modal_app.py`)

The lab is organised in projects (`voice_lab_projects`: name and chosen voice),
each holding a saved list of Burmese lines (`voice_lab_items.project_id`):
Import splits pasted text into one editable row per line. Generate renders the
unfinished lines with the chosen voice through the TTS layer (`lib/tts/`). Azure
voices are rendered by the route; VoxCPM2 lines go to the worker as one job that
uploads each WAV to R2 via presigned URLs and reports back to
`app/api/labs/voice/callback`. The page polls the rows. `TTS_AZURE_KEY` and
`VOICE_LAB_WORKER_URL` stay server-only; `VOICE_LAB_WORKER_TOKEN` also
authenticates the callback. See `history/voice-lab.md`.
If job acceptance times out during a Modal cold start, rows remain processing;
polling recovers completed WAVs from R2 or eventually marks stale rows failed.

The VoxCPM2 profiles (`ပညာရှိအဘိုး`, Grandpa, `ဓမ္မသံ ၁`, `ဓမ္မသံ ၃`) use fixed
16 kHz reference WAVs bundled into the worker runtime. The server sends a
reference ID and exact transcript; the worker maps that ID to its local WAV
path and passes only the requested narration text to VoxCPM2.

### Text to speech

- Contract and voice catalog: `lib/tts/types.ts`, `lib/tts/voices.ts`
- Voice previews: Azure MP3s in `public/movie-recap/voices/` (generated from the
  catalog); every other voice's sample is generated once by `app/api/voices/preview/`
  and kept in R2 (`voice-previews/`)
- Providers: `lib/tts/providers/azure.ts`, `lib/tts/providers/voxcpm.ts`
- Entry point: `lib/tts/synthesize.ts`

One catalog holds every voice; each entry names its provider and carries that
provider's own parameters (Azure voice name and SSML prosody, or VoxCPM2 style
prompt and seed). `synthesize()` picks the provider off the voice, so callers —
the lab route and the render pipeline — never name a service. A voice's `id` is
what the database stores, so moving a voice between providers is a code edit.
`VOICES` is the one list: Voice Lab and Movie Recap offer exactly the same voices
through the shared `components/voice/VoicePicker.tsx`.

### Script

- UI: `app/(app)/(story)/stories/[id]/(workspace)/script/page.tsx`
- Editor: `components/ScriptEditor.tsx`
- Nodes/import: `lib/tiptap/screenplay-nodes.ts`, `screenplay-parser.ts`
- Persistence: `PATCH /api/chapters/:id`

The editor stores its complete Tiptap document as `chapters.script` JSONB.
Changes are saved through Spoosh as the document changes.
Voice Over is an anonymous block flattened as `[VOICE_OVER]`; explicit import
labels include `Voice Over:`, `Voiceover:`, `VO:`, and `Narration:`.

### Asset extraction and sync

- Prompt rules: `lib/prompts/extract-assets.ts`, `lib/prompts/shared.ts`
- Full rebuild: `POST /api/chapters/:id/analyze`
- Incremental update: `POST /api/chapters/:id/sync`
- Per-card regeneration: `POST /api/chapter-assets/:id/regenerate`
- UI: `app/(app)/(story)/stories/[id]/(workspace)/assets/page.tsx`

Character cards allow chapter-local edits to their short `meta` information and
detailed `real_prompt` through a dialog opened from the card header. Names remain
extraction-owned so Re-Sync and storyboard asset references keep matching.

Re-analyze deletes and recreates all chapter assets. Re-Sync preserves current
rows and prompts, inserts newly found assets, marks missing assets `stale`, and
revives stale rows when their exact entity returns. Existing non-stale names
are supplied to extraction to keep names stable.

Every extracted asset starts as `new`. There is no story-wide asset store:
each chapter's assets stand alone (the Asset Bible was removed — see
`history/asset-bible-removal.md`).

Extraction fills a `storyAnalysis` (scene → place map, place groupings,
character arcs) before any asset; it is logged, not stored. A character whose
appearance changes lastingly gets `looks` (jsonb on `chapter_assets`): IDENTITY LOCK in `real_prompt` holds the shared traits, each
look its own appearance and wardrobe and its own sheet copy
(`lib/character-looks.ts`). Storyboard shots pick a look in
`assets_used[].look`; uploaded renders carry `chapter_images.look_key`.
A recurring nameless collective (devas, hell beings) is one `character` row with
`is_group`; it copies with the group sheet preset instead of the
single-person turnaround.

Locations use structured `STRUCTURE SHELL`, `FIXED LAYOUT`, optional `VIEWS`,
and `SPATIAL RULES`. One physical place is merged during extraction. Location
reference images are URL-only and chapter-scoped. Characters and props currently have no reference-image rows.

### Storyboard

- Prompt rules: `lib/prompts/storyboard.ts`, `lib/prompts/shared.ts`
- Generate: `POST /api/chapters/:id/storyboard/generate`
- Regenerate one scene: `POST /api/scenes/:id/regenerate`
- Read: `GET /api/chapters/:id/storyboard`
- Prompt edit/restore: `PATCH /api/shots/:id`
- UI: `app/(app)/(story)/stories/[id]/(workspace)/storyboard/page.tsx`

Generation sends the tagged script and all chapter asset prompts to the model,
then replaces the chapter's existing scenes and shots. The model first returns a
**site map** — which physical place each `[SCENE]` heading plays in, and how the
places connect (the layout anchor a move passes through, and its screen
direction across the cut) — and shoots the chapter against it. The map is stored
on `chapters.site_map` (`lib/site-map.ts` parses and renders it). Each place in
it lists camera stations (`reference` = the location reference image's own
position, plus any reverse or raised view the shots need); every shot names its
station in `assets_used[].station`, and the storyboard's Camera plates panel
copies and stores one empty plate per extra station (`chapter_images.station_key`). Every shot stores its
beat, duration, aspect, camera, framing scale, motion mode, image prompt, video
prompt, assets used, and start/end continuity state. Each scene also stores a `lighting` line
shared by its shots, composed into copied prompts rather than baked into them. Duration is clamped to 1–10 seconds. The
model's motion mode passes through `resolveMotionMode()` (`lib/motion.ts`),
which clamps it to a mode the story's motion style allows and reconciles it
with whether the video prompt quotes a spoken line.

User edits are stored in `prompt_override`, `video_prompt_override`, and
`sound_prompt_override`; the generated originals remain intact. Clearing an
override restores the original.

When the story's format is `cozy-asmr`, `lib/prompts/storyboard-asmr.ts` is
appended to the storyboard prompt (full and single-scene) and every shot also
gets a `sound_prompt` (foley plus ambience), shown and copied separately in the
Video tab. Cinematic stories get the unchanged prompt and no sound.

When the script contains Voice Over blocks, a second model call maps each block
to a contiguous start/end shot range after the visual shot list is finalized.
Ranges preserve script order and cannot overlap.

A single scene can also be re-shot in place. That call keeps the scene row and
every other scene, hands the model the neighbouring scenes' boundary continuity
states plus the chapter's stored site map (that pass emits no map of its own),
and then re-runs the narration pass over the whole chapter, because
narration ranges may start or end inside the replaced scene. `voice_over_segments` stores
the script snapshot and a nullable text override; narration is copied and
edited separately and is never injected into per-shot video prompts.

### Story transfer between accounts

- Bundle format + rebuild: `lib/story-transfer.ts`
- Export: `GET /api/stories/:id/export`
- Import: `POST /api/stories/import`
- UI: `components/StoryTransfer.tsx` (Story options menu, Stories header)

Export returns the story and every chapter (script, site map,
chapter assets, scenes, shots, Voice Over segments) as ordinary JSON, which the
browser saves as a `.storybook.json` file. Import parses a picked file, posts it
back, and inserts the whole tree as a new story owned by the signed-in user.
Database ids never travel: Voice Over ranges reference `{ sceneIndex, shotIndex }`, remapped during import. Uploaded
chapter images (R2 objects) are deliberately excluded — see
`history/story-transfer.md`.

### Prompt copying

Copied shot prompts are composed as shot text, then `[Style]`, then
`[Lighting]` (the scene's light), then `[Framing]` (the shot scale's optics line
from `lib/constants/shot-scales.ts`). Asset copies keep `[Style]` first, ahead of
the reference-sheet preset. Stored asset and shot prompts intentionally omit literal style tags. The client
uses `resolveStyleContext()` plus helpers in `lib/prompt-copy.ts` to assemble
the final clipboard text from:

```text
entity or shot prompt + system/reference preset + selected style text
```

A shot's video prompt copy additionally appends the motion paragraph for its
motion mode, resolved from the story's motion style. Motion text is never
stored on the shot, so changing the motion style re-renders every video prompt
without regenerating the storyboard.

Every style defines text for every region. Location plan copies omit visual
style because the plan is a schematic; location view copies choose interior or
exterior presets from `space_kind`.

## Data model

```text
auth.users
  -> profiles.id (1:1, per-user feature access)
  -> stories.owner_id
       -> chapters.story_id
            -> chapter_assets.chapter_id
                 -> chapter_asset_images.chapter_asset_id
            -> scenes.chapter_id
                 -> shots.scene_id
            -> voice_over_segments.chapter_id

auth.users
  -> blocking_projects.owner_id
  -> visual_continuity_projects.owner_id
  -> movie_recap_projects.owner_id
       -> movie_recap_episodes.project_id
       -> movie_recap_social_posts.project_id

voice_over_segments.start_shot_id / end_shot_id -> shots.id
```

| Table | Responsibility |
|---|---|
| `profiles` | Mirrored email, admin flag, and one feature-access boolean per gated feature |
| `stories` | Ownership, title, description, style slug, motion style slug, format, region, aspect, soft delete |
| `chapters` | Episode order, Tiptap script, workflow status, aspect override, storyboard site map |
| `chapter_assets` | Chapter-local extracted asset, prompt, looks, and stale state |
| `chapter_images` | Externally generated renders uploaded to R2, per chapter |
| `chapter_asset_images` | Chapter-scoped location reference image URLs |
| `scenes` | Ordered storyboard scenes and their lighting line |
| `shots` | Ordered prompts (image, video, optional sound), overrides, references, beat, framing scale, motion mode, and continuity state |
| `voice_over_segments` | Anonymous narration snapshots, overrides, and inclusive shot ranges |
| `visual_continuity_projects`, `blocking_projects` | Independent owner-scoped revisioned production and Lab JSON projects. Production uses additive `state.production` v2 for generic assets, reusable location versions, scenes and shots. Legacy Palace, Forest and Studio v1 keep their earlier state and editors. |
| `movie_recap_projects` | Recap source metadata, resumable upload state, configuration, and readiness |
| `movie_recap_episodes` | Named beat ranges with their own narration script, run status, and one rendered MP4 |
| `movie_recap_range_renders` | Legacy: rows from the removed beat-range render; nothing reads it |
| `movie_recap_social_posts` | Facebook Reels scheduled from the default render or an episode (`episode_id`): video id, caption, publish time, status |

All tables have RLS. Deleting a story cascades through its owned hierarchy;
normal story deletion is soft deletion through `stories.deleted_at`, while the
Trash screen can permanently delete it.

Visual styles, motion styles, shot-scale optics, and system presets are not
tables. Their sources of truth are `lib/constants/visual-styles.ts`,
`lib/constants/motion-styles.ts`, `lib/constants/shot-scales.ts`, and
`lib/constants/system-prompts.ts`.

## Operations and current limits

- `npm run dev` starts Next.js and the loopback Terminal CLI worker (`scripts/dev.mjs`, `scripts/dhamma-codex-worker.mts`), shared by Buddha Story Studio and 3D blocking for admins with Buddha Stories access. It runs up to two location analyses at once and every other job alone. Provider, model and effort are in the single-row `terminal_cli_settings` (service role only). The panel can start native Codex sign-in.
- Admins create and delete accounts and grant features at `/admin`. Deleting an account removes its R2 objects first.
- Intentional limits: no OAuth, magic link, password reset, database style editor, or character/prop reference images in Stories. The UI is dark only. `demo/` is reference-only.

## Decision-history index

| Feature | Decision record |
|---|---|
| Terminal CLI worker and panel (and the retired Dhamma Video) | `history/dhamma-video.md` |
| Asset extraction, sync, props, location merging | `history/asset-extraction.md` |
| Character looks (per-stage sheets) | `history/character-looks.md` |
| Camera stations and plates | `history/camera-stations.md` |
| Prompt-hint tooltip behavior | `history/prompt-hint-tooltip.md` |
| Visual styles and regional text | `history/visual-styles.md` |
| Story regions and cultural/historical adaptation | `history/regions.md` |
| Voice Over blocks, mapping, and range editing | `history/voice-over.md` |
| Motion styles and per-shot motion modes | `history/motion-styles.md` |
| Story formats (Cozy POV ASMR) and sound prompts | `history/story-formats.md` |
| Per-scene storyboard regeneration | `history/storyboard-scene-regeneration.md` |
| Chapter site map fed into shot generation | `history/storyboard-site-map.md` |
| Copied-prompt order, style position, scene lighting | `history/shot-prompt-composition.md` |
| Shot prompts holding the location reference | `history/shot-location-consistency.md` |
| Chapter image gallery and R2 uploads | `history/chapter-images.md` |
| Movie Recap phase-one projects and uploads | `history/movie-recap.md` |
| Standalone post-render continuity analysis | `history/visual-continuity.md` |
| Removed Recap V2 and V3 | `history/recap-v3.md`, `history/recap-v2.md` |
| Retired Translate, Splitter, and Transcript tools | `history/translate.md`, `history/splitter.md`, `history/transcript.md` |
| Per-user feature access and the admin user manager | `history/admin-users.md` |
| Story export/import bundle format | `history/story-transfer.md` |
| Burmese self-hosted narration experiments | `history/voice-lab.md` |
| Light/dark theming and color tokens | `history/theming.md` |
| Documentation ownership and maintenance | `history/project-documentation.md` |

## Maintenance rule

Update this map when a feature's main files, a data flow, a table relationship or
the product surface changes. Name files and boundaries here; keep behavior details
in code and reasoning in `history/`. The longer version before 2027-01-01 is
`git show c042cd2:ARCHITECTURE.md`.
