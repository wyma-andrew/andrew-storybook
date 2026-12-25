# Prompt Lab (Stories Lab) — retired

Covers: `lib/storyboard-inputs.ts`, `lib/prompts/parts.ts`, the message builder /
pass / parser functions in `lib/openai.ts`, the `*SystemPromptParts` builders and
`sceneScopePrompt` in `lib/prompts/`.

## 2026-12-26 — Stories Lab removed

**Decision, by the user:** remove Stories Lab completely: the sidebar row,
`/labs/prompt`, its API routes, `lib/prompt-lab*.ts`, and the layout map
experiment (`lib/location-layout.ts`), which only the lab used.

**Kept:** the message builders, passes, parsers and prompt blocks in
`lib/openai.ts` and `lib/prompts/`. Production Analyze, Generate and scene
regenerate run through them.

**Data removal, approved by the user:** `20261226110000_drop_prompt_lab.sql` dropped
`prompt_lab_runs` (13 runs) and `prompt_lab_versions` (6 saved versions) for good.

Everything below describes the retired lab.

## 2026-12-10 — Unsaved edits are a browser draft, a version only on Run

Edited system blocks, motion text and settings are kept in `localStorage`
(`lab:draft:<pass>:<versionId|code>`) as they change, so a refresh or switching
versions no longer loses them. A draft is cleared when it equals its version
again or after Run as vN saves it.

- Why: the user wants edits to pile up and become ONE version when run, not a
  version per edit — and not an edit saved into an existing version, which would
  leave that version's output made from a different prompt (see "One output per
  version per story").
- Rejected: save-on-blur into the selected version (breaks that rule, and Code
  default has no row to update); a new version per blur (a trail of near-empty
  versions).
- Consequence: drafts are per browser, not per story or account, and user-message
  edits are not drafted (they were never saved in versions either).

## 2026-12-10 — Versions carry their own story settings (default + override)

Region, Style, Format, Motion and Aspect were read-only tags showing the story's
settings. They are now selects on each version (`prompt_lab_versions.settings`):
"Story" keeps the story's value, anything else overrides it for that version
only. Changing one counts as an edit, so Run saves it as the next version, like
a prompt edit.

They sit behind one Settings button beside the step switch (a summary label,
"N changed" when overridden), not as a row of selects: the storyboard step has
five, which would not fit the heading row, and a separate row was rejected as
clutter.

- Why: the user wants to compare settings the same way as prompts (e.g. region
  A vs B as two versions) without touching the story.
- Rejected: dropping the settings from stories entirely. The real Assets /
  Storyboard tabs still generate from the story's settings; the lab never
  changes production, so the story keeps them as the default.
- Consequence: a version's prompt overrides are keyed by block, not by region.
  A block edited under one region replaces that block's text under another
  region too. Not a bug in the override merge.
- Consequence: changing a setting rebuilds the prompts and re-applies the
  blocks edited so far onto the new ones; the run's `context` records the
  settings actually used.

## 2026-12-10 — Version menu: Rename and Delete only

**Decision, requested by the user:** the version menu beside the Version
select has Rename version and Delete version. "Save as new version" is gone
(an edited prompt is saved as the next `vN` on Run) and so is "Update
version" (changing a version's prompt would leave its output describing a
different prompt). **Delete version now deletes its runs in every story**
with it; kept, they would have shown up as "Code default" outputs.

## 2026-12-10 — Build layout maps lives on the Assets output again

**Decision, requested by the user:** Build/Rebuild layout maps is back in the
Assets step's output header, beside the station views it produces — the maps
are stored on that extraction output. On the Storyboard step, an Assets
option whose output has maps reads "· layout" (no separate tag; the runs
summary now carries `layoutCount`). Moving the button to the
storyboard side earlier the same day read as a storyboard action.

## 2026-12-10 — Storyboard step reads only Asset extraction outputs

**Decision, requested by the user:** the Storyboard step's Known Assets always
come from an Asset extraction version's output in the lab. The option to use
the story's own stored assets (`chapter_assets`, the Assets tab) is removed:
the Assets select lists exactly the extraction versions of step 1 (those
without an output are shown disabled). With no extraction output yet, the
step says to run step 1 first. A remembered or linked asset run that no longer
has an output falls back to the first version that has one.

**Supersedes** the 2026-10-28 rule that the storyboard preview uses
`chapter_assets` unless an extraction run is chained.

**Consequence:** older storyboard runs made from stored assets
(`asset_run_id` null) still display, but a new storyboard run always records
an `asset_run_id`.

## 2026-12-10 — No runs rail; the version select picks the output

**Decision, requested by the user:** with one output per version, the runs
rail only repeated the Version select, so it was removed. The output shown is
the selected version's output for this story, full width; a version without
one is marked "· no output" in the select and the page says to run it.
Rename, Delete output and "Compare with <version>" / Stop comparing moved into
the output header's ⋯ menu. The `?run=` param is gone (`?compare=` stays).

**Supersedes** the 2026-11-26 "runs sit in a narrow sticky rail" layout.

**Consequence:** there is no at-a-glance list of every version's summary or
error; each version is opened from the select.

## 2026-12-10 — One output per version per story

**Decision, requested by the user:** a version holds one output per story.
- **Run** with an edited prompt (system blocks or motion text differ from the
  selected version) first saves the edits as the next free `vN` version, then
  runs it fresh. The button reads "Run as vN".
- With the prompt unchanged, the button is **Regenerate** when the version
  already has an output for this story: the run row is overwritten in place
  (`replaceRunId`, same id, so a storyboard run's `asset_run_id` and `?run=`
  links still hold). A failed regenerate returns the error and keeps the old
  output.
- **Re-shoot** a scene now overwrites that run in place too, and a failed
  re-shoot leaves it untouched.
- The runs list and the Storyboard Assets select show the newest run of each
  version, titled by the version name (a renamed run shows its label).

**Why:** several outputs under one version made it unclear which output a
version stood for.

**Supersedes** the 2026-11-02 re-shoot rule "saved as a new run ... so the two
compare scene by scene" — before/after of a re-shoot can no longer be compared.
Versions still apply across stories (2026-10-29), which is why it is one
output per version *per story*.

**Consequences:**
- Older duplicate runs of a version (from before this) stay in the table but
  are hidden; a storyboard chained to a hidden extraction run shows an empty
  Assets select until another source is picked.
- User-message edits are not part of a version: they are sent but do not
  create a new version, and they are lost when Run as vN switches to the new
  version.
- Editing only motion text also creates a new version and a fresh model run.

## 2026-12-10 — Selects remember the last choice

**Decision, requested by the user:** Story, step, Assets source, Version, Model
and Effort are saved in localStorage (`lab:story`, `lab:pass`,
`lab:assets:<chapterId>`, `lab:version:<pass>`, `lab:model`, `lab:effort`) and
restored when the page opens without them. A value already in the URL wins on
first load, so a shared link still opens what it names. The asset source is
remembered per story (its runs belong to that story's chapter); the version
per step.

**Consequence:** a remembered asset run or version that was deleted falls back
the usual way — a deleted version shows Code default, a deleted asset run makes
the preview fail until another source is picked.

## 2026-12-10 — Motion preset is a tab of the Prompt panel

**Decision, requested by the user:** the Motion preset editor moved out of the
run output into the top Prompt panel as a third tab, "Motion" (Storyboard step
only), beside System and User message. It is an input setting saved with the
version, so it belongs with the other prompt inputs.

**Supersedes** the 2026-10-30 consequence "the editor is per run style": the
editor now edits the story's current motion style (the preview's), not the
viewed run's. A run made under a different motion style shows those edits only
if the edits were made for its style.

## 2026-12-10 — Two steps instead of a Pass picker; asset source is explicit

**Problem, from the user:** too many options, and the asset and storyboard
sides felt crossed. Assets → Storyboard is a sequence, but the page offered it
as an equal Pass dropdown, and the link between them was hidden in an asset
run's "Use as storyboard input" button plus a banner; "Build layout maps" sat
on the asset run although only storyboard runs use the maps.

**Decision.**
- The Pass select became step tabs, "1. Assets" and "2. Storyboard" (same
  `?pass=` param).
- The Storyboard step picks its Known Assets with an **Assets** select (same
  `?assets=` param and `asset_run_id` as before). "Use as storyboard input"
  and the chained-assets banner are removed. The asset run still shows its station views, so a wrong map is
  still visible before a storyboard is spent on it.
- The sticky toolbar is one row of inputs: on the Storyboard step the
  **Assets** select (an extraction version) comes first, then Version (with its save menu), Model, Effort,
  the Unsaved tag and Run. A collapsed "Run settings" row was tried the same
  day and dropped at the user's request — the inputs read better in view, next
  to the asset source, than behind a toggle. The run label field was removed from the toolbar (a new run is named
  by its time); a run is named afterwards with **Rename** in its ⋯ menu
  (`PATCH /api/labs/prompt/runs/:id`, label only).

**Supersedes** the 2026-11-26 "one sticky toolbar" layout (Version / Model /
Effort / Label / Run all in view) and the 2026-10-28 chaining UI. Chaining
itself is unchanged.

## 2026-12-10 — No chapter picker; Prompt Lab uses the story's latest chapter

**Decision, requested by the user:** the chapter picker and the `?chapter=`
query param are gone. Picking a story loads its latest chapter (highest
index), the same one the story workspace opens (see history/routing.md,
"Stories have no chapters in the UI"). Runs are still stored per chapter, so
existing runs stay attached to that chapter.

**Consequence:** old Prompt Lab links with `?chapter=` ignore that param.

## 2026-11-26 — Layout maps: frame sides computed, not guessed

**Lab-only experiment, requested by the user**, meant to pair with the
`Storyboard-V3-Ref-Reverse` version below.

**Problem.** The storyboard model derives every frame side (stone at frame left,
bridge centre) from FIXED LAYOUT prose, and gets it wrong often enough to be the
most common location error. Run `70f10856` said "footbridge near centre" for a
station whose own view put it centre-right.

**Decision.**
- An asset extraction run's **Build layout maps** button runs a separate small
  pass (`LAYOUT_SYSTEM_PROMPT` / `LAYOUT_SCHEMA`) over its locations: each becomes
  a metric top-down map — fixtures as points, plus exactly two stations,
  `reference` and `reverse`. Stored in that run's `context.layouts`; no migration.
- `stationView()` computes, per station, each fixture's side (±10° = centre,
  outside half the field of view = not visible) and distance. The field of view
  comes from the aspect ratio (16:9 = 60°).
- A storyboard preview chained to that asset run gets a first user-message block,
  STATION VIEWS, telling the model to copy sides and visibility from it.
- The asset run shows the computed views per location so a wrong map is visible
  before a storyboard is spent on it.
- Each station there has a Copy prompt button. Both copy a plate prompt built
  from the map — compass look direction plus the computed frame left / centre /
  frame right / out-of-frame lists — ahead of the location's realPrompt:
  `referencePlatePreset` for the first image, `reversePlatePreset` (generated
  with the reference image attached) for the reverse. Neither asks for a plan
  image. The reference button first copied the asset card's generic exterior
  preset; the user's render came back on a diagonal with the far route at frame
  right, because that preset says "facing the main structure's front face",
  which a stream crossing does not have, and never carried the map's sides.
  The first reverse render then kept the sides but put the stone on the
  camera's bank, copying the reference's near-bank layout; both presets now
  also state where the camera stands against its three nearest fixtures
  ("9 m north of the stream"), and the reverse says fixtures keep their side
  of the place. The next reverse render returned the attached image
  unchanged: the prompt told the model to reproduce it identically and carried
  the full LOCATION text, which describes the reference's view. The reverse copy
  now describes the new composition, limits the attachment to materials and
  light, and drops the realPrompt. That too returned the attached picture
  (three tries in all). A text-only reverse was tried next and **superseded the
  same day by the user's call**: the reverse is generated WITH the reference
  attached, and its prompt is short — camera position and direction, what is in
  frame, what is behind the camera — with no style tag and no realPrompt,
  because the attached picture already carries materials and light, and the
  long text was what pulled renders back to the reference's composition. The
  first short-prompt render kept the reference's background, trees and path
  unchanged and only rearranged the foreground (stone moved to centre, bridge
  pushed left): the model moved the objects, not the camera — the same failure
  recorded in `history/shot-location-consistency.md` (2026-09-13). Four tries
  in, a single attached reference does not get a 180° turn out of an
  image-edit model; open options are text-only plus a match-the-look edit, an
  image-to-video camera move, or no reverse plate (close/medium reverse shots
  with a soft background).

  **Decision, the user's call: no reverse plate.** Only `reference` has an
  image. `reverse` stays in the map and in STATION VIEWS, where it fixes the
  direction and frame sides of coverage looking back; the V3 version now says
  its shots are medium or close only, attach no location picture, never use the
  "attached" phrase, and name the one or two fixtures in frame as a soft
  background. The Copy reverse prompt button and `reversePlatePreset` are gone.
  Trade: no wide reverse shots. Paths now get a
  point at each end in the map, because a reverse looking along a path had no
  named background and listed only the stone.

**Why a separate pass and not a field in extraction.** Extraction's schema is
production's; a lab-only flag on it would fork the code path the lab exists to
test (`history/prompt-lab.md`, 2026-10-28). The map is derived from the
extracted text, so it can follow it.

**Not in conflict with** `history/storyboard-site-map.md`'s rejection of
attaching plan images: that rejected making the model read sides off a
schematic picture. Here code computes them and the model receives text.

**Reverse placement (same day).** The first maps put `reverse` across the
stream from the action ("far side of the main action area"): the stream
crossing's dialogue happens on the south bank, so every over-the-shoulder from
that station would have shown the characters 14 m away across water. The pass
did not know where anyone acts. It now also gets the chapter script and the
asset run's scene map, and `reverse` must stand on the same side of every
barrier as the characters' longest exchange, 3–8 m behind it, facing within 30°
of the reference's reverse. A rebuild also passes the previous map and keeps
its fixtures and `reference` station, because a reference image may already be
rendered from them.

**Consequences / open.**
- Characters' positions are still the model's call; only fixtures are computed.
- The `reference` station is the pass's guess of where the reference image was
  taken. If the rendered reference disagrees, the sides are wrong for that
  image. Checking the map against the actual picture is manual.
- Rebuilding maps changes the preview; the Workbench remounts on it, so
  unsaved prompt edits are lost.

## 2026-11-26 — Results first: runs in a side rail, prompts collapsed

**Problem, from the user:** the page felt cluttered, with too many choices. A
storyboard run rendered ~15,000px tall, mostly because every shot card printed
the full copied prompt, and the `[Style]` / `[Lighting]` / `[Framing]` text is
the same on every shot.

**Decision.**
- A shot card shows only the shot's own text. Copy still copies the full Start
  Frame prompt; "Full prompt" shows it on demand.
- The location chip shows the shot's station (`· reverse`), because stations
  are what the lab is testing now.
- The System prompt group and the Motion preset editor start collapsed and show
  how many blocks / modes are edited.
- Runs sit in a narrow sticky rail beside the output. Clicking a row views it;
  Compare and Delete moved into a ⋯ menu. Model / tokens / latency stay in the
  run's header above the output, not on every row.
- `--font-mono` names Myanmar fallbacks, since prompt text holds Burmese names.

The run went from ~15,000px to ~6,600px tall.

**Then the top of the page** (same day, same request): it took ~800px before
any output. Now the title shares a row with the Story / Chapter / Pass selects
(no field labels, no intro text); Version, Model, Effort, Label and Run form one
sticky toolbar, with Save as new / Update / Delete version in a menu and an
"Unsaved" tag when the prompt differs from the version; System prompt and User
message are one collapsed "Prompt" row with a tab for each. The toolbar pins
with a negative `top` because Body's scroll container is padded — a plain
`top-0` leaves a strip where scrolled content shows above it.

## 2026-11-26 — Lab version "Storyboard-V3-Ref-Reverse": two stations only

**Lab-only experiment, requested by the user.** Production prompts, the Camera
plates panel, and the location plan / distant-view copies are unchanged until
this proves stable. The saved version (`prompt_lab_versions`, copied from
`Storyboard-V2-Based-V1`) replaces two blocks:

- `siteMap`: each place gets at most `reference` plus `reverse` (180°, its
  `view` the mirror of the reference). No side, raised, or along-the-path stations.
- `locationSpatialConsistency`: each shot picks one of the two by the direction
  the camera looks, and opens with a phrase naming which image is attached
  ('…attached location reference' / '…attached reverse view'). Any other angle
  becomes a medium/close shot from the nearer station with one soft background
  structure; no wide shot from a view neither image shows.

**Why.** Run `70f10856` had every shot, reverses included, claiming "the
attached location reference" viewpoint across four stations. Unless the right
plate was attached, the image model got an impossible angle, and each extra
plate was a fresh text render of the place, so plates drifted from each other.
Two fixed plates per location are fewer images and a clear attach rule.

**Gives up (if ported).** Supersedes in part `history/camera-stations.md`
(per-chapter stations, position-along-path stations) and the plan-image step.
Travel far past a landmark is covered by tighter shots, not a new wide.
`SITE_MAP_SCHEMA` still allows more stations; only the prompt limits it.

## 2026-11-10 — Nav label is "Stories Lab", a top-level row

**Decision, requested by the user:** the sidebar entry is renamed "Stories Lab"
(page heading too) and is its own top-level row directly after Stories, no
longer indented as a sub-item. Still admin-only; URL stays `/labs/prompt`
for the same reasons as before.

**Why:** the user wanted a flat nav.

**Supersedes:** "Nav sits under Stories" in the original entry below. Code,
table and history names keep "Prompt Lab"; only the visible label changed.

## 2026-11-02 — Re-shoot one scene of a storyboard run

**Decision.** Each scene column of a storyboard run has a Re-shoot button. It sends
the editor's current system prompt and user message, plus the same Single scene
scope block production's scene regenerate appends (`sceneScopePrompt`, split out of
`regenerateSceneSystemPrompt`). The block reads the continuity seams from that run's
output: previous scene's last `endState`, next scene's first `startState`, the run's
site map, the scene's lighting and shot count, and the chosen coverage mode. The
block is editable in the dialog. The call is `runSceneShotsPass`, also used by
`regenerateSceneShots`, with the same `scene_shots` schema.

The result is saved as a new storyboard run whose output is the source run with only
that scene's shots replaced, and it opens in compare against the source. Its origin
is in `context.sceneRegen` (`sourceRunId`, `sceneIndex`, `coverageMode`), which is
jsonb, so no migration was needed.

**Why the editor's prompt and not the source run's.** The point is testing a prompt
edit on one scene without paying for a whole storyboard. The seams come from the
source run, so the scene still slots into that run.

**Consequences.**
- The seams come from a lab run, not stored scenes, so a re-shoot can differ from
  production's for the same chapter once the storyboard page's scenes diverge from
  the run.
- Voice Over remapping is not run, as with every lab run.
- `system_prompt_edited` compares against the code prompt plus the default scope
  block, so an edited scope block marks the run edited.
- Load prompts on a re-shot run drops the `sceneScope` block.
- The token and latency numbers cover only the scene call.

## 2026-10-30 — Copy all assets of an extraction run at once

**Decision.** Each asset run's column has a Copy all assets button. It copies every
Characters, Locations and Props asset under a section header, with the same prompt
the single-asset Copy gives (`withAssetContext` with the kind's preset), so the lab
matches the Assets tab.

## 2026-10-30 — Copy all scenes of a storyboard run at once

**Decision.** Each storyboard run's column has a Copy all scenes button, which joins
every scene's copy (the per-scene Copy scene text) in scene order. The per-scene
button stays.

## 2026-10-30 — Copy a scene at once, by its title

**Decision.** Each scene column in a storyboard run has a Copy scene button. It copies
the scene under its title, then each shot's Start Frame and Video prompt, using the same
composition as the per-shot copies (`shotCopyTexts`), so the lab and the storyboard page
agree.

**Consequence.** With two runs compared, each column copies its own run's scene.

## 2026-10-30 — Motion preset edits are saved with prompt versions

**Decision.** Motion preset text edited in the lab is stored on the prompt version
in `prompt_lab_versions.motion_overrides` (`{ styleId: { mode: text } }`). Choosing a
version loads its motion text into the editor, and Save as new / Update write it
back. The text still reaches copies only at copy time, so runs store no motion text.

**Supersedes** the 2026-10-29 entry "Motion preset text is editable in the lab, not
saved", which rejected saving motion overrides in versions because a version would not
reproduce what the model saw. Approved by the user on 2026-10-30. The trade-off stands:
a version reproduces the copied motion text, not the model's output, which the run
already records.

**Consequence.** Edits stay in page state until saved. The editor is per run style, and
the mode each shot uses is still the guard's resolved mode, so a motion edit shows only
on shots with that resolved mode.

## 2026-10-29 — Shot cards show the motion preset and the copied video prompt

**Problem.** The lab showed the raw `motionMode` nowhere and copied only the
Start Frame prompt, so the motion paragraph that production composes at copy
time (`withFrameDescription`) was invisible when judging a motion change.

**Decision.** Each shot card resolves its mode the same way production does
(`resolveMotionMode` with the run's `motionStyleId`), shows it as a tag, and
shows the Video prompt copy composed exactly as the storyboard page copies it,
including the motion paragraph. The run still stores the raw model output.

**Consequence.** A run's motion tag can differ from the model's raw
`motionMode` when the guard clamps it. That is intended: it is what production
would store.

## 2026-10-29 — Saved prompt versions apply across stories

**Problem.** Edits tested on one story had to be re-typed block by block to try
them on another, because Load prompts restores a whole run — including that
chapter's style, region and script.

**Decision.** A *version* (`prompt_lab_versions`) stores only the system-prompt
blocks that differ from the code default, keyed by block `key`, per pass.
Choosing it swaps those blocks into whichever chapter's freshly built prompt is
open; every other block, and the whole user message, stays that chapter's own.
The choice sits in the URL (`version_<pass>`), so it survives switching chapter
or story. Runs record `version_id`.

**Consequences.**
- A block a chapter's prompt lacks (empty style block, a non-ASMR story) is
  skipped and named on the page.
- An edited story-dependent block — Visual style, Region adaptation, Motion
  style, Aspect ratio (it embeds the ratio) — is saved with the story's values
  baked in, and will carry them to every other story. Edit those only when that
  is the point.
- A version is keyed to block keys, so renaming a block key in
  `lib/prompts/*` orphans that block in saved versions (it shows as skipped).

## 2026-10-29 — Prompts are shown as their blocks, copied whole

**Decision.** `storyboardSystemPromptParts()` and `extractAssetsSystemPromptParts()`
return the system prompt as ordered `{ key, label, source, text }` blocks — the
pass's own sections, then each `shared.ts` block — and the old string builders
are now `joinPromptParts()` of them. The user message is split the same way
(Known assets / Script). Prompt Lab shows each prompt as one group with a child
per block, in send order, each editable and resettable on its own. The group's
**Copy all** copies every block under a `===== n. Label (source) =====` header,
for reading outside the app; **Copy raw** copies the joined text exactly as the
pass sends it. Runs store the blocks (`system_parts`,
`user_parts`) so Load prompts restores them block by block; older runs load as
one "Full" block.

**Trap.** The join has no separator: each block carries its own newlines. The
split was verified byte-identical to the previous prompt across every region,
style, aspect, motion style and format (144 combinations). New prompt text must
go inside a block (or be a new block), never between them, or the lab and
production stop matching. An empty block (e.g. no style, non-ASMR format) is
dropped by `nonEmptyParts`, so block numbers can shift between stories.

## 2026-10-28 — Asset Extraction pass, and chaining it into the storyboard

**Decision.** The lab gains a Pass picker: Storyboard Generate or Asset
Extraction. Extraction is split the same way as the storyboard pass
(`extractAssetsMessages` → `runExtractAssetsPass` → `parseExtractedAssets`), and
`extractAssets()` now calls those, so the lab and Analyze still send the same
request. Its preview is the **Analyze** request (no existing-names block); the
Re-Sync variant is not in the lab.

Asset output is grouped into Characters / Locations / Props. Each card shows the
copied prompt with the same preset the Assets tab uses (`withAssetContext` with
the kind's reference-sheet preset, a location's interior/exterior view), plus
looks, scenes and evidence. `storyAnalysis` — logged and discarded in production
— is kept on the run and viewable. Compare aligns assets by kind and exact name,
so an asset one run produced and the other did not shows as "Not in this run".

**Use as storyboard input.** A successful extraction run can feed the
storyboard pass: the storyboard preview is rebuilt with Known Assets from that
run instead of `chapter_assets`, and the run records `asset_run_id`. This lets
an extraction prompt change be judged by the shot prompts it leads to, without
touching the chapter.

**Consequences.**
- Chained assets are the raw extracted prompts. Production's Analyze swaps a
  bible-matched asset's prompt for the bible entry's, so a chained run can
  differ from what Analyze + Generate would produce for a story with a bible.
  The page says so in the banner.
- "default" effort means the production setting (`STORY_REASONING_EFFORT`,
  medium since 2026-10-29). The run stores what was actually sent.
- Deleting an extraction run sets `asset_run_id` to null on storyboard runs made
  from it; their stored prompts still show what was sent.


## 2026-10-28 — In-app test bench for the storyboard pass

**Problem.** Judging whether a prompt change improves shot image prompts meant
re-generating a real chapter's storyboard and eyeballing it. That overwrote the
previous result, so nothing could be compared, and nothing showed what was
actually injected into the request.

**Decision.** An admin-only page at `/labs/prompt`. For a chapter it shows the
exact system prompt and user message the storyboard pass sends, plus the
injected context (region, style, format, aspect, motion style, asset count).
Both are editable. A run picks the model and reasoning effort, is saved to
`prompt_lab_runs`, and its output renders as scene → shot cards showing the
**copied** Start Frame prompt (`withStyle` with style, scene lighting and
framing optics) — the text that actually goes to the image model, not the
stored shot prompt. Two runs can be compared scene by scene, side by side.

- **The lab and production share one code path.** `loadStoryboardInputs`
  (reading the chapter) and `storyboardMessages` (building the messages) are
  used by both the Generate route and the lab. A lab that rebuilt the prompt
  itself would drift from production and test the wrong thing. Keep any future
  storyboard-input change inside those two functions.
- **Runs are a sandbox.** A run never writes scenes, shots or Voice Over. Voice
  Over mapping is not run, because it does not affect image prompts.
- **Edited prompts are experiments, not configuration.** System prompts are
  code constants (`lib/prompts/`). A better prompt found in the lab is ported
  back into code by hand; there is deliberately no "save as default".
- **Runs store the prompts as sent**, with `*_edited` flags, so an old run
  stays reproducible after the code constant changes. "Load prompts" puts a
  run's prompts back into the editor.
- **Nav sits under Stories** *(superseded 2026-11-10, see top)*, as an indented admin-only sub-item, because it
  tests the Stories storyboard pass. The URL stays `/labs/prompt`: moving it
  under `/stories` would also light up the Stories item and put it behind the
  `stories` feature layout instead of the admin gate.

**Rejected.**
- *A CLI eval script with fixtures.* Faster to build, but the user wanted to see
  the injected prompts and the output in the UI.
- *An external prompt tool (promptfoo, etc.).* The prompts are assembled in code
  from schema, region, style and format, so copying them out would diverge.

**Left open / consequences.**
- Single-asset regenerate is not in the lab yet. (Scene re-shoot was added on
  2026-11-02.)
- No image rendering yet. Phase 2 is rendering selected shots with the image
  model and A/B scoring.
- A run is one synchronous request (`maxDuration = 300`). Leaving the page
  mid-run loses the spinner, but the run is still saved when it finishes.
- A failed run (API error or unparseable JSON) is still saved, with `error`
  and whatever raw output came back.
