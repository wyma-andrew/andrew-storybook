# Project memory — current decisions and session handoff

Read this first, then `ARCHITECTURE.md` and the relevant feature history.
Mandatory working rules are in `AGENTS.md`. Full reasoning, rejected options,
and earlier experiments are in `history/`, especially
`history/3d-continuity-poc.md` for Buddha Story Studio.

## Active handoff — Architectural boundaries (2026-12-25)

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
  visible-only Flow legend in `prompts.js`. Original remains default.
- Colors derive from project-wide character IDs and shared prop-design IDs
  (including fallback design groups); architecture uses category colors and vegetation is green.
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
  numbered shots. Supported poses: stand, sit-seat, sit-floor, kneel, walk, lie.
  Shot types: wide, medium, close-up, over-shoulder.
- Approved geometry is authoritative for placement and camera composition.
  Reference-derived world-space lighting, exposure, softness, shadows, ambient
  fill and background color are retained on each version.
- Production data is version 2 under `visual_continuity_projects.state.production`.
  Legacy projects load and migrate in memory; persist only on save. Private
  owner-scoped JPEGs use Supabase Storage with RLS. See Architecture for paths.

## Reference and Flow rules

- Attachment 1 is always the selected blocking frame. The 3×2 composition-neutral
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
  Preserve contiguous reference numbers, actual crop, identity and Unicode names.

## Current Studio UI

- Approved 3-pane Storyboard: scene/shot rail, 3D/final preview and controls,
  ordered Flow references/prompt/upload inspector. Workspace selection is saved.
- Analyze All processes pending locations sequentially; when none are pending,
  confirmed Re-analyze All replaces drafts while keeping earlier versions, which
  can be made active again.
- Dedicated full-width image drop/upload row; reference copy icons copy names
  without numbering. Individual downloads follow displayed names plus shot
  numbering; bulk ZIP contains Original 3D frames and uploaded final images.

## Terminal CLI and working agreements

- One worker uses Codex or Claude Code (`TERMINAL_CLI_PROVIDER=codex|claude`,
  panel commands `use claude` / `use codex`). Claude requires its own CLI login;
  `/image` is Codex-only.
- Ask before running any AI/worker job or making git changes. One AI request at
  a time. Never kill the user's `next dev`.
- Read the matching history before feature changes; stop and ask if a requested
  change contradicts a recorded decision. Keep explanations minimal.
- Working tree contains uncommitted Studio work; preserve it. Do not commit,
  reset, or regenerate existing project data without user approval.

## Change log (recent decisions)

- 2026-12-25: Automatic by default. Uploaded object images and complete 3D locations are active at once; review is for unresolved problems only. Replaces the earlier approval rules.

- 2026-12-25: Render-only architectural boundary PoC ready for review.

- 2026-12-25: Render-only lamp pilot ready for review.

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
