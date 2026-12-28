# Project memory — current decisions and session handoff

Read this first, then `ARCHITECTURE.md` and the relevant feature history.
Mandatory working rules are in `AGENTS.md`. Full reasoning, rejected options,
and earlier experiments are in `history/`, especially
`history/3d-continuity-poc.md` for Buddha Story Studio.

## Generic root-cause resolution — permanent (2026-12-27)

- Fix confirmed system defects and capability gaps instead of repairing AI outputs one by one. A wrong plan is corrected in the plan; a valid plan with a wrong result means the system logic is fixed. Applies to all development. The full rule is in `AGENTS.md`.

## Incremental development workflow — permanent (2026-12-28)

- Related problems are solved together in one phase, by root cause and with generic solutions. Targeted tests run during the work and the full suite once at the end of the phase.
- Camera and staging changes are judged on a small benchmark of representative shots. Saved AI Director outputs are reused, and only affected shots are rendered.
- Routine work in the approved scope needs no further approval. Major architectural changes, paid AI requests, production data changes, permanent policy changes and git push do. The full rule is in `AGENTS.md`.

## AI Director creative authority — permanent (2026-12-28)

- The AI Director keeps full creative freedom and authority over narrative and cinematographic decisions, in all current and future features. The system supports its intent: no rigid creative rules, fixed shot counts, mandatory camera patterns or forced character inclusion.
- Deterministic code is responsible for physical feasibility, spatial consistency, rendering and validation. A shot that cannot be realized is reported as a conflict; valid intent is never silently replaced. The full rule is in `AGENTS.md`.
- Buddha Stories 3D keeps what the director planned and reports what the frame cannot follow: a stay at another place, unknown characters, props, subjects and shot types, and light. `planned` on an actor or a scene holds what was asked for. Only the story settles such a conflict, so no AI repair is offered.
- Remaining rules that break this are listed in the history entry of the same name: the put-down instruction in 3D, and the older Storyboard and ASMR prompts.

## Director-controlled cinematography V1 — accepted for production pilot (2026-12-28)

- The director may say how a shot looks in `Shot.camera`: side, height, framing of the subject, something in the foreground, and who is meant to be partly hidden. Each is optional; what is left open is chosen automatically. Saved shots without it keep their frame, and no new `cameraRules` version was needed.
- `camera-intent.js` finds the camera in the 3D place. Required people stay visible, at any size. A wish it cannot meet is a "Must fix" card that a person can accept, and no AI repair is offered. Met wishes go into the Flow prompt.
- A camera set by a person or an approved repair wins; Reset brings the wishes back. Changing the shot type removes the wished framing.
- Every scene of a plan needs at least one shot, in the schema and in `mergeScenes`. This is structure, not a shot count. An incomplete plan is refused with a message that names the scenes.
- With several people, a wished side is measured from the person in `focusId`, and the Flow prompt names the side of each person.
- Live check (2026-12-28, one plan of one story): the first request came back incomplete, the second used the field in 15 of 20 shots and 14 met every wish. Flow images are not tested. The CLI worker must be restarted to send the new schema.
- Known gap: a detail of hands shows one person's hands only, so an exchange between two people can lose the other's.
- Not proof of general cinematic reliability. Not used in a live plan yet: low, high and overhead cameras, `behind`, foreground and concealment.

## AI Director skills V1 — approved for production pilot, development closed (2026-12-28)

- Six skill texts in `lib/production-3d/director-skills/` go into the one director request, after `PACING_RULE`. `Craft` is optional advice; `Here` states what the system does, read in the code, and the main statements have tests. No new agent, request, schema or worker change.
- The director decides when the light changes. Camera wishes go in `Shot.camera`, never in `unshown`, because that would report false hand conflicts.
- A/B check, one run per configuration on two stories: better on the oil lamp, no clear gain on the water pot. Not proof of a general improvement, and framing is not fully reliable. `cameraRules: 3` cleared five frames in each configuration; that gain is the camera's, not the skills'.
- Cost: about 2,000 more input tokens per request, and 9 to 11% more response time in these runs. Final Flow images were not tested.
- No further prompt tuning is planned. Skills stay options: the director's full creative authority is permanent. Separate open defect: `lightingForScene` reads any "soft" in the lighting text as overcast light.

## Medium Semantic Geometry V1 — completed (2026-12-25)

- Production baseline: `c6630f1`. Accepted by the user. No further geometry work, validation runs or Flow test packages are planned. Continue with the normal website workflow.
- Maintenance fix (2026-12-25): objects are classified by meaning, not by the analyzer's primitive or exact name (`part-names.js`). No new forms. V1 stays completed.
- All supported categories are drawn with recognizable, lightweight, deterministic shapes by default. `natural-geometry.js` covers nature and `built-geometry.js` covers furniture and built details. Staging and the usual camera choice keep the primitives in `buildPart`; the wider camera search of new shots uses the drawn shapes.
- One approved bug fix after closing (2026-12-26): buttresses join their trunk instead of standing apart by up to 11 cm. Geometry work is otherwise still closed. Legs passing through surface roots is a separate known limit.
- Effect on Google Flow is untested. Known gaps, and why stairs stay single slabs, are in `history/3d-continuity-poc.md` under "Medium geometry standard".

## Spatial continuity — paused (2026-12-26)

- Current state stays: P1 to P4 corrections `a140436` and buttress fix `5298b34`.
- Known limitation: Flow can still move a character relative to the scenery between shots.
- Wide Scene Context Frame and scene anchor are not in production. Depth and contact cues are on hold. See history, "Spatial continuity work paused".

## Visual Continuity production integration (2026-12-25)

- Accepted PoC checkpoint `46f92ff` preserves lamp geometry and architectural shading. Production integration approved. Stop exploratory generation.
- The selected-frame depth pass provides crop edges, visible regions and slab faces. Flow separates measured physical relationships from visible surfaces and projects stair directions through the shot camera. Object fragments share one visibility rule across prompt, legend and attachments.
- Existing material and Master Location controls remain independent. Revision 126 lacks a saved sheet. The isolated upload and reload fixture verified identical JPEG bytes and ordered prompts with both Master settings. No project writes or AI requests.
- Four focused tests, TypeScript, ESLint and diff check passed. Generative fidelity remains unverified.

## Pilot P1 corrections (2026-12-25)

- Shared staging and camera fixes: semantic seats, plant avoidance for stationary poses, authored contact distance on a shared small anchor, underfoot facing targets, body and hand occlusion scoring, and object framing in actorless non-wide shots.
- Palace frames matched checkpoint tag `visual-continuity-pre-p1`. Approved and committed as `65fd80a`. P3 audit items are not started. See the history entry for limits.

## Pilot P2 PoC (2026-12-25)

- Adds the `sit-cross-legged` pose for large level surfaces and optional handheld props. Prop Assets store form, size, grip and color. Actors store a prop ID and carry, offer or rest. No character or prop names in code.
- Asset extraction and director schemas include these fields. Not yet run with AI. Restart the Terminal CLI worker to load them.
- Approved and committed as `1106c9f`. Prop-level reference upload, approval and manual handheld controls passed a browser smoke test and are committed as `5896494`. One AI director validation picked the right poses, holder and carry/offer actions, but showed gaps in prop focus, ground placement, prompt language and lighting (see history).
- Corrections for those gaps are committed as `aa565a0`, an intermediate checkpoint and not final production approval: staging continuity through `Actor.mark`, held-prop camera focus, hand/prop conflict warnings, English prompt text and per-location lighting. Checked against saved output and in the browser on an isolated copy. One Claude Code run (`claude-opus-5-6`, effort medium) on an isolated copy confirmed them. Not yet compared on the same model as the first run.
- Corrections after that run are committed as `ba34fd5`, an intermediate checkpoint and not final production approval: director-declared `unshown` action parts, `Actor.travel` for arrivals and departures, hidden-actor checks in wide shots, and dialogue in the narrative language. One Claude Code run (`claude-opus-5-6`, effort medium) on an isolated copy confirmed them. Accepted by the user.
- Required characters must be visible: the camera compiler looks for another view when one is fully hidden. For new shots it also does so when someone is under 10% of the frame height or a required prop is not visible, and it steps back from an oversized over-shoulder head. Saved shots keep their old camera: `Shot.cameraRules` is set for new plans, or by Reset on a shot without a final image. Without a valid view it marks the shot "Needs review" and keeps the reference attached (see history). A camera with any operator value is only flagged. The first version is `e400005`.
- New shots (`cameraRules: 3`) also compare how clearly each camera shows the subject: hidden share by pixels, and what stands in front around it. A clear usual frame is kept, and scenery at the edge or the foreground person over the shoulder does not count. Without a clearer camera the shot gets a "Check" note. Shots with 2 or no value keep their frame. A clearer view can show a person smaller, unless the plan asks for a framing.
- Known camera limitations: a very small required prop in a long hall, and an over-shoulder person against a back wall, are not solved. A Flow image that was not uploaded is unknown to the app, so Reset can change its shot's camera.

## Location authority and hand conflicts (2026-12-26)

- The active location version decides how a place and its matched objects look, for the director, object reference prompts and Flow attachments. The script description is context only. Scenes keep their pinned version.
- A spot beside a landmark that does not fit moves up to 1 m, never to another surface first. An `on` placement that does not fit moves to the nearest clear spot on the same surface; if none fits, or it ends off the surface, the shot is "Needs review". Surfaces of 6 m or more keep the older rules. No such move passes a wall, railing or closed door; a doorway is a way through. A character still away from the planned landmark makes the shot "Needs review". Saved positions are flagged, not moved. Only a walk, or stepping up to offer a prop, may end beside a surface planned `on`.
- A prop at rest (`hold: rest`) lies beside its owner on a level surface, occupies no hand and keeps its saved `spot` in later scenes there. Without a valid spot the shot is "Needs review". It is shown only in scenes that include its owner. One director run chose it by itself. Its shots show the moment after putting down, never the movement, and the prompt and `HANDS_RULE` say so.
- A shot that shows a declared gesture while the holder's hands are full is "Needs review", and its prompt says not to generate. Rewording the action leaves it "Needs review" as unchecked; a change of holding or a new director plan clears it. Hand conflicts are not repaired yet.
- Every solution must be generic, reusable, metadata-driven and story-independent. No rule may name a story, place, character or project.
- Diagnosis and AI repair V1 are in the Storyboard as an experiment. Tested only with a stand-in database and AI answer; real AI behavior is not verified. Staging edited by hand before V1 is not marked, so a repair cannot recognize it. A person starts each step: "Find the cause" uses no AI, "Create AI repair" appears only for a proven planning error, and only saving the shots approved in the review changes the plan. AI may change a shot's named view and an actor's part, placement or pose, never camera numbers or anything the story needs. At most two requests per scene, and the user approves every candidate. The cause is diagnosed first: only AI planning errors are repaired by AI. Code bugs, missing data, unsupported actions and unknown causes are reported, and a valid plan is never changed to hide them.
- The planned landmark decides the storey: someone beside a ground pillar stays under the mezzanine. A character drawn 1.8 m or more from the planned level is "Needs review". Known limitation: a smaller wrong height is not flagged.
- Review messages are cards with Expected, Actual and Fix, in two levels: "Must fix" blocks the shot until it is fixed or a person accepts it as is, "Check" does not. An accepted shot says "Accepted by user", never ready, and the acceptance ends when the shot or its problems change. No High, Medium or Low. A new or reworded message needs a rule in `review-issues.ts`; a test fails without it.
- "Needs review" also covers a frame that could not be drawn, a character planned twice in a scene, a drawn pose that is not the planned one, a subject too small to recognize, a required prop the frame does not show, and broken staging. Required follows `Shot.requiredIds`, which the director fills per shot and which alone decides, plus the foreground of an over-shoulder shot; without that field, the shot's structure. Never words in the action. Framing notes do not block a shot. Four legacy Pilot shots (S2.1, S2.2, S4.1, S4.2) lack the water pot but cannot be flagged, because their plan has no holding.
- Prompts state the real view angle and who a character looks at, and give character descriptions in full.
- Prompts name one visible landmark beside an actor, with its connected parts, relative to the camera.
- Checked on 43 saved shots of two projects: frames, positions and attachments unchanged. Browser smoke check passed on an isolated copy. The director rules are not yet run with AI; no worker restart is needed for them.

## Generic semantic color classification (2026-12-26)

- Colors follow meaning and function, from saved metadata only: saved identities first, then nature (tree wood, foliage, stone), walkable surfaces (base ground, path, water or barrier, steps, corridor, platform), structure, and a named color for unknown types.
- The legend lists only what the frame shows, in the color measured in the frame.
- Replaces one green for vegetation, design-group colors for natural scenery, and paths in the floor color. Character colors, geometry, cameras and saved data are unchanged.
- Effect on Flow is untested. Remaining color ambiguities are listed in the history entry of the same name.

## Automatic by default (2026-12-25)

- Phase 1 `da18186` (object images, handheld source) and phase 2 `2a8f72a` (3D locations) are committed and browser-tested on an isolated copy. One real asset extraction filled the pilot copy's Water Pot correctly. Other handheld forms are untested with AI. See history.
- Both accepted by the user. Earlier baseline tag, before the geometry work: `visual-continuity-stable-baseline-2026-12-25`.
- The user reported the manual Google Flow test as successful. Only the S2.3 image was reviewed: composition, poses and the pot held, but simplified scenery was misread (roots as logs) and marker colors tinted stones and shrubs. The misread shapes were addressed in Medium Semantic Geometry V1. See `flow-results.md` in the validation folder.
- The pot reference is a render of the blocking vessel and is not in the original project. Validation images are kept outside git. See `experiments/visual-continuity/validation/README.md`.

## Architectural boundaries (2026-12-25)

- Scene 2 Shot 2 only. Semantic shading adds a narrow top highlight and darker risers on level walkable platform boxes. Existing stair slabs remain intact. The gallery and step expose risers. The dais, front steps and upper platform show tops only.
- Compared with lamp checkpoint 66923bb. Visibility, prompt, camera and seven attachments matched. Await review before Flow. Exports: `/Users/waiyanminaung/.codex/visualizations/2026/12/23/01a2a44b-955c-7623-b30a-52b5c788f2b5/architecture-boundaries-shot-2/`.

## Render-only lamp pilot (2026-12-25)

- Scene 2 Shot 1 only. Pedestal lamp silhouettes use tapered cylinders in the display path. Camera planning retains the approved primitives. Visible IDs, crops, attachment order and prompt matched the baseline. Await review.
- Live revision 126 has no saved Palace material sheet. Master Location is enabled for Scene 2 Shots 1 and 3 only among the shots pinned to this version.
- Exports: `/Users/waiyanminaung/.codex/visualizations/2026/12/23/01a2a44b-955c-7623-b30a-52b5c788f2b5/lamp-pilot/`.

## Spatial Relationship Prompt PoC (2026-12-24)

- Implemented deterministic spatial instructions using existing level surfaces,
  contact and footprint checks, opposing stair edge adjacency and selected-frame
  depth observations. Include only visible, unambiguous relationships. Actor
  support follows resolved transforms, not authored anchors.
- Material Sheet attaches from the approved version independently of the
  per-shot Master Location switch. No attachment control changes needed.
- Validated Scene 2 Shots 1–2 using the revision 123 fixture and previously
  captured observations; material-only attachments tested in memory because this
  fixture has no sheet. No state writes or new AI calls. User approved the PoC.
- Exports: `~/.codex/visualizations/2026/12/23/01a2a44b-955c-7623-b30a-52b5c788f2b5/spatial-relationship-poc/`.

## Architectural Semantic Color PoC (2026-12-24)

- Architectural Semantic Color enhancement approved, implemented and validated
  locally on saved revision 123, Scene 2 Shots 1–2 only. Geometry templates deferred.
- Existing color markers for characters and prop designs are retained. Architecture
  uses deterministic category markers from part kinds and walkable-surface names/
  descriptions; floor, platform, steps and corridor faces get render-only
  orientation-dependent shading. No geometry edges were needed.
- Both before/after Semantic Color exports preserved camera, staging, lighting,
  visibility observations, attachment order and the saved fixture. No AI jobs.
  Artifacts: `~/.codex/visualizations/2026/12/23/01a2a44b-955c-7623-b30a-52b5c788f2b5/architecture-semantic-poc/`.
- Test project: `/visual-continuity/e285961b-ed13-4b9a-97b0-0138dfbc86c7`,
  Scene 2 Shots 1–2, saved revision 123 at validation time.
- Earlier Flow results with and without Master Location both turned two visible
  oil-lamp cylinders into wooden posts and placed real lamps elsewhere. The
  local visibility and approved design mapping were correct: `lamp-dais-left`
  is fully visible, `lamp-dais-right` is bottom-cropped; the front lamps and urns
  are outside the frame. The geometry silhouette is the likely remaining
  recognition problem. Master Location also influences architectural appearance.
- Optional Original / Semantic Color mode in `ProductionEditor.tsx` recolors
  existing render materials only (`semantic-colors.ts`, `render.js`), with a
  visible-only Flow legend in `prompts.js`. Semantic Color is the default.
- Colors derive from project-wide character IDs and shared prop-design IDs
  (including fallback design groups for built objects); architecture and nature use category colors.
  Colors are identification markers; approved images determine actual appearance.
  Palette is deterministic for the current identity set and currently not
  persisted across changes to that set.
- Validation: two full-size WebGL PNGs, identical visibility observation,
  camera/staging, attachment order and saved project state. Prompt differences
  are the color legend, marker-colored feet wording and semantic PNG filename.
  TypeScript, targeted ESLint and 13 focused tests passed. Live Studio toggle
  verification was interrupted; no new Flow output has been generated.
- Validation artifacts (Original and Semantic Color PNGs, full Flow prompts
  and attachment lists) are in
  `~/.codex/visualizations/2026/12/23/01a2a41a-e81c-7d82-88c4-2e7a5d3ab8b9/semantic-color-poc/`.
- If approved later, compare a Flow output using the semantic PNG and matching
  prompt/attachments against the previous Original results. Only after review
  consider generic low-poly lamp/vessel/seat/foot silhouettes in the render
  path. Preserve approved geometry, transforms, IDs, camera, staging, plans,
  lighting and asset approvals. No Palace-specific recipes or regeneration.

## Buddha Story Studio — approved production model

- Required workflow: Script → Assets → 3D Locations → Storyboard → manual
  Flow rendering and result upload. Generic locations only; Palace/Forest and
  King/Minister-specific renderers are legacy.
- Analyze each Location from its own 1–4 directional reference images. A
  complete result becomes the active immutable 3D version; an incomplete one is
  held as Needs review and the previous version stays active. Pin each scene to its version until
  explicitly restaged. Preserve visible major architecture and actual openings;
  omit fine decoration. No geometry is mandatory when absent from the image.
- Use generic parts with stable IDs, dimensions, transforms, parent relationships,
  material indices, affordances and visibility. Missing base geometry is marked
  guessed; only eligible interior eave-to-pitched-roof gaps get inferred gables
  with warnings. Image-anchor scale discrepancies and other structural problems
  are reported, never silently corrected or blocked.
- AI selects semantic part IDs, poses and shot types only. Code computes
  coordinates, support and contact, projects actual posed mesh bounds, and
  validates camera framing/obstruction. Keep dialogue-axis continuity and
  user-adjustable yaw, height, distance and FOV. No free orbit.
- A scene has actors, action, optional dialogue and lighting override, and
  numbered shots. Supported poses: stand, sit-seat, sit-floor, kneel, walk, lie,
  sit-cross-legged (P2 PoC).
  Shot types: wide, medium, close-up, over-shoulder.
- Approved geometry is authoritative for placement and camera composition.
  Reference-derived world-space lighting, exposure, softness, shadows, ambient
  fill and background color are retained on each version.
- Production data is version 2 under `visual_continuity_projects.state.production`.
  Legacy projects load and migrate in memory; persist only on save. Private
  owner-scoped JPEGs use Supabase Storage with RLS. See Architecture for paths.

## Reference and Flow rules

- The selected blocking frame is listed first by default. References are identified by
  exact filename, look and role, never by position or number. Accepted as
  production-ready after a manual Flow test of Scene 2 Shot 1; filename recognition and
  order independence in all scenes stay unverified. The 3×2 composition-neutral
  Environment Material Reference attaches when uploaded. Full Master Location
  is off by default, selectable per shot, and controls appearance only.
- Prop Assets have persistent IDs; approved location versions map each prop design
  to one or more root IDs plus descendants. Shared designs reuse one reference
  without changing instance transforms. The Assets tab owns isolated reference
  prompts and uploads. An uploaded or replaced image is in use at once, with an
  optional Use image / Don't use control. AI fills handheld form, size, grip and
  color; operator values always win.
- Analyzer supplies design groups and aliases in its existing response. Legacy
  versions resolve clear matches locally; ambiguity produces warnings. No
  additional AI call or individual geometry-root selection is required.
- Selected-frame depth-aware object/body-part observations drive semantic
  mapping. A single ordered attachment list supplies the inspector and prompt;
  only available and, for prop designs, approved visible references attach once.
  Preserve unique, number-free filenames, actual crop, identity and Unicode names.
- Setting, material and legend text follow the location's parts and what the shot
  shows (`environment.js`). Character geometry is always replaced by its one person
  and never becomes scenery. The material sheet controls appearance only.

## Current Studio UI

- Approved 3-pane Storyboard: scene/shot rail, 3D/final preview and controls,
  ordered Flow references/prompt/upload inspector. The workflow tab is saved
  in the project. The selected shot and preview tab are kept in localStorage.
- Analyze All processes two pending locations at a time; when none are pending,
  confirmed Re-analyze All replaces drafts while keeping earlier versions, which
  can be made active again.
- Dedicated full-width image drop/upload row; reference copy icons copy names
  without numbering. Individual downloads follow displayed names plus shot
  numbering; bulk ZIP contains Original 3D frames and uploaded final images.

## Terminal CLI and working agreements

- `npm run dev` starts the configured local Terminal CLI worker with Next.js. Standalone commands are `npm run terminal:worker` and `npm run terminal:worker:claude`.
- The provider, model and effort choice is shared by all admins and saved in `terminal_cli_settings`. A restarted worker takes the saved choice, which overrides `TERMINAL_CLI_PROVIDER`. The provider model picker supports custom IDs. Blank or malformed IDs and default effort use CLI defaults.
- One worker uses Codex or Claude Code (`TERMINAL_CLI_PROVIDER=codex|claude`,
  panel provider selector). Claude requires its own CLI login;
  `/image` is Codex-only.
- Ask before running any AI/worker job or making git changes. One AI request at
  a time. Never kill the user's `next dev`.
- Read the matching history before feature changes; stop and ask if a requested
  change contradicts a recorded decision. Keep explanations minimal.
- Working tree contains uncommitted Studio work; preserve it. Do not commit,
  reset, or regenerate existing project data without user approval.

## Change log (recent decisions)

- 2026-12-28: Director-Controlled Cinematography V1 accepted for production-pilot use, with interaction framing of several people as a known limit. A plan needs at least one shot in every scene.
- 2026-12-28: The director can ask for the camera side, height, framing, foreground and concealment of a shot. Approved by the user; replaces the rejections of camera-angle fields and of a field for wanted occlusion.
- 2026-12-28: Incremental development workflow is permanent (`AGENTS.md`): phases, targeted tests, one full suite per phase, a small shot benchmark, saved director outputs reused.
- 2026-12-28: Camera rules 3 for new shots: clearer views compared by measured visibility. Replaces "partial obstruction does not start the search".
- 2026-12-28: The AI Director gets six skills (craft as options, system facts as facts), and decides when the light changes. Supersedes "only when the narrative changes it". Approved for production pilot after a mixed A/B result.
- 2026-12-28: The 3D pipeline no longer drops or replaces parts of the director's plan silently. They are kept and reported. A landmark can be the subject of a medium or close-up when nobody has to be seen. Not checked with an AI run yet.
- 2026-12-28: The AI Director has creative authority; code checks feasibility and reports conflicts (`AGENTS.md`). `requiredIds` follows it: nobody is required that the director did not list.
- 2026-12-28: A shot can name the characters who must be seen (`requiredIds`), whatever its type and focus. Plans without it keep their frames. Supersedes "Required follows the shot's structure" alone. Not checked with an AI run yet.
- 2026-12-28: An automatic staging move stays on its side of walls. Without room there, the shot is Needs review.
- 2026-12-28: The director paces scenes and shots by narrative importance (`PACING_RULE`), without counts. Supersedes one scene per distinct action. Checked with one AI run on each of two stories; checkpoint closed. Still open: a medium or close-up cannot require two people.
- 2026-12-28: The Tools sidebar entry and `/tools` are for admins only. Each tool page keeps its own feature gate.
- 2026-12-28: Buddha Stories Assets, 3D Locations and Storyboard show their actions in the header with short names, without a toolbar row. Supersedes the shared Stories toolbar there.
- 2026-12-28: Storyboard thumbnails follow the Original / Semantic choice. They are drawn in a Web Worker that reuses places and one WebGL context, visible ones first; pictures are not saved between visits.
- 2026-12-28: A person can accept a shot with its Must fix problems ("Accept as is"). A frame that cannot be drawn cannot be accepted.
- 2026-12-28: Diagnosis results and AI proposals survive a refresh. They are kept in the browser per scene, until that scene or one it depends on is edited.
- 2026-12-28: An AI repair is approved shot by shot. An approved shot can carry its own character positions (`shot.staging`); kept shots do not change.
- 2026-12-28: Diagnosis and repair checks run in a Web Worker, so the page stays usable. Some large scenes still take over a minute.
- 2026-12-28: Diagnosis checks frames with the object-ID pass only and reuses the place and WebGL context. Results are unchanged; a camera problem takes about 3 s instead of 15.
- 2026-12-27: The Buddha Stories Script tab is a minimal text editor (bold, italic, heading) without screenplay blocks. The script is still saved as plain text, with Markdown marks.
- 2026-12-27: New shots search for a camera that shows everyone and every required prop, judged by the drawn shapes. Supersedes "only when fully hidden" and "cameras keep the primitives". Saved shots keep their camera.
- 2026-12-27: Generic root-cause resolution is a permanent rule for all development.
- 2026-12-27: Placements keep the storey of their landmark; another storey is Needs review.
- 2026-12-27: The side of a landmark is measured where its front faces, not along its own width and depth.
- 2026-12-27: Diagnosis and AI repair added to the Storyboard as an experiment that a person starts.
- 2026-12-26: Diagnosis comes before repair; only AI planning errors go to AI.
- 2026-12-26: Controlled AI Repair supersedes "the plan is never repaired". Proof of concept only.
- 2026-12-26: Must fix and Check cards replace the "Needs review:" line and the "Review warnings" list.
- 2026-12-26: A shot is ready only when its frame was drawn and checked. Failed frames, repeated
  characters, substituted poses and people off their planned surface are "Needs review". Project access
  isolation passed against a local test database only, not the live one.
- 2026-12-26: Staging searches the intended surface for an `on` placement before moving anyone off it. Supersedes the earlier limit to other placements.
- 2026-12-26: Analyze All runs two locations in parallel instead of one at a time, and a location analysis may take 10 minutes instead of 4. The worker needs a restart.
- 2026-12-26: Generic semantic color classification in production. Supersedes one green for vegetation and paths in the floor color.
- 2026-12-25: Selected shot and preview tab moved from the project to localStorage.
- 2026-12-26: Five P1 audit corrections: eyeline wording, full character descriptions, required props, blocking warnings and minimum character size. Accepted after closeout.
- 2026-12-26: A walker moved past what they head for keeps the planned direction; a resting prop is worded as already put down.
- 2026-12-26: Props can be put down with `rest`; the director may plan it before an action that needs free hands. Accepted provisionally.
- 2026-12-26: Staging stays beside the planned landmark when the exact spot does not fit; a failed placement is Needs review.
- 2026-12-26: Spatial continuity work paused and recorded as a known limitation.
- 2026-12-26: Buttress geometry fix approved as a scoped exception to the closed geometry phase.
- 2026-12-26: Location version outranks script wording, hand conflicts block their shot, and nearby landmarks are described.
- 2026-12-25: Order-independent reference mapping accepted as production-ready.
- 2026-12-25: Flow references are order-independent. Exported filenames lost their attachment numbers.
- 2026-12-25: Semantic Color is the default Storyboard preview, replacing Original.
- 2026-12-25: Flow prompt text now depends on the visible environment, with an explicit character-geometry rule.
- 2026-12-25: Medium Semantic Geometry V1 maintenance fix: classification no longer depends on the recorded primitive.
- 2026-12-25: Medium Semantic Geometry V1 completed at `c6630f1`, the new production baseline.

- 2026-12-25: Stable Visual Continuity baseline recorded after the first manual Flow test.

- 2026-12-25: Automatic by default. Uploaded object images and complete 3D locations are active at once; review is for unresolved problems only. Replaces the earlier approval rules.

- 2026-12-25: Terminal CLI provider, model and effort persist in the database across restarts.

- 2026-12-25: Added provider model presets and custom ID fallback to CLI default.

- 2026-12-25: Removed typed Terminal CLI commands. Use the panel controls.

- 2026-12-25: Terminal CLI panel exposes per-provider model and effort overrides.

- 2026-12-25: Shared Terminal CLI worker starts with local development and uses common npm script names.

- 2026-12-25: Visual Continuity PoC accepted. Production integration approved after isolated material persistence verification.

- 2026-12-25: Render-only architectural boundary PoC ready for review.

- 2026-12-25: Render-only lamp pilot ready for review.

- 2026-12-25: Required character visibility and reference consistency added; no AI run.
- 2026-12-25: Third AI director validation run with Claude on `ba34fd5`; results archived.
- 2026-12-25: Unsupported-action declarations, travel staging and dialogue language separation added after the second validation; no AI run.
- 2026-12-25: Second AI director validation run with Claude Code on an isolated copy; findings recorded, no code changed.
- 2026-12-25: Director and compiler continuity corrections committed as an intermediate checkpoint without an AI run.
- 2026-12-25: AI director validated once on an isolated pilot copy; findings recorded, no code changed.
- 2026-12-25: Handheld props get one approved reference shared by all locations; browser-tested and committed.
- 2026-12-25: Pilot P2 generic poses and handheld props approved and committed.
- 2026-12-25: Pilot P1 staging and camera corrections approved and committed.
- 2026-12-24: Spatial Relationship Prompt PoC approved for checkpoint with Architectural Semantic Color.

- 2026-12-24: Architectural Semantic Color and elevation shading validated.
- 2026-12-24: Semantic Color PoC implemented and validated.
  Session handoff compacted; older reasoning remains in feature history.
- 2026-12-24: Automatic prop-to-object grouping, Assets approvals, image drops
  and copy-name icons.
- 2026-12-23: Deterministic staging/camera validation, depth-aware reference
  mapping, structural review, named downloads and bulk ZIP.
- 2026-12-22: Generic versioned Studio production workflow and Storyboard layout
  approved; legacy location-specific workflow superseded.
