# Project memory — current decisions

The latest decisions only, for any assistant (Claude, Codex, ChatGPT) or person
starting a new session. When a decision changes, replace its line here and add
one line to the change log. Full reasoning and rejected options live in
`history/<feature>.md`; the code map lives in `ARCHITECTURE.md`.

## Visual Continuity: generic 3D (approved 2026-12-22, integrated MVP)

- 3D is a required step: location reference images → reusable 3D location →
  scenes staged in it → 3D shot previews → final image prompts.
- No special-case location types. The throne-room / King-Minister system is
  legacy and stays only for old projects.
- A 3D location belongs to a Location. It is built once from that location's
  images only (never from scene content), approved, and reused by every scene there.
- 3D location versions are kept. A scene stays on its version until the user
  chooses to restage.
- Geometry is generic parts. Kinds: ground, wall, pillar, platform, seat,
  door, tree, prop, roof, ceiling, beam, railing, opening. Preserve visible
  structural architecture and openings as actual gaps; omit fine decoration.
  No kind is required when absent from the reference.
- Each part also has these fields:
  - `shape`: box, cylinder, arch, stalk-cluster, canopy-tree or mass
  - `parentId`: for example a seat's back, canopy or footstool points to the seat
  - `frontDeg`, optional pitch and roll for angled geometry
  - `usable`: stand, sit, blocked or passable
  - `materialIndex`
  - `visibility`: visible, partial or guessed
- If the analysis is incomplete, a simple base (ground, plus a wall for
  interiors) is added and marked guessed.
- A Scene has: order, locationId, characters (0..N), action, optional dialogue,
  optional timeOfDay/lighting that overrides the location's lighting, and shots (1..N).
- Poses: stand, sit-seat, sit-floor (cross-legged), kneel, walk, lie. An
  unknown pose becomes stand, with a warning.
- Shot types: wide, medium, close-up, over-shoulder. They are computed from the
  characters and the geometry. The user can adjust yaw, height, distance and
  FOV. There is no free orbit.
- AI makes semantic choices only: part ID, pose and shot type. Code computes
  every coordinate. Staging picks parts by ID, never by "largest". Unsupported
  staging is resolved against compatible walkable surfaces, preferring nearby
  interaction positions. Any repair or unresolved contact is reported.
- Camera framing uses actual posed actor mesh bounds, subject-facing default
  angles and a consistent dialogue axis. It fits and validates the shot region,
  headroom, obstruction and actual location bounds. Nonzero saved yaw and
  explicit lens/offset controls remain available. These are runtime calculations
  using the pinned approved location and existing shot plan.
- Problems show as specific, fixable warnings. Architecture review reports
  visible partial or omitted major structural features before approval. Nothing
  is blocked. The unsupported-location gate is to be removed.
- Interior walls that meet the eaves under a pitched roof get an inferred,
  reported gable; other wall-to-roof gaps are only reported. Marked openings stay open.
- The analyzer returns measured image boxes for key parts; the compiler warns
  when their projected size or position disagrees. Scale is never auto-corrected.
- No hardcoded King/Minister, throne, Buddha-era or Bimbisara in the new code
  or prompts.
- New locations store reference-derived exposure, softness, shadow strength,
  ambient fill and background color in addition to existing world-space lights.
- The 3D fixes geometry, not materials.
  - The composition-neutral Environment Material Reference (a 3×2 sheet) is
    attached by default.
  - The full location photo is off by default and can be switched on per shot.
- Each Location has 1–4 reference images, each with a view direction. Location
  and character images go into owner-only private storage (a Supabase Storage
  bucket with RLS, added with `db push`).
- Data lives under a new key, `production` (v2), in the
  `visual_continuity_projects.state` column.
  - Old projects (palace, Forest, `studio` v1) still load.
  - They are upgraded in memory when opened and written only when the user saves.
  - After a code rollback, v2-only edits are not visible.
- Phases, one commit each:
  - P0: throwaway spike.
  - P1: one scene works end to end in the browser.
  - P2: location reuse, versions and lighting.
  - P3: cameras.
  - P4: more poses and staging.
  - P5: location part editor.
  - P6: references, prompts and cleanup.
- Studio tracks the current workflow tab, selected shot and preview tab in
  the server project state. Analyze All runs pending locations sequentially
  and becomes a confirmed Re-analyze All when none are pending;
  individual reference and rendered images have direct download actions.
- Download names follow the reference list plus scene and shot numbers, never
  internal IDs. Individual download icons sit alongside their reference rows;
  filenames preserve Unicode names. "Download all (ZIP)" packs every shot's 3D frame and any
  uploaded final image; character images and material sheets are not included.
- Storyboard workspace uses approved Layout A: scene/shot thumbnail rail,
  central 3D and final-image preview with camera/staging controls, and a
  Flow production inspector for ordered references, prompts and uploads.
- Status: P0 palace front and side Flow tests passed the user review. The user
  approved proceeding straight to the full generic production workflow without
  additional P0 experiments. The production editor and private reference bucket
  are integrated; the updated local Codex worker started and reports ready.
  Full-story AI/Flow output has not yet been tested.

## Terminal CLI worker

- One worker runs either Codex or Claude Code, chosen by
  `TERMINAL_CLI_PROVIDER=codex|claude` or the panel command
  `use claude` / `use codex`. The UI calls it "Terminal CLI".
- Image generation (`/image`) is not supported under Claude.
- The `claude` CLI needs its own sign-in (`claude auth login`). Programs
  started inside a Claude app session cannot use the app's sign-in.

## Working agreements

- Ask before running any AI or worker job. One request at a time.
- Ask before any git change. Never kill the user's `next dev`.
- Before changing a feature, read its `history/` file and stop on conflicts
  (see `AGENTS.md`).

## Change log (one line each, newest first)

- 2026-12-23: Moved the blocking frame download into its reference row and preserved Unicode reference filenames.

- 2026-12-23: Approved and implemented deterministic staging/contact, pose-aware shot framing, dialogue angles and projection/obstruction validation on existing plans.

- 2026-12-23: Download names follow the reference list; added Download all (ZIP) for shots.
- 2026-12-23: Analyze All becomes a confirmed Re-analyze All when no location is pending.
- 2026-12-23: Added wall-to-roof closure and warnings, image-anchor scale checks, interior bounce light and plain balustrades.
- 2026-12-22: Approved preserving major architecture and openings, generic pitch/roll, configurable world-space lighting and pre-approval structural warnings.

- 2026-12-22: Matched Studio navigation and toolbars to Stories; added persisted workspace selection, sequential Analyze All and image downloads.

- 2026-12-22: Approved Layout A, the three-pane Storyboard production workspace.

- 2026-12-22: After two palace Flow tests, proceed to the complete generic production MVP with manual Flow rendering and result upload; the remaining P0 tests are skipped.

- 2026-12-22: Added the six part fields after the P0 spike showed seat parts and bamboo being guessed from names.
- 2026-12-22: Generic 3D direction approved; replaces the special-case audience-chamber system, Master-photo-off rule kept as default-off toggle.
- 2026-12-22: Terminal CLI can run Claude Code as well as Codex.
