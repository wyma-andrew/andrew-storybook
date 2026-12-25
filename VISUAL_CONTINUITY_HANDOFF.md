# Buddha Story Studio V1 — production handoff

Updated 2026-12-22. Read AGENTS.md, ARCHITECTURE.md and history/3d-continuity-poc.md before editing. V1 ends at manually generated realistic Google Flow keyframes.

## Website workflow

Script-driven production workflow (new or empty Studio projects):

1. Write the narrative and select **Save narrative**.
2. Select **Extract characters, locations and key objects**. The existing Codex Worker/Terminal returns characters, script locations (each classified as supported royal audience chamber or unsupported, with a reason) and key objects. Restart the worker after pulling this change so it accepts the asset job input.
3. Reference assets list character and key-object prompts and filenames for manual Flow generation.
4. For each supported location: check the seated/standing characters, upload its Master Location JPEG, select **Approve Master Location and analyze**, inspect the 3D candidate and select **Approve and save 3D environment**. An approved location JSON can be imported instead. Unsupported locations show why and receive no environment; Forest and Palace are never substituted.
5. **Review environment and plan shots** opens that location's shot workspace. Generate the three-shot Director plan, approve the material/throne references when ready, export blocking PNGs and copy the ordered Flow prompts. Regeneration rewrites only that location's plan.

The worker can run with Codex (`npm run terminal:worker`) or Claude Code (`npm run terminal:worker:claude`, optional `TERMINAL_CLI_MODEL`); the panel is now called Terminal CLI, shows the active provider and accepts `use claude` / `use codex` (plus `help`, `status`, `connect`, `clear`) to switch without restarting. Claude Code mode has not yet been exercised with a live job.

Forest is available only through **Use Forest template instead** on an empty project; the Palace template remains in the Lab. Existing projects open in their original editors.

Earlier single-location workflow (still used by existing projects):

- Open **Buddha Story Studio** in the main menu ([production project list](http://localhost:3000/visual-continuity)). Production uses a separate initially empty `visual_continuity_projects` table. Original test project URLs redirect to the Lab; no test project records were copied. New projects start with a blank narrative, no characters and no approved location. The Tools grid contains Video Cutter and Voices.
- The [Visual Continuity Lab](http://localhost:3000/labs/visual-continuity) preserves the Palace PoC template and comparison controls, using separate `blocking_projects` records and shared stable components. Open directly when testing. Existing saved Palace and Bimbisara projects remain accessible in the Lab.
- Forest retains the existing script, character extraction, Director and predefined environment.
- For a new royal audience chamber, create a separate narrative-only project and save its script before location approval. Analyze the Master Location before character extraction. Select **Analyze approved Master Location** with an approved JPEG (up to 8 MiB). The existing authenticated Worker/Terminal performs one structured analysis and the compiler creates an isolated candidate. Inspect its 3D preview and assumptions before selecting **Approve and save location**. An already approved compiled JSON may be imported instead.
- Use the existing King/Minister character reference stand-ins, location material and throne asset controls. Prepare references manually in Google Flow, then mark the material and key object approved. These flags and filenames are project-local.
- Generate three Director shots against the approved location. Select a required blocking frame, export its PNG and copy the ordered Flow prompt. Attach the blocking PNG, visible character references and selected approved material/visible throne reference. The full Master Location image and prior realistic shot are excluded. Generate the realistic shot image manually in Flow.

## Saved Lab checkpoints

- [Original Palace Dialogue](http://localhost:3000/labs/visual-continuity/24151b03-76fd-43a9-a101-1776dd610dc6): original/Enhanced geometry and saved coverage remain compatible. Legacy Palace migration uses the deterministic Phase 4A snapshot.
- [Bimbisara Royal Audience Chamber](http://localhost:3000/labs/visual-continuity/4039ce1c-9535-4102-b819-aa7302b7782e): approved right-side inward-facing throne, three rear pillars, open floor and upper-left light. Both location reference approvals saved. Revision 6 contains the regenerated three START_ONLY/MICRO_MOTION shots with unchanged camera choices and actor marks. Use the existing approved King and Minister references as temporary identity stand-ins.
- Bimbisara reference filenames: Character-King.png, Character-Minister.png, Environment-Materials-Bimbisara-Audience-Chamber.png, Key-Object-Bimbisara-Audience-Chamber-Throne.png. The physical reference images and realistic keyframes are manually managed outside the app.
- Approved original Palace and Forest projects were not edited during finalization.

## Implementation map

| Files | Responsibility |
|---|---|
| lib/visual-continuity-studio.ts, app/api/visual-continuity/assets/route.ts, components/visual-continuity/StudioEditor.tsx | Script asset schema and merge, per-location approval, roles and plans, Studio UI |
| app/api/3d-blocking/location/route.ts, lib/dhamma-codex.ts, scripts/dhamma-codex-worker.mts | Existing worker analysis through authenticated website route |
| experiments/visual-continuity/palace-location-analyzer.mjs, bimbisara-location-analyzer.mjs | Semantic schema, hex normalization, bounded validation, isolated compilation |
| experiments/visual-continuity/palace-environment.js, scene.js, lighting.js | Deterministic box geometry, renderer, fixed shared lighting and visibility |
| lib/3d-blocking-project.ts, lib/api/blocking-project-routes.ts | Revisioned location approval, validation and persisted-state protection |
| experiments/visual-continuity/palace-director.js, lib/api/blocking-plan-route.ts | Geometry-derived audience chamber marks, three-shot Director and independent regeneration |
| experiments/visual-continuity/palace-references.js, components/visual-continuity/PalacePreview.tsx | Ordered Flow references, approvals and PNG export |
| components/visual-continuity/BlockingPreview.tsx, components/dhamma-video/DhammaCliPanel.tsx | Website candidate preview, approval and existing Terminal workflow |

The approved location snapshot is stored in `visual_continuity_projects.state` for production and `blocking_projects.state` for the Lab. PATCH compares the persisted snapshot and allows material/key-object approval flags without changing geometry, transforms, lighting or asset identities. The Director only writes its plan. The original Palace uses its established camera/actor coordinates; new chambers derive these from their floor, dais and throne.

## Verification

- Production isolation: Supabase migration created `visual_continuity_projects` with owner RLS, the existing feature gate and no seed rows. The authenticated website showed an empty production list at `/visual-continuity` and five unchanged Lab projects. A Lab project ID returned “Project not found” through the production API. Stable editors were moved to `components/visual-continuity`; the standalone experiment retains its sample wrapper. No project creation or AI job was needed for this verification.

- Production release: TypeScript and six existing visual-continuity tests passed. Blank ordinary creation and legacy Palace/Bimbisara state validation passed. A read-only website smoke check confirmed the main menu, Tools card removal, lab-specific controls, draft Master Location upload, saved Forest, Palace and Bimbisara shots, Bimbisara reference approvals, PNG export and Flow prompt controls. No production project records were changed. The existing authenticated Worker/Terminal analysis and candidate approval paths were retained without invoking new AI jobs.

- TypeScript check and six existing visual-continuity job tests passed.
- Existing Forest, Palace and Bimbisara state validation passed locally. Approval updates accepted, geometry/approved-location removal rejected. Existing Bimbisara analysis response passed the generalized compiler and location validator without another vision request.
- Website Bimbisara revision 3 → 6: both reference approvals saved and retained after reload; one successful Director regeneration through existing Codex worker after starting the offline worker. Location and remaining-state fingerprints match the earlier saved snapshot after normalizing reference approval flags. Regenerated shot categories, sizes, marks and frame strategies match the approved choices.
- Website Shot 03 Flow prompt lists five ordered references, with correct screen positions and camera-relative lighting. Export link has the proper PNG header, filename and 1280×720 dimensions. The in-app browser disallowed downloading the data URL, so local file saving was not independently confirmed.

- Script-driven workflow: `lib/visual-continuity-studio.test.ts` drives the production routes end to end with a mocked database and worker — save narrative, asset extraction, Master Location analysis (cached Phase 4D analyzer response), rejected approval of an unsupported location, approval, rejected geometry tampering and plan injection, approval flags, Director planning and regeneration (cached Phase 4D Director response) with unchanged geometry, locked roles, ordered Flow prompt with real character names, and re-extraction preserving approved geometry and plans. All 48 test files passed with TypeScript. No live AI request, database record or browser session was used; the Studio UI was not exercised in a browser.

## Known limitations

- Script-driven projects support only royal audience chamber dialogue between one seated and one standing character, three shots per location. Every other location type is reported as unsupported. Master Location images are not stored; an approved environment cannot be replaced in the app. Location classification and role assignment come from the AI and can be corrected only for roles.
- New locations are restricted to supported royal audience chambers: one floor, one raised dais, one inward-facing throne aligned along X, clear central floor and compatible camera bounds. Camera choices are a two-shot and two reverse OTS views. Two fixed dialogue roles/poses; Bimbisara seated placeholder leaves 11 cm foot clearance. No unrestricted 3D reconstruction or modeling.
- Box-based recipes approximate stone tiled floors, walls, pillars, steps, platforms and throne. Windows, ceilings, curved architecture and detailed carvings are omitted. Directional lighting and dimensions are inferred. The user must visually approve each candidate; one rejected analysis does not alter the project.
- The Studio and Lab retain the existing Movie Recap access gate; AI analysis and Director jobs additionally require the existing configured admin Codex worker.
- JPEG input only; manual reference image handling and realistic image generation in Flow. No fresh vision request was needed for the V1 verification.
- Video, TTS, timeline, AI video and Remotion are outside V1. The validated external micro-motion PoC remains available for later development:
  - [12-second Bimbisara preview](/Users/waiyanminaung/.codex/visualizations/2026/12/21/01a299b4-c6b7-7861-84a1-048c88d6adb7/Phase-4D/dialogue/Bimbisara-dialogue-12s-preview.mp4)
  - [6-second CSS subpixel jitter correction](/Users/waiyanminaung/.codex/visualizations/2026/12/21/01a299b4-c6b7-7861-84a1-048c88d6adb7/Phase-4D/dialogue/Bimbisara-Shot01-smooth-micro-motion.mp4)

Stop at V1. Further development requires a separate approved scope.
