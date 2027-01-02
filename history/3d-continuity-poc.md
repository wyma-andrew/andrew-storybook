# 3D visual continuity proof of concept

Covers: `lib/production-3d/`, `components/visual-continuity/`, `app/(app)/visual-continuity/`, `app/api/visual-continuity/`, `experiments/visual-continuity/`, `app/(app)/tools/visual-continuity/`, `app/(app)/labs/visual-continuity/`, `app/api/3d-blocking/`, `lib/3d-blocking-planner.ts`, `lib/3d-blocking-project.ts`, `lib/visual-continuity-studio.ts`, `supabase/migrations/20261219160000_blocking_projects.sql`, `lib/dhamma-codex.ts` and `scripts/dhamma-codex-worker.mts` (blocking endpoint).

## 2026-12-19 — Test spatial continuity in a standalone scene

Build a fixed Three.js forest and one movable primitive human, driven by JSON shot transforms and camera presets. Use actual camera projection and depth testing to determine visible landmarks. The rock, trees and light are created once. Export only the rendered camera canvas so the reference can be reused independently.

The experiment is isolated from the Stories workflow because the immediate question is whether shared world coordinates produce coherent keyframes. AI generation, production editing and persistence were excluded from the test. Primitive walking poses are sufficient to establish the character's direction and position.

## 2026-12-19 — Open the preview from Tools

Expose the existing scene and controls at `/tools/visual-continuity`, using the Movie Recap access flag already used by other local tools. Reuse the same preview component for the standalone entry so the website and exported keyframes cannot drift. It remains independent of story projects and needs no database schema or API.

## 2026-12-19 — Phase 2 script-driven blocking

The user extended the original experiment to AI-assisted planning. The existing forest transforms are now read from a master location registry. The planner requests semantic waypoint and landmark IDs, pose and camera preset from the existing OpenAI integration, then deterministically resolves coordinates and consecutive shot endpoints. The mock planner offers the same pipeline without credits. A real AI planning call returned all four intended beats.

Measure character framing, camera-relative direction and major landmark visibility using a second object-ID depth render and camera transforms. These measurements drive the Google Flow prompt, including references, visible/off-camera landmarks, and exact scale. Do not ask the LLM to invent world coordinates or visible objects; it cannot know actual camera geometry. Rejected manual landmark hiding and regenerating the forest per shot. The 320×180 mask measures visible pixels; bounding-box frustum intersection conservatively distinguishes occluded from out-of-frame objects. Existing approved visual references can be attached in Flow. No image generation or animation was tested.

## 2026-12-19 — Use Dhamma CLI for script planning

The user requested the signed-in Dhamma CLI instead of direct OpenAI API billing for the 3D blocking planner. Supersedes the Phase 2 API provider decision above. The shared worker runs the existing semantic beat schema as a separate blocking job with the existing admin access, login and single-job lock. The shared CLI panel logs progress. Failure is surfaced, with the local mock planner available; there is no automatic API fallback. Previously exported keyframes retain their original provider provenance.

## 2026-12-19 — Lock the reference camera

The user approved preset-only camera control. Free orbit, zoom and pan are removed so the preview, measured framing and exported reference use the same intentional shot composition. Wheel and touch scrolling belong to the page.

## 2026-12-19 — Navigate shots beside the preview

Previous and next chevrons call the same shot selector as the shot cards, so the selected camera, prompt and frame stay in sync. Disable at the sequence boundaries. The controls sit outside the rendered canvas and therefore do not appear in PNG exports.

## 2026-12-19 — Shot thumbnail carousel

Replace the text-only shot cards with a preview-adjacent rail of low-resolution snapshots from the existing renderer. Center and highlight the selected item as the chevrons or thumbnails change shots. On small screens the rail scrolls horizontally. Thumbnails are transient UI data and never included in the plan JSON or reference PNG. The renderer uses fixed 1280×720 drawing-buffer dimensions while CSS sizes the canvas to its container, preserving full frame composition when the rail reduces available width.

## 2026-12-19 — Use Embla for the thumbnail carousel

The user requested a maintained carousel package. Embla handles snap alignment, pointer dragging and responsive axis changes, replacing custom scroll centering. Thumbnail selection and preview navigation share the same shot state.

## 2026-12-19 — Contain thumbnail scrolling

Use Embla’s built-in `keepSnaps` containment so a short thumbnail list starts at the top without blank leading space. When the list overflows, center when possible while keeping the first and last edges within the viewport. When all slides fit, Embla exposes one snap; the app retains independent shot selection so chevrons still work.

## 2026-12-19 — Saved projects and character identity extraction

The user approved persistence and requested a character asset extraction step before planning. Supersedes the earlier no-persistence constraint. A new owner-scoped `blocking_projects` table uses the same Movie Recap feature gate and revisioned JSON state for the narrative, extracted visual identities, semantic shot beats, selected shot and camera preset. It is separate from the dormant earlier `buddha_projects` schema and its different access flag. Persist the semantic data rather than PNGs or derived prompts; reproduce thumbnails and prompts on open. Extraction and planning autosave, while script edits and camera selection use Save Project. Concurrent edits are detected through the revision.

Codex extracts every distinct character with identity details. Assign persistent UUIDs and reuse prior identity fields for matched IDs/names on re-extraction. Character reference prompts are assembled from the stored descriptors with fixed studio instructions, and every planned shot selects an extracted character ID. One primitive primary actor per keyframe remains the visual scope; track each actor's previous waypoint independently when switching actors. No automatic image or model generation was added. Real Codex extraction and planning returned the same character ID across the four sample shots.

## 2026-12-19 — Share the Stories character prompt conventions

The character reference copy now uses the existing `withAssetContext` injection order, Sacred Historical Drama human-rendering style, and a dedicated single-front-view preset sharing the Stories character continuity sentence. A structured CHARACTER / optional KNOWN IDENTITY / IDENTITY LOCK / WARDROBE LOCK / VARIABLE block is composed from the saved descriptors. Keep the approved single full-body, white-background neutral studio view, so the multi-view Story preset, scene gaze tail and environment styling are inappropriate. Existing stored identities receive the new copy structure without regeneration.

Codex extraction shares the character-only Buddha-era and celestial appearance rules with Stories, plus the structural identity/wardrobe requirements adapted to the existing fields. Canonical English identity is optional metadata, separate from the script name and persistent UUID. Re-extraction preserves matched identity fields. Location/world rules and multi-look modeling are outside the mini PoC scope.

## 2026-12-19 — Separate still keyframe from shot action

Keep the complete narrative beat in structured shot data for future motion prompts. Compose the still-image prompt from the exported pose and position, identify its start/middle/end phase (the current renderer blocks the end), and retain the measured camera geometry, orientation and landmark visibility. The prompt uses the neutral visible placeholder expression and a frozen walking or standing pose, so a temporal narrative cannot introduce contradictory instructions.

The prompt panel lets the operator indicate whether an approved character reference is attached in Flow, per character, because attachments happen outside this app. Attached mode names the character and anchors identity to Reference 2, while fallback mode includes the saved detailed descriptors once. UUIDs remain in the structured plan. Exported prompts use the same selected reference mode.

## 2026-12-19 — Align reference filenames and prompt names

The three reference roles use shared filename generation in prompts and UI. Blocking exports use Shot-NN-Blocking.png for the planned camera and include a camera suffix for an alternate preset. Character Assets suggest a filesystem-safe filename based on the character name (with an ordinal for colliding names), and the optional forest image has a fixed filename. Copy Filename helps the operator name externally generated images. No internal character UUID appears in the filename or Flow prompt.

## 2026-12-19 — Supply the location reference prompt

The optional Location-Forest.png reference needs a reproducible source prompt. Add a Location Asset card derived from the fixed forest registry with a canonical eye-level entrance view, path width, landmark placement and photoreal surfaces. The operator generates the empty forest reference in Flow and saves it under the suggested name. Shot prompts still use it only for appearance and lighting; the exported blocking image determines camera geometry.

## 2026-12-19 — Final start/end workflow and reference priorities

Supersede the end-only preview with Start Frame as the default and End Frame as a per-shot selection. Use existing per-character consecutive waypoints and walking/standing poses: start uses the preceding supported pose when available, and the stop beat starts in a walking pose when it moves before stopping. Start cameras translate the planned end-camera position and target by the endpoint offset, preserving comparable framing for the same preset. No middle frames or trajectory generation. Persist the selected frame, camera and optional environment reference as per-shot JSON settings; old projects default to Start and no environment reference. Re-render and remeasure the affected frame on selection, and export the matching image, filename (including phase) and prompt.

The blocking image is the strict composition authority for characters, path and existing major landmark IDs. Allow natural changes to ordinary vegetation and surface appearance. Still prompts only include the selected visual state, direction, approximate character height and relevant visible/hidden landmark relationships. Keep exact camera geometry, coordinates and distances in exported structured data. The approved character reference defaults on, approved environment reference defaults off per shot, and the same ordered attachment list generates both the UI instructions and prompt numbering. If the character image is omitted, the environment reference becomes Reference 2 when enabled.

## 2026-12-19 — Commit shot selection before rendering

Selection handlers previously changed the imperative WebGL scene before React committed the selected shot/settings and cached observations, creating a window where the canvas and copy/export metadata could disagree. Drive the active render from committed draft selection, cancel superseded renders, and gate the prompt and export until the measured frame matches the selected shot, phase and camera. Programmatic Embla synchronization does not feed selection events back into the project. Reapply the verified frame before PNG export. A targeted Shot 2 Start smoke test with a standing start, visible rock and matching clipboard/export filename passed without AI calls.

## 2026-12-19 — AI Director production strategy

The existing Codex shot-plan schema now recommends START_ONLY, END_ONLY or START_END, an AI_VIDEO or MICRO_MOTION production type, and a concise reason based on surrounding beats and minimum image-generation requirements. START_END requires AI_VIDEO. Recommendations are stored in the original beats; existing saved beats without director fields retain the legacy single-start default. Per-shot settings hold optional strategy and visual-type overrides and preserve manual preview frame selection. New END_ONLY shots open at End while START_ONLY and START_END open at Start. Bulk prompt/JSON exports include the required production frame(s), and the renderer restores the selected preview after measuring missing endpoints. For START_END, an optional approved realistic start image can be attached to the end prompt for identity and material continuity while the end blocking image remains composition authority.

## 2026-12-19 — Separate planning and production controls in the UI

The script, reference assets and shot plan now have separate workflow views. Reopen a saved plan directly at its shot workspace; successful extraction and planning advance to the next view. Asset prompts expand on demand, while filename and prompt copying remain immediately available. The shot workspace groups frame and camera selection with the preview, puts export actions close to their scope, and presents director overrides as an expandable setting. The thumbnail carousel and renderer stay mounted across views to preserve the selected frame and verified render. The recommendation, generation, reference attachment and persistence semantics remain as previously decided.

## 2026-12-19 — Remove local mock extraction and planning

The user confirmed the mock workflow is unused and requested complete removal. Supersedes the local mock fallback in the Phase 2 and Dhamma CLI entries. Both generation operations now require the existing Codex CLI connection; remove the synthetic character generator, rules-based beat generator, mock UI actions and fallback error guidance. Keep the historic provider value accepted in saved project JSON so existing projects can still be opened, edited and exported without re-generation. The standalone Vite entry can no longer generate without the signed-in app.

## 2026-12-19 — Director shot size and reusable master location

The existing director pass selects wide, full, medium or close-up framing according to narrative intent, action, emotion and neighboring shots. The renderer resolves the selected size through preset camera distance and aim; camera direction controls remain preset-only, and legacy beats retain their original camera geometry. Measurements of the selected blocking frame's visible character bounds remain the approximate scale authority for image prompts, including cropped or occluded views. The existing per-shot environment attachment now explicitly supplies the reusable Master Location Reference for appearance, vegetation density, materials, architecture where present and lighting. Its filename, saved toggle and dynamic attachment numbering stay the same. Blocking retains spatial and perspective authority, and prompts preserve physically plausible relative sizes and allow natural non-critical variation. No multi-character or building renderer is introduced.

## 2026-12-19 — Composition-neutral environment appearance reference

The user's Google Flow experiments found that a full master location establishing image could override blocking composition, path orientation, perspective and character scale. Supersedes the canonical entrance view in the location reference decision and the Master Location Reference role name. Generate one composition-neutral Environment Appearance Reference per location with representative materials, vegetation density, regional character and lighting. Exclude prominent paths, vanishing points, establishing compositions and story-specific landmark arrangements. The shot prompt assigns all spatial authority to the 3D blocking and uses the appearance reference only for environmental appearance. Retain the existing filename, per-shot attachment toggle and ordering so earlier assets remain usable without automatic regeneration.

## 2026-12-19 — Environment reference filenames

Use Environment-Forest.png as the suggested filename for new appearance assets. Existing attached references lacking a filename setting retain Location-Forest.png, and the operator can select either filename for the shot. Persist the optional filename in existing per-shot JSON and use the same resolution in prompt and attachment exports. Retain the legacy filename without renaming or regenerating any external image.

## 2026-12-19 — Default to approved environment appearance

The fixed forest location has one explicit project-level approval flag for the externally generated Environment-Forest.png asset. It remains false for old projects and cannot be inferred from a copied prompt or an attached legacy location image. Shots without a saved environment attachment preference inherit the approval and the new appearance filename. Existing true/false preferences and explicit filename selections remain authoritative. Camera, frame and shot navigation do not materialize an inherited default into saved shot settings. Both preview and production exports resolve attachment options from the same approval and override logic.

## 2026-12-19 — Environment Material Reference only

The user confirmed that their manual Google Flow experiment with a 3×2 sheet reduced spatial composition leakage compared with both Master Location and Environment Appearance images. Supersedes the appearance image generation and active filename selection decisions. Compose one material sheet from the existing location description and style, requesting six relevant close-up samples without spatial composition. Only Environment-Materials-Forest.png can be attached in the active workflow, and a distinct material approval flag prevents older appearance approvals from enabling the new asset. Existing legacy filenames and approvals remain valid saved data. Existing manual OFF preferences are preserved; a legacy ON preference can inherit the newly approved material but cannot attach or impersonate an old image. Explicit material ON/OFF choices override the default. The sheet grid, panels, borders and sample arrangement must never appear in a generated cinematic shot. The fixed location geometry, shot framing and other reference roles are unchanged.

## 2026-12-20 — Phase 3A indoor dialogue validation

Extend the earlier single-actor forest scope with an explicitly seeded Palace Dialogue PoC project. The palace scene stores room, platform and throne dimensions, independent actor world positions, orientations and seated/standing poses, and one wide camera in the existing revisioned project JSON. Reuse the Three.js renderer and canvas PNG export, separating camera application from the palace actor construction. The palace preview is fixed and read-only for this phase. The existing forest semantic planner, director, material attachments and frame workflow stay on their established paths. The seed requires no AI extraction or planning. Additional camera coverage, editable poses and production prompt integration are deferred to later phases.

## 2026-12-20 — Phase 3B dialogue camera continuity

Add two deterministic OTS camera presets to the saved Palace Dialogue PoC via its existing revision-checked update. Preserve the original wide camera and all persistent actors and room geometry. Both OTS cameras remain on the wide camera's side of the conversation axis; offset the King camera around the tall throne back to reveal the seated foreground silhouette. Apply camera transforms only when switching views. The palace screenshot link uses the shared renderer's full-resolution PNG data. No director or prompt integration.

## 2026-12-20 — Phase 3C multi-character references

Seed separate persistent fictional King and Minister descriptors in the existing project state using the established character reference composer, filename and attachment switches. Reuse the 3×2 environment material composer with the indoor palace palette and its distinct material approval. Shot 01 plans all four attachments before manual generation; the material approval stays false until the operator approves the generated sheet. Each selected reference receives its contiguous number in one ordered list used by both UI and Flow prompt. Bind character references to explicit placeholder identity, pose and screen position; use descriptive identity fallback when a reference is omitted. The blocking image retains spatial and pose authority and the sheet supplies appearance only. No automatic generation or director changes.

## 2026-12-20 — Shared location lighting

Extract the existing fixed renderer lighting values into location-level profiles in `experiments/visual-continuity/lighting.js`. Preserve the existing shared ambient, key, shadow and tone-mapping settings and each location's original light position. Keep the Palace light target at the world origin and make the existing default exposure explicit. Derive the key source and opposite ground-shadow directions from the selected camera's horizontal basis, so reverse OTS descriptions change with viewpoint while world-space lighting remains fixed. The Palace blocking image controls lighting and shadow geometry; the material sheet supplies surface appearance only. Do not infer windows, extra lights or beams. The saved scene and camera data remain unchanged.

## 2026-12-20 — Palace reference checkpoint

Use the selected frame's existing object-ID depth pass to determine visible actor placement, crop and visible key-object placeholders, replacing hard-coded per-shot screen mappings. Compose concise actor identity and wardrobe descriptions alongside the dynamically numbered attachments. Retain the fixed lighting state and describe only its camera-relative light and shadow direction in natural language. The blocking controls geometry and lighting; character, material and key-object references supply their respective appearance details. Seed the throne as a location-specific key-object asset with the base, seat and back measured as one object; persist its independently approved attachment in project JSON and include it only when visible. A Master Location can inform the manually generated object design, with no automatic Master Location attachment. Older Palace projects start with unapproved key objects; no Forest director, material or frame behavior changes.

## 2026-12-20 — Master Location-driven Palace environment PoC

Use the supplied approved Master Location and isolated throne image as visual design sources for a second procedural Palace environment. Maintain the original scene data and actor contact surfaces, camera presets, shared lighting and object-ID visibility grouping. The enhanced renderer builds stacked square sandstone pillar bases, capitals and carved bands, warm plaster walls, stone slab floor/platform/step, and a hardwood throne with a recessed paneled base, carved pointed-arch backrest and armrests at the existing seat. Original and Enhanced are preview-local variants, and the matching blocking PNG and Flow attachment filename distinguish the enhanced version. The reference images are used as design guidance without external meshes, texture generation or automatic composition references.

## 2026-12-21 — Phase 4A persistent location specification

Persist the Enhanced Palace as a version 1 location snapshot in the existing revisioned project JSON, independently of the actor and camera coverage data. The prior procedural box construction seeds the stored element/part dimensions, transforms and materials exactly; the renderer consumes these values directly. This supersedes the preview-local environment selection and unstored Enhanced geometry. Original remains the default for legacy projects until an environment or other project setting is saved. Save environment selection and location together; reopening reconstructs the same geometry and lighting. Move Palace material and key-object approval flags into the associated location assets on migration, preserving the user's existing flags. The approved Master Location and throne design source are associated by filename; the independently approved Flow throne attachment remains under user control. Master Location is never attached automatically. Reuse the existing project revision and RLS instead of adding a second persistence system. Version 1 is Palace-scoped with box geometry, shared fixed lighting and external manual reference images; cross-project sharing, general modeling and AI analysis/planning are deferred. Forest state is unchanged.

## 2026-12-21 — Phase 4B.1 semantic Palace plan and compiler

A compact, versioned semantic input describes the room, stable element IDs and visibility groups, world transforms, dimensions, wall materials, stone tile grids and palettes, four pillar instances, and the three throne components. The existing procedural recipes expand the elements deterministically into the 330 box parts of Location Specification v1, with the same lighting and asset metadata. Seed and legacy migration use this compiler; already saved v1 snapshots remain authoritative. The sample carries the approved reference flags used in the Phase 4A baseline, while project creation and legacy migration use their existing approval values. Reject per-box plans as semantic input because repetitive floor, pillar and throne details can be computed locally. Retain room depth 7.2 (side-wall span from z=-3.6 to +3.6) separately from the 14-deep floor (z=-7 to +7). The front of the hall is open and the wide camera at z=6.5 would otherwise lose floor coverage. Do not derive or clip the floor to the nominal room bounds. Palace v1 recipes have fixed detailing and the existing saved-state validator is Palace-specific; general location analysis, arbitrary topology and modification of an approved saved location remain deferred.

The original Phase 4A snapshot and compiled output were structurally identical, including IDs and all approval flags. The isolated Shot 03 A/B render used the unchanged renderer, camera and actors, and produced byte-identical PNGs, identical visibility observations, and identical Flow prompts and attachments. No project persistence was invoked.

## 2026-12-22 — Phase 4B.2 single-image Palace analyzer PoC

Use the existing OpenAI client and configured vision model for one high-detail structured image request with SDK retries disabled. Give the model the supported semantic geometry kinds, coordinate convention and fixed procedural recipe constraints, without the previous Palace layout. The analysis estimates a camera and lighting as well as semantic elements and records uncertainty about inferred scale, hidden geometry and unsupported details. The application owns location identity, visibility groups, asset association and approval flags; only the approved Master Location is marked approved for this isolated candidate. Validate finite transforms, positive dimensions, unique IDs, material values, supported kinds, tile grids, and bounded part count before and after compiling. The candidate lives outside project persistence and cannot replace the approved location.

The one GPT-5.4 mini response estimated a 10.4 × 4.8 × 10 m hall and four pillars, left-side throne dais, step and three throne components. Strict semantic validation initially rejected a missing step tile grid. Fill just this omitted field with the existing single solid-block step recipe (1 × 1, platform palette) and retain the original model response and failure separately. Offline validation then passed for 13 elements and 509 parts; no additional API request was made. The single visual comparison showed coherent overall relative placement but cropped the dais, left pillar tops disconnected from the wall height, and failed to match the actual material colors and shadow pattern. In particular, valid decimal RGB integers generated by the model included saturated reds and greens despite the reference's sandstone/wood palette. Numeric validity alone is insufficient for visual fidelity. The ceiling and surface texture remain unsupported, and the lighting is an approximate directional key and hemisphere fill. No change to the compiler, approved location, renderer or shot planning was made. The experiment supports semantic spatial inference with local validation, but the result is a candidate awaiting human review.

### Isolated material and lighting correction check

Reuse the approved semantic palette and light colors, intensities and exposure in a copy of the AI candidate, retaining the AI key position and target. Preserve the original camera and all 509 compiled box transforms/dimensions exactly. The single comparison restores coherent wood and sandstone colors and softens shadow contrast, although the shadow placement, missing ceiling and cropped platform remain. The nominal throne seat is offset forward by 0.4 m relative to the base, overhangs the base by 0.36 m, and intersects its top by 0.05 m. Its backrest has a 0.22 m nominal gap to the seat and intersects the base vertically by 0.28 m. These are alignment findings for later review; leave geometry and approved project intact.

## 2026-12-22 — Phase 4C Palace dialogue Director

Use the existing signed-in Codex worker's structured blocking-plan job, single-job lock and shared terminal, with a Palace mode that sends compact approved element bounds, actor contact marks and supported camera/framing choices. Only the exact Phase 4A approved location geometry and lighting are eligible; the separate Phase 4B.2 analysis candidate cannot be planned against. The King stays seated on the throne with the correct support and orientation, while the Minister can select safe ground marks along the same dialogue axis. Both maintain mutual facing. Resolve camera parameters from the established coverage on the same side of the axis, bounded framing adjustments and actor marks; shot sizes are approximate within the preset cameras. Reuse the existing frame strategy and visual type enums, require consecutive mark continuity and a distinct endpoint for START_END with AI_VIDEO. Movement is represented by endpoint positions with the supported standing pose, not an animated walk.

Store the Director choices as a separate optional `palaceDirectorPlan` in revisioned project JSON. The existing planning route reads the owned saved project and writes only that field with a revision check, preserving location, approvals, character data and original camera coverage on both planning and regeneration. The preview can switch between original and AI Director coverage; shot/frame selection updates existing actor transforms and the camera, with measured visibility and matching Flow filename. Existing Forest planning and legacy Palace data retain their paths.

The isolated candidate copied the Phase 4A location/approvals and legacy coverage, then ran one planning and one regeneration through the signed-in worker. Both produced three validated shots; saved revisions 5, 6 and 7 had structurally identical location specifications, lighting, approvals and all other state. The final plan selected FULL two-shot, MEDIUM King OTS and MEDIUM reverse OTS, all START_ONLY / MICRO_MOTION, with the Minister's center mark held throughout. The final three frames rendered against the approved snapshot. No Flow generation or paid API request was made.

## 2026-12-22 — Phase 4D Bimbisara independent location candidate

Prepare a separate script-only Bimbisara audience-chamber draft. After approval of the new empty chamber image, use the existing signed-in Codex worker's structured job and single-job lock to analyze that image once, with no prior Palace coordinates in the prompt. Reuse the semantic schema and compiler; accept hexadecimal colors in the worker response and convert deterministically to RGB integers. Application-owned metadata associates the new approved Master Location filename while material/key-object references await their own approval. Preserve the right-side throne and raised platform, left-facing throne orientation, three rear pillars, central floor and upper-left light. Use a low left wall to approximate the window sill without building unsupported window openings or ceiling geometry. Align throne contact surfaces using the inferred platform/base positions and component dimensions: base bottom meets platform top, seat and back bottom meet base top, seat rear face touches back front face. Reject incompatible dimensions. This corrects two inferred X positions by 0.01 m and normalizes the rotation, without using the prior Palace layout.

One worker response compiled into 14 elements and 375 box parts. Offline reproduction and nominal throne contact checks passed. The matching camera estimate is too distant compared with the reference, exposing the missing ceiling and open above-wall regions; the front-oriented step and strong pillar shadows also differ from the photograph. The layout and restrained sandstone/dark wood colors are suitable for visual review as an isolated candidate. Do not persist it into the project or initiate shot planning until the user approves the preview.

### Approved Bimbisara spatial dialogue blocking

The user visually approved the Bimbisara candidate only for spatial dialogue. Import the exact compiled v1 snapshot into the separate empty narrative draft using the existing revision-checked project PATCH, deriving the initial dialogue scene and temporary King/Minister placeholders on the server. Record the limited approval separately from the Master Location image approval. The approved snapshot, material and key-object pending approvals are retained without alteration. Supersedes the Phase 4C eligibility restriction for this explicitly approved Bimbisara location only; the original Palace checks and Forest path remain unchanged.

Resolve the King's seat-contact position from the saved seat, with inward -X facing from the throne, and the Minister's +X facing and three safe floor marks derived from the platform edge and seat axis. Use the existing Director schema and frame strategy validation; compute two-shot and reverse OTS cameras relative to these actor marks, with their positions on the same side of the conversation line and within the saved floor bounds. The approved seat is 0.56 m above its support platform; the existing seated placeholder requires 0.45 m, so preserving seat contact leaves 0.11 m foot clearance. Head pitch is fixed and the existing renderer supports only approximate lens-based shot sizes. Preserve these limitations for the visual review rather than modifying the location or introducing new pose geometry.

The existing Codex worker generated three shots in one job from the saved narrative: FULL two-shot and two MEDIUM OTS views, each START_ONLY / MICRO_MOTION, with the Minister at the center mark throughout. The saved project advanced from revision 2 to 3; location and all non-Director state deep-equal the initial approved snapshot. All three final frames were inspected; left/right placement, seat contact and 180-degree camera continuity were retained, with hard pillar shadows and missing window/ceiling details from the approved candidate. No new AI image or Flow generation.


## 2026-12-22 — V1 finalization for manual Flow keyframes

Reuse the authenticated Codex Worker/Terminal from the empty project editor to analyze an approved JPEG Master Location. Validate the structured hexadecimal palette and bounded semantic plan, compile existing recipes, and show an isolated camera preview with inferred assumptions. Explicit visual approval imports the compiled snapshot into a narrative-only draft; the analyzer never writes project state. Keep the prior JSON import for approved candidates. Supported chambers have an axis-aligned floor and raised dais, one inward-facing throne on either X side, and clear dialogue marks. Retain the legacy Palace branch, its original coordinates and exact saved Bimbisara floating-point transforms. Avoid additional geometry recipes and generic scene editing.

Enable the existing reference approval and visibility-aware Flow controls for approved chambers. References are manually managed filename associations; the Master Location and previous realistic shots are not automatic attachments. Preserve the persisted approval scope and geometry, transforms, materials, lighting and asset identity in revision-checked PATCH requests, allowing material and throne approval flags to change. Director regeneration updates its separate plan only. Forest compatibility and Palace's original coverage and migration are preserved.

V1 ends with manually generated realistic stills in Google Flow. The earlier external micro-motion preview and CSS subpixel correction remain separate artifacts; there is no Remotion or video integration. No new asset generation or vision analysis was run during finalization. The Bimbisara revision 3 to 6 website check saved the two approved reference flags and regenerated one three-shot Director plan using the existing signed-in worker. The saved location fingerprint (with approval flags normalized) and remaining non-Director state matched revision 3; all three camera categories, shot sizes, marks and START_ONLY strategies matched. Reload retained approvals. Shot 03 exposed the correct five ordered attachments and a 1280x720 PNG payload. The in-app browser blocked its data-URL download; regular browser file saving was not confirmed.

## 2026-12-22 — Blank new project

Start ordinary saved projects with an empty narrative and no references. The Forest material prompt becomes available once character extraction produces identities; previously approved material references remain visible. Keep the explicitly named Palace Dialogue PoC template and standalone experiment sample script available for their intended demo use. Do not migrate existing saved narratives.

## 2026-12-22 — Buddha Story Studio production release

Expose V1 as Buddha Story Studio using the existing project URLs and persistence. Ordinary creation starts with blank narrative, characters and location; retain the explicitly seeded Palace template and legacy coverage/environment comparisons through the separate Visual Continuity Lab route. The production workspace shows saved Director coverage when available and existing legacy shots otherwise. For a newly approved chamber, show the approved blocking before planning and expose production frame export and shot prompts after a Director plan exists. Require a saved narrative before candidate approval/import, matching server validation. Preserve the JSON import path and existing asset controls. Neither the location/shot planner nor the permission boundaries change; no new AI jobs, render features, external assets or schema migration are needed.

One read-only website navigation smoke check confirmed Studio list, duplicate Tools card removal, lab-specific controls, the draft's Master Location upload entry, and existing Forest (four shots), original Palace (three shots), and Bimbisara (three shots and both approved location references) editors with export and Flow prompt controls available. TypeScript, six existing visual-continuity job tests and blank/legacy state checks passed. No new analysis or regeneration was called during release; the earlier V1 verification remains the evidence for worker-backed planning and candidate compilation.

## 2026-12-22 — Production/Lab isolation

The user approved a separate, empty production table in the existing Supabase database. Create `visual_continuity_projects` with the same owner RLS, Movie Recap feature restriction and revision contract. Leave all experimental projects in `blocking_projects`, with no copied data or changed approvals. Separate production and Lab project and planning endpoints use explicit server-owned table selection and share the validation/worker handlers. Production creation rejects demo templates and its state validation rejects legacy fixed Palace creation. Move validated UI implementation into `components/visual-continuity`; the standalone experiment retains a wrapper with its sample narrative. Production route is `/visual-continuity`; old project links resolve to the Lab. This supersedes the shared-project-list portion of the production release decision.

The additive migration was applied via Supabase db push. Authenticated browser verification showed the production list empty, the Lab retaining five projects, and the production project API returning not found for the existing Bimbisara Lab ID. No test assets were regenerated or production records created.

## 2026-12-22 — Script-driven Studio workflow

The user approved completing the V1 production workflow from the narrative. Supersedes, for production projects only, the Forest default of the "Blank new project" entry, the single project-level location of "V1 finalization" and the analyze-before-extraction order of the "Buddha Story Studio production release" entry. The Lab, the Palace template and every existing saved project keep their paths.

A new or empty production project opens the Studio editor. Its state carries an additive `studio` object (version 1) with extracted locations and key objects beside the existing `characters`. The existing `blocking-characters` worker job switches to a combined character/location/key-object schema when it receives prior `scriptAssets`, so no new job type or lock was added; the server merges with prior IDs and writes with the revision check. Character extraction rules are unchanged and reused verbatim.

Location selection comes from the script. The AI classifies each location as `audience-chamber` (one seated throne character, one standing character in dialogue) or `unsupported` with a reason. Unsupported locations show that reason and get no environment; no Forest or Palace geometry is ever substituted, and the compiler was not extended. Forest stays reachable only as an explicit "Use Forest template" choice on an empty project; the Palace template stays in the Lab.

Each supported location takes its own Master Location JPEG, which the operator previews and approves before the existing analyzer and compiler run. The candidate is approved through a server-built `approvedStudioLocation` PATCH that sets only that location's spec. PATCH rejects any other new spec, any change to an approved spec except material/key-object approval flags, removing an approved location, injecting a Director plan, or changing a planned location's character roles. Re-extraction keeps approved specs and plans; a plan is dropped only when one of its characters no longer exists.

The Director is the existing three-shot audience-chamber Director, run per location against its approved spec and the location's scene summary. King and Minister remain internal role slots (renderer actor names, red/blue placeholders, mark geometry); the prompt receives the real character names through `context.roles`. Flow prompts now map characters to those slots by order instead of by name, which is identical for the legacy King/Minister projects. The shot workspace reuses `PalacePreview` through a small save/plan adapter.

Rejected: a generic location editor or new geometry recipes (out of V1 scope); mapping unsupported places to the nearest template (silent substitution); a separate extraction job type (would duplicate worker validation and locking). Verification used cached Phase 4D analyzer and Director responses as mocks, so no AI credits were spent; the worker must be restarted to accept the new job input.

## 2026-12-22 — Generic production workflow

After reviewing front and side palace Flow images, the user approved skipping the remaining P0 experiments and implementing the entire production path before further visual refinement. Supersedes the supported-audience-chamber gate and fixed dialogue coverage in the Script-driven Studio entry. Production stores additive version 2 data in `state.production`; legacy projects retain their original paths and are opened in the generic editor with an in-memory conversion of available script assets. The generic editor uses extracted character/location/prop assets, one to four directional master images per location, a location-only multi-image analyzer, draft geometry and explicit approval, reusable immutable location versions, semantic scene and shot planning, and deterministic staging and cameras. Scene references remain pinned until restaging. The analyzer and planner use the existing Terminal CLI single-job lock and credentials, without an alternate API provider. A private owner-scoped Supabase Storage bucket contains uploaded reference and final shot images. The environment material sheet is reused per location version; the master photograph remains optional per shot. Final realistic frames are generated manually in Flow and uploaded back to the shot. The P0 spike remains separate from production code. This delivers a first integrated MVP for the user to assess on an actual narrative; live AI generation and Flow verification remain pending. The updated local Codex worker was started and reported ready. Offline route verification exercised multi-view uploads, approval, scene planning, final-image upload, new location versions and stale revision rejection; the private storage migration was pushed successfully.

## 2026-12-22 — Project removal

Production and Lab project lists expose permanent deletion through an explicit confirmation. The session-bound delete handler uses the corresponding table's existing RLS; production deletion also removes uploaded files under the owner's specific project folder. Storage cleanup follows row deletion so a failed database delete cannot remove live reference assets. The user requested four standalone HTML/CSS layout concepts for review before changing the Studio layout; these live in `demo/studio-layouts/`.

## 2026-12-22 — Approved Storyboard layout A

The user selected the three-pane workstation from the standalone HTML/CSS concepts. Group shots by scene in a thumbnail rail, retain a central 3D blocking/final-image viewer and camera/staging controls, and keep the selected shot’s ordered Flow references, prompt, PNG download and final upload together in the right inspector. Preview thumbnails are lazy, low-resolution renders of each shot's pinned 3D version and semantic staging rather than separate stored images. The full-resolution blocking export remains the composition reference. The panes collapse to an accessible vertical workspace on narrow screens. Existing Script, Assets and 3D location authoring remain available through the production workflow navigation.

## 2026-12-22 — Location approval comparison

_Approval rule superseded by "Automatic by default, phase 2" (2026-12-25)._

Display the primary master reference beside its 3D location preview during location editing and approval. Use the reference pinned to the displayed location version, so review compares the same physical source as the analyzer camera; stack the images on narrow screens.

## 2026-12-22 — Generic Terminal CLI job visibility

The generic production endpoint uses the same in-session Terminal CLI panel log as legacy blocking. Asset extraction, master-image analysis and scene/shot generation record their start, saved result counts or failure; the panel scrolls to the newest event. Ordinary project saves and image uploads do not appear as AI jobs.

## 2026-12-22 — Optional advanced geometry

_Approval rule superseded by "Automatic by default, phase 2" (2026-12-25)._

The user found individual geometry part controls unclear and unnecessary for normal use. Keep master/3D comparison and approval prominent; hide part-level controls in a collapsed advanced section for exceptional repairs.

## 2026-12-22 — Studio workflow usability

Reuse the Stories header, toolbar, button and section conventions throughout Studio (_toolbar superseded by "Tab actions in the header", 2026-12-28_). The user requested persistent server-side workflow tabs, image downloads and an Analyze All action. Store the active workflow step, selected shot and preview tab in the revisioned production state (shot and preview tab superseded by "Shot selection in localStorage", 2026-12-25); successful extraction/planning advances the saved tab, and changing tabs from Script saves edits. The script also autosaves after a short pause, matching Stories. Analyze All processes pending locations with master references one at a time (_superseded by "Parallel location analysis", 2026-12-26_) through the existing worker lock and saves each candidate independently; retry resumes pending locations without recreating reviewed versions. Individual uploaded images use owner-scoped signed download URLs and the blocking/location preview PNGs export locally.

## 2026-12-22 — Tab-only navigation

The user preferred Stories-style navigation without duplicated next/continue/build buttons. Workflow tabs are the navigation, Script autosaves with a compact saving/saved status icon, and Extract Assets is offered in Assets. Toolbars contain real work actions (extraction, analysis, shot generation, download) (_now in the header: "Tab actions in the header", 2026-12-28_).

## 2026-12-22 — Major architecture and reference lighting

The current palace analysis explicitly omitted the timber ceiling, roof and clerestory under the previous simplified-box instruction. The user approved a minimal generic correction after inspecting the saved candidate. Supersede that instruction: preserve visible composition-defining architecture, including roof, ceiling, beams, openings, railings, pillars and surrounding walls, and omit fine decoration. Reuse existing box/arch/cylinder geometry with additive yaw/pitch/roll orientation, represent open apertures as non-solid markers plus separate solid wall segments, and reserve overhead components as blocked surfaces. The structured architectural review enumerates represented, partial, omitted or absent features; the compiler reports significant omissions, missing representation and solid walls covering opening markers before approval. Light exposure, softness, shadow strength and background color derive from the master alongside existing world-space key and ambient fill. Existing saved approved versions keep their original coordinates, camera, lights and rendering defaults. No palace-specific recipes, textures or new dependencies are introduced. Validation is limited to the current palace, with at most one analyzer request and one local smoke render; the candidate is isolated for review before replacing or approving a saved location.

## 2026-12-23 — Roof closure, scale checks and interior bounce

The first palace smoke render showed sky between the rear wall and the pitched roof. The renderer was correct: the analyzer returned a rectangular rear wall ending at the eaves and no gable, yet reported the wall as represented. `lib/production-3d/validate.js` now measures every level wall against the roof or ceiling above it. An interior wall that meets the eaves under a pitched roof is closed with an inferred gable, marked guessed and always reported. Any other shortfall is only reported. A marked opening in the wall is intentional and is never closed; low partitions are ignored. Rejected: closing silently, and closing every gap, because an open gable is a legitimate design.

The throne looked small and distant because the analyzer mixed two scales. Measured against the master, FOV (58) and camera distance were sound, but the hall was about 1.8 times too large for its human-scale throne and 1.7 m eye height. The palace draft therefore scales the hall by 0.55, raises the eye height slightly (2.0 m) and sizes the throne group from image measurements. This is draft data, not code. For future analyses the schema asks for `referenceAnchors` (measured image boxes); the compiler projects those parts and warns on wrong size or position. It never rescales automatically. The new schema fields have not been exercised by a live analyzer request.

Interiors receive `bounceRatio`, an additional upward bounce relative to the current ambient fill. It lights only undersides and vertical faces, so floor shadows and daylight direction remain, and night overrides dim it too. Compiled versions without the field render as before. Low box railings compile to a plain `balustrade` shape; carving stays with Flow. An opening is reported as blocked only when a wall fills over a quarter of it, because long openings that merely touch an end wall were false alarms.

`experiments/visual-continuity/palace-draft/` holds the untouched `analysis.json`, the corrected `draft.json`, the master and the preview. It is not in any project. No AI request was made.

## 2026-12-23 — Re-analyze All when nothing is pending

_Approval rule superseded by "Automatic by default, phase 2" (2026-12-25)._

A disabled "Analyze All (0)" was a dead end once every location had been analyzed. With no pending locations the button becomes "Re-analyze All (n)" and covers every location with master images. It confirms first, because it spends one AI request per location and replaces unapproved drafts with their manual edits; approved versions are kept. While any location is pending, the button still analyzes only pending ones, so retry after a failed Analyze All keeps its resume behavior. A failed Re-analyze All does not resume: the remaining locations are re-analyzed individually.

## 2026-12-23 — Storyboard download names follow the reference list

_Numbered names superseded by "Order-independent Flow references" (2026-12-25)._

Storyboard frame and final-image downloads used the internal shot UUID, against the 2026-12-19 rule that no internal ID appears in a filename. The frame now downloads as `1-3D-blocking-frame-Scene-N-Shot-N.png`: the numbered name shown under Reference order, plus scene and shot so frames from different shots do not collide. Other references keep their list label (`2-Name.jpg`), and the final image is `Final-Flow-shot-Scene-N-Shot-N.jpg`. The 3D Locations preview downloads as `<location name>-3D-preview.png`.

## 2026-12-23 — Download all shots as one ZIP

Storyboard has one "Download all (ZIP)" action covering every shot: `3D-frames/` holds each blocking frame, rendered at full size on demand, and `Final-images/` holds uploaded Flow results. Files keep their single-download names. Anything that cannot be included is named in an error message rather than silently left out. Final images are read through an owner-scoped `image-data` action because client requests must go through Spoosh. `lib/zip.ts` writes an uncompressed archive; a ZIP dependency was rejected because PNG and JPEG gain nothing from compression.


## 2026-12-23 — Deterministic production staging and cinematography

The first saved generic production plan (three scenes, ten frames) selected coherent narrative beats but exposed a compiler failure: a directional offset relative to a broad floor put an actor beyond its edge, and the single wide-camera midpoint cropped heads in narrower shots. The user approved P1–P4 repairs without another AI request. The runtime resolver retains exact anchor IDs and semantic poses, validates support and collisions, and searches compatible nearby surfaces for unsupported or distant interacting actors. Broad ground anchors can resolve to a lower walkable platform above the ground if no nearby same-level candidate is suitable; this is reported. Seated bodies remain on their seat, keep its front direction when required, and sample reachable foot support. Rotated part containment follows the actual renderer's transform. The saved plan, approved geometry and lighting remain unchanged.

The camera compiler now shares the actual posed mesh geometry with the renderer, fits the requested body/head region with headroom, derives interior limits from the ground footprint, and revalidates framing after restriction. Automatic coverage uses subject-facing angles, a consistent side of the dialogue axis, and offset composition; nonzero saved yaw is still relative to the authored reference direction, and explicit camera controls are respected. Candidate views are checked for projected shot size, head visibility and mesh obstruction; unresolved conditions produce review warnings. Rejected: project-specific placement recipes, changing the analyzer, regenerating narrative coverage, and adding camera-angle fields to the AI schema (superseded 2026-12-28, see "The director can say how a shot looks"). Zero yaw is the legacy automatic default, so a deliberately authored zero cannot be distinguished from an untouched value. Support checks use authored level walkable surfaces and conservative pose footprints, with warnings when contact cannot be resolved. Tilted and irregular support surfaces need a future contact solver.

Validation used only four saved representative frames: walking medium, standing close-up, seated close-up, and seated/kneeling dialogue over-shoulder. All focal heads fit; the unsupported visitor was relocated to supported positions within 2.4m of the speaker, with a reported lower-platform adjustment in the seated scene. The 13 focused production and geometry tests passed. No AI jobs or saved project-state writes were needed.


## 2026-12-23 — Reference-row downloads and Unicode filenames

The blocking-frame download belongs beside its numbered reference row, consistent with the character, material and master image downloads. The filename follows the displayed reference name, including Burmese letters and combining marks. The server adds the download query value to the signed URL once because the storage SDK double-encodes Unicode when given the download option. A read-only check confirmed the actual storage response returns the intended Burmese filename.


## 2026-12-23 — Generic semantic mapping, key objects and attachments

_Approval rules superseded by "Automatic by default, phase 1" and "phase 2" (2026-12-25)._

The user found that skin-colored foot boxes were reproduced as wooden props and cylinder oil lamps as freestanding pillars in Flow. Preserve the approved meshes, staging and camera. Mark actor meshes with their anatomy and adapt the Palace PoC's low-resolution object-ID depth pass to the selected production frame, reading actual visible part IDs and body parts. Describe each significant visible seat/prop by its saved name, shape and screen region; distinguish anatomy from environmental props. Avoid listing every architectural element or inferring visibility solely from a bounding box.

On an approved location version, an operator chooses an important prop/seat root, generates an isolated design prompt using its pinned master image when present, uploads the image, and independently approves it. Its root ID identifies the assembly through existing parent IDs; a replacement upload resets approval. Existing location versions remain authoritative; new geometry versions require new object approval. Rejected: hardcoded throne recipes, regenerating geometry, a new director schema, or attaching all objects. A shared ordered attachment list feeds the inspector and prompt, skipping absent character/material/master images and unapproved or hidden object assets, while retaining the per-shot master switch. The selected-frame smoke check used Scene 2 Shot 2 and the existing saved project. It reported both actors' feet, the visible seat and footstool, two lamp stands and an urn, with four actual attachments (blocking, two character images, master). No object reference or material sheet was saved for the shot yet. An isolated in-memory visibility/approval filter check used the same observation; no project mutations or paid AI jobs were performed.


## 2026-12-24 — Automatic prop-to-object association

_Approval rule superseded by "Automatic by default, phase 1" (2026-12-25)._

The user rejected selecting individual geometry roots in Locations. Reuse extracted Prop Assets with persistent IDs, retain existing identity on re-extraction, and store each approved location version's association from a prop ID to one or more root IDs. Existing parent relationships expand complete assemblies; identical instances can share one approved design attachment while their transforms remain independent. The existing image-only location analyzer gains compact important design groups and semantic aliases in its current response. No separate AI call is introduced. Legacy locations resolve clear name/description associations locally; paired visual objects with identical named geometry and relevant reference-detail evidence can share a design. Ambiguous matches are flagged, and different dimensions/design metadata remain separate unless an analyzer explicitly groups them. Prior root-keyed references remain usable through association migration, and replacing an image resets approval.

Assets is the normal workflow: every relevant prop card supplies the pinned Master Location design source, isolated generation prompt, upload, preview and independent approval. The previous geometry dropdown is retired. Existing visibility and shared attachment numbering attach each approved visible design once, naming the visible members and preserving position, scale and crop. No geometry, lighting, scene or shot data is regenerated. In the saved palace, the extracted throne resolves to the seat plus back, footstool, canopy pole and canopy. Front and dais lamp pairs resolve separately because their heights and semantic descriptions differ; the paired urns share another design. The smoke check used the previous Scene 2 Shot 2 visibility observations, current saved project state and an in-memory approval fixture only; no reference image was uploaded or approved.


## 2026-12-24 — Drag-and-drop image uploads

The user requested that character, location and prop image controls also accept dragged files. Use GeckoUI's existing file-picker dropzone in the shared Studio Upload component, with a dashed drop target, drag feedback and a single-image limit. File selection and drops both use the existing JPEG preparation and upload action, including disabled state and approval behavior. The same control covers material sheets and final shot images. The user preferred a dedicated full-width upload row beneath the other asset actions, with the upload label and drag hint aligned horizontally.

2026-12-25: The final image upload is now a tall drop area instead of a filled primary row, because the user read the row as a plain button. Clicking it still opens the file picker. The other uploads keep the horizontal row.

## 2026-12-24 — Copy reference names

_Copying the label superseded by "Reference rows show the file name", 2027-01-02._

Reference rows with descriptions provide a copy icon beside the name for use in Flow. Copy the original attachment label without its reference-order number, preserving Unicode. Keep image opening on the thumbnail and downloading as a separate action.

## 2026-12-24 — Semantic Color blocking PoC

_Superseded in part by "Generic semantic color classification" (2026-12-26): vegetation is no longer one green, unassociated natural scenery no longer takes a design-group color, and the shared architecture grey is gone. The rest stands._

Scene 2 Shot 1 Flow comparisons with and without Master Location both mistook the visible dais lamp cylinders for wooden posts, despite their correct approved shared-reference association. Add a local, optional Semantic Color preview, defaulting to Original (default superseded on 2026-12-25, see "Semantic Color by default"). Recolor existing rendered mesh materials using a deterministic project-wide palette keyed by character identity and prop-design associations; reuse existing geometry-design groups for unassociated objects. Structural architecture is grey and vegetation green. A visible-only legend is derived from the existing depth-aware observation; approved references supply actual materials and colors. Keep original pose, geometry, lighting, camera, staging, source state, thumbnails and bulk ZIP behavior. Semantic single-frame export has its own filename. Rejected for this PoC: semantic geometry templates and location/asset/shot regeneration.

Validation rendered the existing Scene 2 Shot 1 in a local WebGL test harness. Both modes produced identical visibility observations and attachment roles/order; the Flow prompt differed by the semantic legend, corresponding feet color wording and blocking filename. The saved project remained unchanged. Colors are deterministic for the current project identity set; the PoC does not store a palette across changes to that set. No paid AI calls.

Session handoff: project `e285961b-ed13-4b9a-97b0-0138dfbc86c7`, revision 123, Scene 2 Shot 1 (`ccb4bf2b-6a3f-433e-a439-9da8c15b15fb`). The saved approved Dais lamp design is associated with `lamp-dais-left` and `lamp-dais-right`; a read-only camera raycast placed the left lamp at x=75–92, y=55–114 and the right lamp at x=225–266, y=53–179 at 320×180 (top-left origin). Only the right lamp is bottom-cropped. Front lamp and urn designs are approved but off screen. Shot 1 has the blocking frame, two character references, throne and Dais lamp reference, plus optional Master Location as Image 6. Earlier comparison files are in `~/Downloads/`: `King_on_throne_in_palace_4ea9b48c.jpg` (with Master), `King_on_throne_in_hall_d0abe65d.jpg` (without Master). The approved references improve design consistency but the uniform cylinders remain visually ambiguous in both results.

The PoC artifacts are under `~/.codex/visualizations/2026/12/23/01a2a41a-e81c-7d82-88c4-2e7a5d3ab8b9/semantic-color-poc/`. TypeScript, targeted ESLint and 13 focused tests passed. Live Studio toggle verification was interrupted. The user requested a stop after this validation and further approval before proceeding; there is no semantic-color Flow result yet. If later approved, use the matching PNG and prompt for a controlled Flow comparison before considering generic render-only silhouette templates. The camera compiler also uses the existing mesh builders, so a future visual refinement must preserve camera/staging geometry.


## 2026-12-24 — Architectural Semantic Color and elevation boundaries

The user approved extending the existing optional Semantic Color blocking preview to distinguish floors, raised platforms, stairs, corridors, walls, pillars, railings, roof, ceiling and beams, without changing approved location geometry or shot data. Existing part kinds provide the structural categories; ground/platform names and notes distinguish stairs and circulation surfaces where metadata supports them. Fixed category colors are independent of the established character and prop-design palette. Floor and elevation category materials modulate diffuse color by world-space surface normal, so horizontal tops remain readable and vertical risers are darker under the same lighting. No edge overlay was needed after reviewing the two representative frames. The visibility-depth pass supplies only visible category markers to the existing Flow color legend, which instructs Flow to preserve visible level boundaries and use references for actual materials.

Validation used the saved revision 123 fixture for Scene 2 Shots 1–2 only. Before/after Semantic Color exports show unchanged resolved actor placements, cameras, lighting, depth observations, attachment lists, identity markers and input production state. Roof is outside both frames; ceiling and beams are visible in Shot 2. Existing stair slabs remain simplified; metadata cannot distinguish circulation surfaces missing from the approved geometry. No project writes, location or shot regeneration, new preview mode, attachments, worker jobs or Flow generation. Await user review. Artifacts are in the architecture-semantic-poc visualization directory recorded in PROJECT_MEMORY.md.


## 2026-12-24 — Geometry-verified spatial relationship prompt PoC

Add shot-specific relationship instructions to the existing Flow prompt from the selected-frame depth observation and resolved pose transforms. Direct elevation relationships require a level slab footprint supported at the lower surface elevation. Stair markers require an unambiguous visible lower support and a higher walkable slab sharing an opposing horizontal edge. Character contacts use the resolved position and conservative pose footprint; seated foot contact uses the existing foot transform offsets. Object support requires matching base elevation and contained footprint, rejecting ambiguous or embedded contact. Wall and railing boundary descriptions require verified support and edge alignment. Both related elements must be visible in the same shot. The PoC is conservative: omit unsupported, hidden, tilted, overlapping/ambiguous and irregular contact relationships; simplified stair slabs do not imply individual tread geometry. No AI inference, new mode, schema or geometry changes.

The Environment Material Reference already belongs to the approved location version and attaches independently of the Master Location toggle, so reuse the current reference controls. Verify the material-only case using an in-memory material fixture, since saved revision 123 does not contain a sheet. The two existing Scene 2 observations verify the minister kneels on the lower dais, the seated character's footstool and upper platform, visible stairs and supported lamp instances; Shot 2 also verifies the side gallery and its outer railing. Both the existing attachment order and semantic legend remain unchanged. Export both shots' instructions, saved-configuration Flow prompts and material-only prompt variants. Validation required no new rendering, AI requests or database writes. The user approved the Spatial Relationship Prompt PoC and requested a checkpoint with the validated Architectural Semantic Color improvements.

## 2026-12-25 — Pedestal lamp display pilot

Use a tapered base, narrow stem and flared dish inside the original cylinder envelope for tall round props with explicit lamp names. Keep the shared planning builder intact because changing its meshes could alter camera composition. The display group retains its ID, transform and material for color and depth passes. Avoid external assets and inferred details. Narrow stems reveal background pixels and may change visibility in other views.

Live revision 126, Scene 2 Shot 1, 1280 × 720 Semantic Color. The left lamp remained fully visible and the right remained cropped. Visible IDs, screen thirds, crop flags, camera, prompt and six ordered references matched. The saved Palace version lacks a material sheet and Shot 1 has Master Location enabled. No project writes or AI requests. Await review before extending the pilot.

## 2026-12-25 — Architectural boundary shading

Keep approved platform boxes intact. In Semantic Color, darken vertical faces and brighten a narrow band inside each level walkable platform's top perimeter. Local dimensions keep the band aligned with rotated slabs. Depth testing hides occluded boundaries. Avoid outlines through objects and invented stair treads because the approved stairs are single slabs.

Scene 2 Shot 2, revision 126, compared with lamp checkpoint 66923bb. The left gallery and step show risers. The dais, front stair slab and upper platform show only top faces. The minister's support boundary is visible. Camera, observation, prompt and seven ordered attachments matched. No project writes or Flow generation.

## 2026-12-25 — Camera-relative production Flow integration

The user accepted the PoC and stopped exploratory generation. Checkpoint 46f92ff preserves the lamp and architectural display refinements. Keep the approved planner, location data, per-shot Master Location choice and attachment controls. Geometric contacts describe physical support even when a riser is hidden. Use the shot camera to project the direction of verified stair connections. Use the existing ID pass to report visible slab faces, frame edges and object regions. Avoid world-space directional labels in instructions and do not interpret a visible object as proof that its contact edge is visible.

Use a shared 320 × 180 visibility cutoff for object descriptions, color legends and reference eligibility. Fewer than 10 pixels, or fewer than 20 for cropped fragments, are omitted. These are readability heuristics. Projected extent comparisons can identify partial visibility but cannot identify every occluder. Keep visible crops and hidden components constrained by the blocking frame. Preserve filenames, approval filters and the shared attachment list. A pinned material sheet controls architectural surfaces when present. Master Location remains independently optional for Flow and available for location analysis.

Targeted tests cover camera reversal, depth IDs and crop edges, rear three-quarter views, fragment filtering and reference numbering. A read-only revision 126 copy retained its saved switches and data. The sheet was absent, so the material-only case used an in-memory fixture. No repeat of the image PoC, AI jobs or saved data changes.

## 2026-12-25 — Production approval and material persistence

Upload the JPEG to an approved location version in Locations. Shots use the version pinned by their scene. Attach the blocking frame first, then visible character references, the material sheet if present, approved visible object designs and the optional Master Location last. Use the inspector order and its matching Flow prompt. Without a sheet, an enabled Master provides appearance guidance. Location analysis still uses Master references. Semantic colors identify elements. The blocking image controls composition and occlusion.

The isolated production route fixture used mocked storage and a revisioned row to avoid writing to a real project. Reloading serialized state resolved the pinned sheet and returned identical JPEG bytes. Both Master settings produced matching prompt and attachment sequences. This checks application persistence with mocks. Small fragments and partial occlusions remain resolution dependent, and generated images can depart from approved architecture.

## 2026-12-25 — Visual Continuity V1 closed

The user approved V1 for production after the isolated persistence check passed. Close the PoC at production commit d84f9b8 with checkpoint 46f92ff retained. The supported workflow and limitations above define the release scope. Exact architectural fidelity in generated images remains outside that scope.

## 2026-12-25 — Prop reference guidance before location approval

Before the first approved 3D version, show neutral guidance that matching follows approval. An unmatched warning at this stage implies a failed search when there are no objects to compare. Keep the existing warnings once an approved version exists.

Display the prop matching guidance and warnings in Burmese at the card boundary so existing saved warning text remains readable.

## 2026-12-25 — Pilot P1 staging and camera corrections

The user accepted the audit of the ten-scene pilot (project `06181472-5335-4c6a-b303-929eb32debd1`) and approved six corrections in the shared staging and camera code. The local tag `visual-continuity-pre-p1` marks commit 634d4fe before the change.

- Any level box or cylinder marked `usable: sit` accepts `sit-seat`. The planner already receives `usable`, so requiring `kind: seat` rejected valid plans and moved the actor away. Rounded mounds stay excluded because their bounding-box top is not the contact height.
- Stationary poses prefer positions outside passable plant volumes at body height. Walking actors and actors anchored to the plant itself stay where the plan put them. If no clear position is nearby, keep the authored one and warn.
- When two facing actors share one small anchor, relocation starts from their authored separation. Other relocations keep the 2.4 m dialogue radii. Rejected: lowering the general minimum, because it would tighten ordinary dialogue staging.
- A ground or platform facing target that contains the actor has no direction. Use the anchor's front, or its yaw when it has no front, and warn. A step without a recorded front can therefore face the wrong way.
- Camera scoring counts scenery hiding more than a third of the framed body, or all framed hands. Other actors do not count, so over-shoulder overlap remains. Manual angles are kept and only produce a warning.
- A non-wide shot without actors frames its focus object from the reference camera's side. Wide shots, and ground, platform or opening targets, keep the reference view.

Identical cameras for the same staging, focus and shot type remain intentional. Pilot Scene 1 Shot 2, Scenes 3 and 4, and Scene 10 changed. The other 14 pilot frames and all 10 Palace frames were byte-identical to the checkpoint. No project writes, AI requests or Flow generation.

Deliberately left open: handheld props, cross-legged seating on a raised seat, shin and slab intersection, warnings for consecutive duplicate frames, reverse-angle scenery, the Scene 5 arrival position, lighting keywords and Original-mode actor colors. Seated actors are not moved away from plants beside their seat.

## 2026-12-25 — Pilot P2 PoC: cross-legged seating and handheld props

The user approved P1 and asked for a minimal, uncommitted PoC. They then required it to be generic: the Buddha and the water pot are only validation examples, and new stories must work through metadata and director choices without code changes.

- `sit-cross-legged` is a separate pose. `sit-seat` keeps the legs-down throne posture and `sit-floor` keeps its mesh, so approved frames do not change. On a level seat with placement `on`, the pelvis, knees and feet must all fit on the top surface and clear neighbouring parts. The solver first tries small shifts, then turns toward the seat front. If nothing fits it falls back to `sit-seat` with a warning. Elsewhere the actor sits on a walkable surface.
- A Prop Asset may carry `handheld` metadata: physical form (`vessel`, `flat`, `rod` or `small`), longest dimension in metres, one-hand or two-hands grip, and color. Asset extraction fills it, with `none` for things nobody holds. Code never infers form from a prop's name. Metadata lives on the asset, so size and form are the same in every scene.
- An actor may carry `held`: a prop ID and `carry` or `offer`. The ID leads to the existing name, semantic color and approved image. A second holder in a scene, or a prop without metadata, is dropped with a warning.
- The held object has its own visibility entry. Prompts, legends and attachments include it only when visible, describe its form and grip, and limit the "no additional objects" rule to other objects.
- Medium framing includes the held object unless it is longer than 0.7 m, since a staff would shrink the actor. Camera scoring counts a hidden one as a fault.

The user approved extending the director schema with the new pose and `held`. This does not reopen the 2026-12-23 rejection of a new director schema, which concerned object mapping. The provider's strict schema needs every field, so an empty prop ID means nothing is held, and `mergeScenes` removes it. Older saved projects load unchanged.

Rejected: a catalogue of named props, changing `sit-seat` on wide seats, and free-form meshes for held objects.

All 10 Palace and 23 pilot frames, observations, prompts and attachments matched the P1 commit. Fixtures cover other characters with a staff, ledger, fruit and cup, on seats, platforms and floors. Previews used in-memory copies with placeholder approved images. No project writes, AI requests or Flow generation, so the director's actual choices are untested.

The user approved the visuals and generic fixtures; committed as `1106c9f`.

Known gaps: no receiving or drinking pose. Reference upload and editor controls followed in the next entry. One-hand grips always use the right hand. Hands use fixed targets with no inverse kinematics.

## 2026-12-25 — Handheld prop references

_Approval rule superseded by "Automatic by default, phase 1" (2026-12-25)._

- A handheld Prop Asset may hold one approved `reference`, outside any location version. Upload and approval use the existing Assets card and the existing `upload-key-object` and `approve-key-object` actions without a location. Replacing the image resets approval. Rejected: a separate asset manager, and copying the image into every location version, which would let the copies diverge.
- For a visible held object, Flow uses the shared reference first and the pinned version's image second. A stationary matched object uses the opposite order. One prop still produces one attachment.
- Existing projects need no extraction or new scene plan. The Assets card sets the form, grip and size, and the Staging panel sets what an actor holds. Setting a prop as handheld copies its location image once if all approved versions agree on one.
- Re-extraction keeps configured handheld settings and references. It also keeps a prop that is held in a scene or has a reference even if the new extraction omits it, because dropping it would lose the approved image.
- The server rejects a second holder in a scene, and rejects removing handheld settings while an actor holds the prop.

Committed as `5896494` after a browser smoke test on an isolated pilot copy with a local stand-in database. Checked with mocked storage and in-memory copies of the pilot. No project writes, AI requests or Flow generation. The AI director run is in the next entry.

## 2026-12-25 — AI director validation on the pilot copy

One generation ran through the normal route and Terminal CLI worker on an isolated copy. The only setup was marking the existing Water Pot as a vessel in its asset settings. Codex CLI default model `gpt-6.1-terra`, reasoning effort none, 18,788 tokens, 58 seconds, 8 scenes and 13 shots. No retry, no Flow generation, original project unchanged.

Chosen without help: the young man carries the pot while walking and offers it while kneeling to the old man; nobody else holds it; the Buddha sits cross-legged on the stone slab in every monastery scene; over-shoulder shots cover the dialogue. All IDs were valid.

Problems found, not fixed:

- Two close-ups used the prop ID as `focusId`. The compiler supports only characters and location parts there, so it fell back to the first actor, who happened to be the holder. The pot is cropped at the frame bottom.
- The old man was placed on the 80 m forest floor instead of near the fig tree. The offering scene resolved to the center of that floor, about 24 m from the previous scene.
- Shot actions came back in Burmese and enter the English Flow prompt unchanged. The Claude path asks for English, the Codex path does not.
- Every scene lighting field was empty. There was no establishing shot, and 13 shots against 23 in the saved plan.
- The young man keeps the pot in both hands while paying respect, so no hands-together gesture is shown. Drinking appears only in the action text because no such pose exists.

## 2026-12-25 — Director and compiler corrections after the validation run

The user asked for minimal, generic fixes to the five problems above, checked against the saved director output with no new AI request.

- **Spatial continuity is resolved in `mergeScenes`, not at render time.** For consecutive scenes in one location, a character keeps the previous anchor and gets a `mark`, the resolved floor position. A director `movement: "move"`, a walk, a seat or a new location ends it. (Extended on 2026-12-28: a plan that also names another place keeps the position and is reported. See "Silent changes to the plan are reported".) Plans without `movement` count as staying, except after a walk, when the planned anchor is the arrival point. Saved projects have no `mark`, so their frames do not change. Rejected: recomputing continuity on every render, which would restage approved projects and make each frame depend on earlier edits.
- Choosing a new anchor or placement in the Staging panel, or restaging, clears the mark. Editing one scene does not move later scenes.
- A marked actor who no longer fits may shift up to 1 m, with a warning. Newcomers place themselves around marked actors.
- An offer between two characters further than 1.45 m apart moves the giver within reach, never the recipient. It warns when no clear spot exists. This also applies to unmarked actors.
- **A held prop can be the focus.** A close-up frames the prop's world-space bounds; a medium shot frames the holder with the whole prop. The holder's head may leave a prop close-up. If nobody holds the focused prop, the old fallback stays and a warning says so.
- **Hand conflicts are reported, never repaired.** ("Never repaired" is superseded on 2026-12-26 by Controlled AI Repair; hand conflicts themselves wait for its Phase 2.) The director states `freeHands` for each action and the prop's grip decides the conflict. Holder changes without a preceding offer, and props that stop being held, are also reported. Rejected: detecting actions by keywords, which would be story- and language-specific.
- **English** is required by the director instruction and schema descriptions for actions and lighting. Narrative and dialogue stay in the original language. Text in another script is reported and still enters the prompt unchanged; it is not translated or rejected, because rejecting it would waste a paid run. The check is by script, so another Latin-script language is not caught.
- **Lighting** repeats the last established text for that location unless `lightingChanges` is true. If none exists, the prompt uses the lighting sentences from the approved location summary. An empty scene field is therefore valid.

On the saved output, the offering scene stays beside the old man instead of jumping about 24 m, both prop close-ups show the whole pot, and prompts carry the location light. All 33 Palace and pilot frames and the 24 P2 frames were unchanged; the 16 alternate fixture frames changed only in the prompt's Lighting line. The new schema fields and instructions have not been run with AI. The saved output predates `freeHands`, so its homage scene raises no hand warning.

Still unsupported: drinking, receiving, homage with a held prop, putting a prop down, and handover animation. The "Camera intersects scene geometry" shot, missing establishing shots and shot count were out of scope.

Approved as an intermediate checkpoint, not final production approval, and committed as `aa565a0`. All 65 tests, TypeScript and ESLint passed. A desktop browser check on an isolated pilot copy covered prop close-ups, the offering scene, Semantic Color, the hand, language and reach warnings, saving an English action and lighting, and clearing a mark by choosing a new anchor. The hand conflict used a manually set `freeHands`. No console or server errors. Mobile layout and ZIP export were not checked.

## 2026-12-25 — Second AI director validation, on `aa565a0`

Same narrative, approved assets and isolated copy as the first run. Three requests were sent, each with the user's go-ahead:

1. Codex `gpt-6.1-terra`: refused by the usage limit. No output.
2. Claude Code `claude-opus-5-6`, effort low: stopped after one placeholder scene without shots. `mergeScenes` rejected it and nothing was saved. One run does not prove that low effort is the cause.
3. Claude Code `claude-opus-5-6`, effort medium: 9 scenes, 22 shots, 43 seconds, 12,082 input and 6,293 output tokens. All results below are from this run. The first validation used a different model, so differences cannot be credited to the corrections alone.

Worked: every ID was valid; the old man is anchored to the fig tree and keeps the same position when the water is offered; both prop close-ups show the whole pot; the pot has one holder throughout; lighting is filled in and constant per location; all shot actions are English; no camera intersects geometry (the first run had one); the forest path, the tree, the hall interior and the hall exterior each have a wide shot. The director set `freeHands: both` for both homage scenes, so the hand warning appeared without manual input.

Problems found, not fixed:

- Unsupported actions raise no warning unless they conflict with a held prop. The old man "drinks from his cupped hands", the pot "tilts", the young man "bows" and the Buddha "raises one hand", but the frames show the default pose. The prompt then contradicts Image 1.
- The arrival scene anchors the walking young man to the front step, but facing the Buddha resolves him deep inside the hall, near the seat. He hides most of the Buddha and the pot in the wide shot. The same anchor resolves outside the hall in the departure scene.
- The young man was planned as staying for the offer and was moved about 3.4 m to come within reach, with a warning.
- Dialogue came back in English. The worker's Claude path tells it to write every text value in English, which overrides the director instruction. The saved narrative is unchanged.
- Three close-ups of the young man share one identical frame, and so do two medium shots.

## 2026-12-25 — Unsupported actions, travel staging and dialogue language

The user approved three generic corrections after the second validation, with no AI request. That run's plan, compiled copy, prompts, frames and metrics are kept in `experiments/visual-continuity/validation/2026-12-25-claude-opus-5-6/`.

- **The director declares what the frame cannot show.** Each shot has `unshown`, a list of physical parts of the action beyond pose, position, facing and a carried or offered prop. Each entry becomes a review warning and a line in the Flow prompt saying Image 1 gives only the starting pose for it. The action text stays as written. The user confirmed the earlier rejection of keyword detection, so nothing checks whether the declaration is complete.
- **A plan without `unshown` is reported as "Action not checked".** This includes every plan saved before this change. Its prompt stays the same. Editing the action, a pose or a held prop removes the declaration, because it may no longer be true.
- **Travel is recorded in `mergeScenes`.** A walk or planned move stores `Actor.travel`, with `from` when the character was already in the location. A traveller whose landmark is too small to stand on takes the nearest clear spot beside it, outer side first, instead of a spot next to the person they face. Leaving onto a broad surface starts from the last position, not the surface's center. The 6 m interaction warning does not apply to travellers. Saved projects have no `travel`, so their staging does not change.
- **Wide shots count a character as hidden** when others cover more than a third of the sampled body points. The camera looks for another angle and warns when none is clear. Other shot types keep intentional overlap.
- **Dialogue keeps the narrative's language.** `LANGUAGE_RULE` is shared by the route and the worker. The Claude worker path no longer orders English for scene plans; its other jobs keep that order. The Codex path had no conflicting order. A warning compares the scripts of narrative and dialogue, so two languages in one script are not told apart. The approved Palace and pilot plans have English dialogue for a Burmese narrative and now show this warning; they were not changed.
- **Semantic Color needed no change.** Character and prop markers stayed the same in all 22 shots and matched the reference images. Original mode still colors actors by their order in the scene, so a character may change color between scenes; its prompt never names those colors.

Checked on the saved 22-shot plan: only the arrival and departure scenes changed. The arrival is now at the front step with both characters visible. All 33 Palace and pilot frames, 24 P2 frames and 16 alternate fixture frames are identical. 73 tests, TypeScript and ESLint pass. The worker's instructions were read with stand-in CLIs. Not run with AI. The `unshown` warnings were exercised with hand-written entries.

Still open: the poses themselves (drinking, bowing, gestures, receiving), the pot hidden behind the walker's back in the arrival shot, the giver's jump to come within reach, and repeated identical close-ups.

Approved as an intermediate checkpoint, not final production approval, and committed as `ba34fd5`. A desktop browser check on an isolated copy covered all 22 shots: the four hand-declared shots showed the warning and the matching prompt line, a scene without declarations showed "Action not checked", and editing a declared shot's action replaced its warning with "Action not checked" and removed the prompt line. The arrival shot showed both characters. The instruction the route sends was read through a stand-in CLI.

## 2026-12-25 — Third AI director validation, on `ba34fd5`

One Claude Code run (`claude-opus-5-6`, effort medium), same setup as the second validation: 9 scenes, 21 shots. The plan, prompts, frames and report are in `experiments/visual-continuity/validation/2026-12-25-claude-opus-5-6-ba34fd5/`.

- **Confirmed with AI:** the director declared unsupported parts in 7 shots, and a manual reading found none missing. Warnings and prompts agree in every shot. Dialogue is exact Burmese text from the narrative, and visual text is English. Arrival and departure are placed at the front step with both characters visible.
- **New finding, not fixed:** in scene 2 foliage hides the old man in the wide shot and in the over-shoulder shot aimed at him. The compiler warns, but the prompt still describes him and attaches no reference. The same plan gives the same frames on `aa565a0`, so this is not a regression.
- **Still open:** joined palms while both hands hold the pot (warned, but the prompt keeps both), repeated close-ups, and the pot hidden behind the walker in the arrival shot.

## 2026-12-25 — Required character visibility and reference consistency

The user accepted `ba34fd5` and asked for one last correction, with no AI request: a character the shot needs must not be hidden without anyone noticing.

- **Who is required** (Extended on 2026-12-28: see "A plan can name who must be seen".) comes from the shot's structure, not its text. A wide shot needs every character in the scene, an over-shoulder shot needs its focus and foreground characters, and a medium or close-up needs its focus character. A close-up of a prop, an object shot and everyone else in a medium or close-up require nobody, so characters left out on purpose stay out. A character named only in the action text is not detected, in line with the rejection of keyword checks.
- **Trigger.** (Superseded for new shots on 2026-12-27: see "New shots search for a camera that shows everything required".) The compiler keeps its usual camera choice. Only when a required character is fully hidden or out of frame does it try more views: other angles, heights and distances, or other positions behind the shoulder. It accepts only views that show every required character and are not inside geometry. In this search an obstruction costs more than crossing the dialogue axis, because the preferred side is often the blocked one. The crossing is still reported.
- **Unchanged on purpose.** Partial occlusion does not start the search. A camera with any operator value (yaw, height, distance or FOV) is never replaced, only flagged; the first version protected yaw alone and moved 9 of 168 manual settings. Characters, poses, geometry and vegetation are never moved.
- **No clear view.** The shot shows "Needs review" instead of "3D ready" or "Final ready", and the warning names the character. The Flow prompt starts with "REVIEW REQUIRED, do not generate yet", lists the character as required but not visible, and keeps their reference attached. The ZIP download names such shots.
- **Missing reference images.** The Flow panel names any described character without an uploaded image. Before, the reference was left out silently.

Checked on the saved 21-shot plan: only S2.1 and S2.3 changed. Both now show the old man and attach his reference, with the same staging. The other 155 saved frames, including Palace and pilot, are identical. 78 tests, TypeScript and ESLint pass. The four shot-type test scenes were confirmed to hide the character when the new search is switched off. A browser check on an isolated copy passed. Accepted and committed as `e400005`.

Known limits: both corrected shots cross the dialogue axis, and foliage still fills much of S2.3. The longer search took up to about 0.25 s per shot in the forest and runs only for blocked shots.

## 2026-12-25 — Automatic by default, phase 1: object images and handheld values

The user replaced the approval policy after the audit in `experiments/visual-continuity/automatic-by-default-audit.md`. Results become active on success, manual controls are optional overrides, and only unresolved problems ask for review. The older entries keep their text as the record. The rules below replace theirs where they differ.

- **Object images are in use as soon as they are uploaded or replaced.** This replaces independent approval and "replacement resets approval" in "Generic semantic mapping, key objects and attachments" (2026-12-23), "Automatic prop-to-object association" (2026-12-24) and "Handheld prop references" (2026-12-25). Each image has an optional Use image / Don't use control. A failed upload keeps the previous image.
- **The saved field is still named `approved`** and now means "in use", so saved projects need no migration. Images saved as not approved stay unused, because the data cannot tell a waiting image from one that was turned off.
- **Handheld values record their source.** `handheldSource` is `ai` or `manual`. Extraction fills missing values and may refresh its own. It never changes operator values, including "Not handheld", which it used to undo. Values saved before this field count as the operator's.
- **AI values freeze while a saved scene holds the prop.** A later estimate would otherwise move saved frames.
- **An image already in use for a matched object is reused** when extraction makes that prop handheld, as the manual control already did.

No AI schema, prompt, camera or staging change.

## 2026-12-25 — Automatic by default, phase 2: 3D locations

Second half of the policy above. It replaces the location approval step in "Location approval comparison" and "Optional advanced geometry" (2026-12-22) and "Re-analyze All when nothing is pending" (2026-12-23), and "new geometry versions require new object approval" in "Generic semantic mapping, key objects and attachments" (2026-12-23). The master and 3D comparison, the collapsed advanced controls and the AI cost confirmation stay.

- **A complete analysis becomes the active version at once.** An analysis with no valid part is rejected with an error and saves nothing.
- **An incomplete analysis is held as "Needs review".** The reasons are a guessed ground or back wall, a skipped invalid part, more parts than the limit, a missing architecture review, a visible structure reported as omitted, or a structure reported as represented without a valid part. The active version stays in use. The operator can discard the result or choose "Use anyway". Partial structures, scale differences and roof gaps remain warnings and do not hold the result, because usable locations can have them.
- **Advanced geometry edits still collect in a draft** until "Use this version". Activating each saved part was rejected because it would create one version per edit.
- **A held draft no longer blocks scene generation** when the location has an active version. A location without a version, or with master images changed since its last analysis, still blocks it.
- **Images follow to the new version.** The material sheet carries over when the two versions share a master image. Script props keep their image when they still match an object. Objects found only in the location match by ID or by an unambiguous name, and also need a shared master image. The Use / Don't use choice is kept. Anything an earlier version had and the active one lacks is named on the location card.
- **`Location.activeVersionId`** stores a restored earlier version. Without it, the newest version is active, so saved projects behave as before. A newly activated version clears it. New scenes and restaging use the active version.
- **Existing scenes keep their version** and change only through "Restage using active location". An unclear prop match in a new version no longer detaches that prop from the versions where it was already linked, which used to drop its image from pinned scenes.

Known consequences: an object the AI renames appears as a separate Assets card for each version, and a new version may shift Semantic Color marker colors, as before. Drafts saved before this change stay drafts.

### Validation of both phases

Committed as `da18186` (phase 1) and `2a8f72a` (phase 2). 80 tests, TypeScript and ESLint pass. The Palace and pilot projects and two archived plans load the same as on `e400005`, apart from one reworded internal message, and the camera, staging and rendering code did not change. A browser check on an isolated copy with stand-in AI replies covered upload, replace, Don't use, a manual size surviving re-extraction, a rejected empty analysis, a held incomplete one, a new version with carried images, restoring version 1 and the Burmese prop message.

One real asset extraction (`claude-opus-5-6`, effort medium) ran on a copy of the pilot whose Water Pot had its handheld values removed. The AI returned vessel, 0.3 m, two hands and `#a0522d`, and they were saved as an AI estimate. Prop, character and location IDs, scenes and versions were unchanged. The narrative has one prop, so other forms, one-hand grips and props that should not be handheld are untested with AI. Output is in `experiments/visual-continuity/validation/2026-12-25-asset-extraction-2a8f72a/`.

The original pilot has handheld values saved before the source was recorded. They count as the operator's, so re-extraction does not replace them, and there is no control to return a prop to AI values.

## 2026-12-25 — Stable baseline after the first Flow test

The user accepted `da18186` and `2a8f72a`, then tested the second Flow package by hand and reported success. This is the stable baseline, tagged `visual-continuity-stable-baseline-2026-12-25`. No code changed after `2a8f72a`.

- **Water pot reference.** It is a render of the existing blocking vessel, with the blocking size left at 0.28 m. It was uploaded in an isolated copy and came into use without approval. The original pilot does not have it. The five frames stayed identical to the `e400005` package, and each prompt gained only the pot's image line.
- **S4.1 has no pot reference on purpose.** The pot is almost hidden there. The action line still mentions it, so the prompt gives mixed instructions. Left open.
- **Flow result.** Only the S2.3 image was reviewed here. Camera side, poses, grip, wardrobe and the single pot followed the blocking frame and references.
- **Simplified scenery can be misread.** In S2.3, root cylinders became felled logs, foliage became a trunk, and marker colors tinted stones and shrubs. The prompt lists only props and seats by name, so tree parts have no label beyond "Vegetation". This is a likely cause, not a tested one. It is a known limit of the baseline, not a regression.

Details are in `experiments/visual-continuity/validation/2026-12-25-flow-package-2a8f72a/flow-results.md`. Images are kept outside git. See the `README.md` in the `validation` folder.

## 2026-12-25 — Semantic geometry for roots, rocks and trees

The user approved fixing the misread scenery recorded above. `lib/production-3d/natural-geometry.js` replaces the ambiguous primitives with procedural shapes that a viewer recognizes. High-poly or textured modeling stays out of scope.

- **Display only, like the lamps.** (Superseded for the camera search of new shots on 2026-12-27: see "New shots search for a camera that shows everything required". Staging still uses the primitives.) `renderShot` draws the new shapes for color, shadows, depth and visibility. Cameras and staging keep the primitives in `buildPart`, so the improvement cannot move a camera or character in saved projects. The planner can therefore be slightly conservative around a rock or root.
- **Classified by structure first.** Kind, shape, parent and orientation identify trunks, flares, limbs and roots. Names are used for rocks and roots without a tree parent, and to exclude worked stone, logs and hanging roots. An unrecognized part keeps its primitive.
- **Seeded by part ID in world space**, so an object is the same mesh from every camera. No saved data changes.
- **Roots** leave the trunk, taper, bend, fork and end below ground. A loose root has both ends buried. **Rocks** are convex and keep their exact bounding size. A sittable rock keeps a level top at the recorded height. **Trunks** taper inside their recorded width, and limbs start inside their parent. Crowns are unchanged.

Checked on the 21-shot plan: the exported baselines for S2.1 and S2.3 were byte-identical to the Flow package. Cameras, staging and warnings matched in all 21 shots. 19 frames changed because trees and rocks appear in them. Thinner shapes also change what is visible at the edges: the fig trunk leaves S2.2 and S3.1, and the front root leaves S3.2, whose color legend loses its vegetation line. No AI request or Flow generation, so the effect on Flow is untested.

_Superseded by "Medium geometry standard" below:_ foliage and shrubs are still smooth volumes, and the crown in S2.3 can still be misread. Marker colors can still tint scenery.

## 2026-12-25 — Medium geometry standard

The user asked for one standard across all supported geometry instead of fixing objects one at a time after Flow misreads them. **Medium** means the silhouette, proportions and connections identify the object without its name or color, using a small deterministic mesh. It is the default, with no quality setting.

The rules of the previous entry still apply: display only, seeded by part ID, primitives kept for planning, and anything unrecognized stays a primitive. `natural-geometry.js` covers nature and `built-geometry.js` covers furniture and built details. Every form fills its recorded box and keeps its top height.

- **Improved:** crowns, shrubs and forest masses (overlapping clusters), short grass and plants (blades), aerial roots, hills, arches, doors, windows and lattices, solid seats, seat backs, tables, stools and benches, urns, pots and basins, parasols and canopies.
- **Already Medium, unchanged:** roots, rocks, trunks, bamboo, lamps, balustrades, gables, roofs, ceilings, beams, walls, pillars, platforms, held props, and character placeholders with all poses. Flow followed the poses and grips in the reviewed image, so the figures were not redesigned.
- **Crown bug fixed.** The `mass` primitive is a dome whose lower half hangs a full part height below the recorded box. On the ground that half is buried, but crowns hung down to head height. The new crowns stay inside the recorded box, so they sit higher and S2.3 now shows the trunk. The planner still sees the old dome and may avoid views that are now clear.
- **Names choose the form** where kind and shape cannot, for example table or urn. They are category words, never story names. A name in another language or an unlisted word keeps the primitive.

Checked against `2530b27` on the 21-shot plan: cameras, staging and warnings matched in every shot, and no character, head or held prop lost a visible pixel. Color legends changed in five shots (S1.2, S2.1, S2.3, S3.2, S7.1) because thinner plants and higher crowns hide less. Furniture and architecture were checked on test scenes and the palace draft. No AI request or Flow generation, so the effect on Flow is untested.

Not covered: stairs stay single slabs, following "Architectural boundary shading". Paths are flush slabs in the floor color and are nearly invisible in Semantic Color (_superseded on 2026-12-26: paths have their own color, see "Generic semantic color classification"; their geometry is unchanged_). Statues, vehicles, animals, textiles, cushions, water, arcades and multi-part props have no form of their own. Column bases and capitals appear only when the analysis records them.

### Medium Semantic Geometry V1 completed

The user accepted the result and closed the phase. Commit `c6630f1` is the production baseline. Further geometry work, validation runs and Flow test packages are stopped, and normal website production continues. The gaps above stay open on purpose.

### Maintenance fix: classify by meaning, not by primitive

V1 stays completed. In a new project the analyzer recorded tree roots as boxes and named rocks "Small pale stone, left verge" and "Rock pile base, right". All of them stayed blocks, because roots had to be cylinders and "stone" had to be the last word of the name. The approved fix changes which existing form a part gets, and adds no new form.

- **The recorded shape no longer decides what an object is.** Kind, parent and orientation come first, then the category word in the name. Box, cylinder and mass parts can all become roots, trunks, limbs, crowns, shrubs, hills, rocks or grass. Pots, parasols, doors and floor lamps also accept more than one primitive.
- **`part-names.js` finds the object a name describes.** It drops the place and neighbours, so "Boulder behind roots" is a boulder and "Wall beside window" is a wall. The last category word wins: "Scrub-covered hill" is a hill.
- _Parts attached to platforms: superseded in part on 2027-01-02, see "Nature on ledges and floors is drawn as nature"._
- **Regular forms stay regular.** Worked stone, slabs, blocks, bases and parts attached to seats or platforms keep their primitive. So does a root marked `sit`. The analyzer marks roots people can step over as `stand`, so that value does not keep a root as a block.

Checked on saved data with no AI request: all 21 validation frames and the four test scenes are byte-identical to `df72444`. In the new project only its five box roots and two rocks changed form. Known limits: round tables and stools stay plain cylinders because no round form exists, and names in other languages still rely on kind and structure alone.

### Maintenance fix: buttresses join their trunk (2026-12-26)

V1 stays completed. The user approved this one exception after geometry work had closed because it is a defect in the display mesh, not a new form of detail: the saved buttress overlaps its trunk at every height, but the drawn one stood apart from it. In S3.1 it looked like a second, slanted tree beside the old man, which may add to the spatial drift seen in Flow.

- **Cause.** A buttress was drawn as a limb, which is thinnest at its far end, here the ground. The trunk and its flare are also drawn inside their saved width. Together they left a gap of up to 11 cm on the left buttress, from the ground to 0.69 m, and 5.6 cm on the right one. An earlier reading of 16 cm was a measuring error.
- **Rule.** A stem that is a child of an upright root trunk, stands at its base, leans inward and stays close to it gets the role `buttress`. Only structure decides, never names. A stem farther out stays a limb.
- **Shape.** One fin from inside the trunk to the saved outer edge, widest at the ground and merging at the top. It is kept slim across, because a first version at the full saved width left the kneeling young man only 2.4 cm of clearance.

Checked against `a140436` on the 43 saved shots of two projects, with no AI request: cameras, staging, attachments and prompts are identical, 36 frames are byte-identical, and 7 forest frames changed (S1.1, S2.1, S2.2, S3.1 to S3.3, S4.1). No character or held prop lost a visible pixel. The gap is 0 at every measured height. The nearest character is 7.6 cm from a buttress (8.4 cm before). The effect on Flow is untested.

Known limits, left open: in S3 the characters' legs still pass through the surface roots, about 10 to 12 cm deep, because staging does not treat ground roots as obstacles. A buttress saved as a child of the flare, or on a leaning trunk, is still drawn as a limb.

## 2026-12-25 — Stop analysis, and scene generation in Storyboard

- **Stop.** While any analysis runs, the 3D Locations toolbar shows Stop. It aborts the request, which also ends the CLI process on the worker, and cancels the rest of Analyze All. Locations that already finished stay saved. The stopped one saves nothing: the route checks the aborted signal before writing, because a late write would raise the revision and block the editor's next action. Only `analyze` has this check, so leaving the page never drops a normal save. Usage already spent on the stopped request is not recovered.
- **Generate scenes & shots** moved from the 3D Locations toolbar to Storyboard, as its primary button. The user asked for this. It follows the 2026-12-22 rule that each tab offers its own work action, as Extract Assets does.
- **Regenerating asks first.** Generation replaces every scene and shot, with their edits and final images. The button now sits beside that work, so it confirms when scenes exist.

## 2026-12-25 — Flow prompt follows what the shot shows

In a forest over-the-shoulder shot, Flow drew the foreground character correctly but also added a pillar shaped like that character's blocking geometry. The user got a better result by editing the setting and material text by hand. The prompt called every place a location whose "structures" must be kept, and always asked for "architectural materials".

- **Character geometry belongs to one person.** One rule names every character in frame and says to replace the stand-in completely, never repeat it, and never turn it into a pillar, pedestal or other object. It explicitly covers cropped, partly hidden and foreground bodies. Each character's body line now also gives its screen position and crop.
- **Setting and material text come from data.** `environment.js` reads the location's part kinds, the category words in part names and the parts visible in this shot. Natural places name only the nature in view. Built structures there are listed by name, or the prompt says there are none. Built places keep their visible structure kinds. A view from a building onto nature alone counts as natural.
- **A wall or platform named as a cliff or rock is nature.** Other built kinds stay built whatever their name says, so a "ridge beam" is still a beam.
- **The material sheet controls appearance only.** It gives no layout and adds no objects.
- **The color legend follows the same rule.** Ground in a natural place is "Natural ground", ungrouped props are no longer called architecture, and floor-level and stair text appears only when such parts are visible.

This extends the earlier rule that the material sheet controls architectural surfaces. It now also covers natural ones.

This is a maintenance fix. Visual Continuity V1 and Medium Semantic Geometry V1 stay completed.

Checks: all 113 tests in `lib/production-3d`, TypeScript and ESLint passed. On the 20 saved shots of the current project, with no AI request, all blocking frames are byte-identical to `c1d3d53`, so only text changed. The updated prompts have not yet been validated in Google Flow. Known limit: a natural place whose part names are not in English relies on part kinds alone.

## 2026-12-25 — Semantic Color by default

The Storyboard preview opens in Semantic Color. This replaces the PoC default of Original, which was chosen while the mode was experimental. The user now uses Semantic Color for Flow and kept forgetting to select it. Original stays one click away: an Original / Semantic tab pill sits over the 3D preview. It is not part of the exported frame. The choice is still not saved, so a reload returns to Semantic Color. Thumbnails (until 2026-12-28, see "Thumbnails follow the color choice") and the bulk ZIP are unchanged.

## 2026-12-25 — Order-independent Flow references

The prompt called references "Image 1", "Image 2" and so on, so attaching them in another order broke the mapping. The user tested filename-based instructions by hand with a shuffled order, and it worked. This replaces the numbered references and numbered filenames.

- **Each reference is identified by exact filename, look and role.** The prompt tells Flow never to use attachment order. All other text says "the 3D blocking frame" instead of "Image 1".
- **The look comes from saved data only:** age, hair and clothing for characters, the saved description for objects, and the reference type for the rest. It is not read from the uploaded image, so it can differ if the upload does not follow the saved data.
- **Filenames have no attachment number.** Frames keep their scene, shot and Semantic Color parts, in single downloads and in the ZIP. Material sheets, master photos and object images that belong to one location carry the location name, because two locations would otherwise both export the same name.
- **Equal names get an ordinal** (`Ana.jpg`, `ana-2.jpg`), following the 2026-12-19 rule against internal IDs. It comes from the saved character and prop lists, not the shot, so an image keeps its name in every shot. Assets cards still download a duplicate name without the ordinal, so use the downloads beside the prompt.
- The default list order stays for convenience. Reference authority, stored images and asset IDs are unchanged.

Flow evidence: one manual generation of Scene 2 Shot 1 with shuffled attachments kept composition, placement, poses, the held object and the natural setting. It used the user's own filename-based text, not this exact output. Order independence in general, and whether Flow reads filenames at all, are not conclusively verified.

Checks: all 114 tests in `lib/production-3d`, TypeScript and ESLint passed. On the 20 saved shots, blocking frames are byte-identical, the text before the references differs only in how it names the frame, and no positional image reference remains. No AI request. Visual Continuity V1 and Medium Semantic Geometry V1 stay completed.

### Accepted as production-ready

The user then ran the generated prompt itself in Google Flow for Scene 2 Shot 1, and it succeeded. Filenames had no order prefix, the prompt had no positional reference, and each reference carried its filename, look and role. Character placement, poses, the water pot, the natural setting and the overall composition were kept. No unwanted architecture or duplicated character geometry appeared, which was the fault behind "Flow prompt follows what the shot shows". Small differences in character scale and environment proportions are accepted.

This is one shot. Filename recognition and order independence across all possible scenes remain unverified. No further prompt work or validation is planned.

## 2026-12-25 — Download all references of a shot

The References list has "Download all". It saves one ZIP with the shown blocking frame and every listed image, under the exact filenames the prompt uses. The frame follows the selected Original or Semantic Color view. A ZIP was chosen over separate downloads because browsers ask for permission when a page starts several at once. An image that cannot be read is named in an error message. The Storyboard ZIP of all shots is unchanged.

## 2026-12-25 — Storyboard controls collapsed by default

Camera, Staging and Shot details start collapsed, because the user does not need them for every shot. An opened section stays open while moving between shots, and a reload collapses all again. "Restage using active location" stays visible while Staging is collapsed, since it signals an outdated location version. Review warnings under a 3D preview, in Storyboard and 3D Locations, are collapsed the same way and always show their count.

## 2026-12-25 — Shot selection in localStorage

Moving between shots, or between 3D Preview and Final image, waited for a full project save, which also raised the revision and made every reference image request a new link. The selected shot and preview tab are now kept per project in the browser's localStorage and change at once.

- They describe what someone is looking at, not the project, so another browser starts from the last shot saved in the project. This is accepted.
- The workflow tab (Script to Storyboard) stays in the project, because changing it can also save the script.
- Generating scenes and uploading a final image still choose the shot on the server, and the browser follows. Changing the workflow tab does not, because the project's stored shot can be older than the browser's.
- Rejected: saving to the project in the background. It would still raise the revision and could conflict with the next edit.

## 2026-12-25 — Final prompt in a modal

The Flow production panel no longer shows the prompt text. The user rarely reads it, and the read-only text box looked editable. View opens it as plain text in a modal, and Copy prompt sits beside View in the panel footer. Warnings about hidden characters and missing references stay in the panel, so copying without opening the modal does not hide them.

## 2026-12-26 — List, create and rename follow Stories

**Decision, by the user:** Buddha Stories works like Stories. The list no longer has a name field beside a New project button. A dashed "Create Story" card opens `/visual-continuity/new`, and the title is required there. The pencil beside the title in the editor opens the same rename dialog Stories uses (`components/RenameDialog.tsx`). Cards use the Stories card layout. The Lab shares the list and create components, and its Palace Dialogue PoC template moved to the Lab's create page.

- A rename does not raise the project revision, because the name is not part of the saved state. It cannot conflict with a running analysis or an unsaved edit.
- Delete stays on the card, because this editor has no options menu like Story options. It is still permanent; there is no Trash here.
- The order is unchanged: last updated first. Stories lists by creation, so a rename moves a Buddha Story to the front.
- The "Untitled project" default is gone, because a title is now required.

## 2026-12-26 — Location version authority, hand conflicts per shot, and nearby landmarks

Requested by the user after the location prompt audit and manual Flow results. Accepted provisionally, then committed after a targeted closeout.

**The approved location version decides how a place looks.** The director used to receive only the script's location description, so its actions could repeat a look the analyzed images do not have. `planContext` now sends the active version's `appearance`, object designs, lighting and parts, and passes the script text as `scriptDescription`, for purpose and story context only. An object matched to geometry is described the same way. Objects found only by an earlier analysis are left out.

- Rejected: replacing the script description with `appearanceSummary`. The summary has no narrative purpose, and the director needs it.
- Existing scenes keep their pinned version. Restage stays explicit. It now also replaces scene lighting that is an exact copy of the old version's analyzed lighting; edited lighting stays.
- Every Flow prompt says that the blocking frame and references outrank any look described in the action, because saved actions may still carry old wording.

**A matched object is described by its version.** `objectDesign` reads the version's design group, then part notes, for the object reference prompt and the Flow attachment. The prop keeps its name and script description in Assets. An image shared by all locations is still described by its prop.

**Hand conflicts block the shot that shows them.** This closes the open item about joined palms while both hands hold the pot. `handConflicts` marks a shot "Needs review" and starts its prompt with REVIEW REQUIRED. The plan is still never repaired. (Superseded on 2026-12-26 by Controlled AI Repair.)

- `freeHands` covers a whole scene, so a declared shot counts only when it has an `unshown` part and is framed on the holder. Any declared part counts, not only a hand gesture: telling them apart would need the keyword detection rejected earlier. A false review is accepted over a missed conflict.
- The scene-level warning is unchanged and still appears for the other shots of the scene.
- Editing a pose or holding clears `unshown`, but not while a hand conflict remains, because that would hide the conflict. Saving an action without changing its text also keeps it.
- Rewording an action still clears `unshown`, because it described the old text. The shot then stays "Needs review" as unchecked, with its own message, while the holder's hands are planned to be free. Nothing recorded can confirm that the new wording fits the prop, and an earlier version of this change let such a shot become ready. Accepted consequence: only a change of holding or a new director plan clears it, even when the new wording is fine.
- The director is told to perform an action as the grip allows, unless the narrative names a gesture that needs the hands. Not yet run with AI.

**A person beside a landmark is described.** `spatial-relationships.js` adds at most one landmark per visible actor, with up to two kinds of visible connected parts, placed as the camera sees them.

- The planned landmark counts within 1.5 m of the body's centre. Anything else, its own connected parts included, counts only within 0.6 m, and an unplanned landmark never for a walking actor. With one wide limit, S3.1 called a root 1.5 m away "next to" the old man, while the root he sits at was hidden from the camera. That prompt now names only the trunk beside him.
- Tilted parts, foliage masses and guessed parts are skipped, because their footprint does not show where the surface is.
- "In front of" and "behind" are used only for seats and doors with a recorded front. Everything else is "beside".

## 2026-12-26 — Spatial continuity work paused

The user keeps the current state and moves to more important work. `a140436` (P1 to P4 corrections) and `5298b34` (buttress fix) stay as they are.

**Known limitation:** Flow can still move a character relative to the scenery between shots. In S3.1 the old man does not reliably stay beside the tree base and its roots, even with the spatial relationship lines and the Master Location attached. Camera composition and character identity are reasonably stable.

Tried outside the repository, with no production code:

- **Longer spatial prompts, a wide Scene Context Frame, and a realistic scene anchor.** The user tested them in Flow and reported that none reliably fixed the drift. The context frame and the anchor are not in production.
- **Depth and contact cues** (sharper cast shadows, ambient occlusion, light distance haze). Rendered for S3.1 only and on hold, not tested in Flow. In that framing the camera crops the old man's seat and the root under him, so no shading can show that contact.

The test packages are kept outside git in `ai-storybook-artifacts/`. Do not restart this work without the user's request.

## 2026-12-26 — Stay at the landmark when the exact spot does not fit

A fourth director run, on `5298b34`, planned the old man "in front of" the banyan with an empty `facingId`. The frames put him on the track, 3.9 m from the trunk, while the prompt said "under the tree". The result is kept in `ai-storybook-artifacts/2026-12-26-director-validation-5298b34/`. The user accepted that report and asked for this fix.

**Cause.** An empty `facingId` falls back to the landmark's own direction. The body's footprint turns with it, and one corner then met a 24 cm root, so the planned spot was rejected. Without a person to face, the next step tried walking surfaces in order of their centres' distance and never the ground beside the landmark. Any facing can hit this; an empty one only made it likely.

**Decision.** When a spot beside, in front of or behind a landmark does not fit, staging first tries 0.3, 0.6 and 1 m around it and keeps the facing. Not applied to "on" placements, broad surfaces, or two people sharing one landmark, which have their own rules. (Superseded for "on" on 2026-12-26: see "Search the intended surface for an `on` placement".)

- Rejected: turning the person until the exact spot fits. It would change a planned facing, and does not help when no direction fits.
- Rejected: requiring `facingId` from the director. Empty means default and is valid.

**A placement that still fails is "Needs review".** Staging marks a character too far from the edge of the planned landmark, without any clear spot, or with an unknown landmark. The limit is what staging itself may use: the 0.8 m gap plus the 1 m shift, or plus the 2.4 m an arrival or departure may take, and 0.1 m of tolerance. It is measured from the edge and in body scale, so a large landmark does not need a larger limit. A single 2.4 m limit was tried first and rejected: over every part of four saved locations, at half, full and double size, it flagged 1 in 80 valid arrivals and missed people moved about 2 m away. The shot list, the Flow panel and the ZIP message show it, and the prompt starts with REVIEW REQUIRED. It applies to every shot of the scene. Someone who stepped within reach to offer a prop is exempt, because that move is intended.

- Saved positions (`mark`) are never moved. A scene planned before this fix can keep a wrong one, and is flagged. Choosing the anchor or placement again clears the mark.
- Accepted consequence: someone who stepped away to offer a prop and then stays there in the next scene may be flagged if their landmark is far.
- The arrival deep inside the hall in plans saved without `travel` (pilot Scene 5) is now flagged. Its frame is unchanged.

Checked with no AI request on 128 shots: five saved plans, and the fourth run's plan merged again. 119 frames are identical. Only scenes 2 and 3 of the fourth run changed. A browser check on an isolated copy showed "Needs review" in the shot list and the Flow panel and REVIEW REQUIRED in the prompt.

**Open: putting a prop down.** A scene can only drop `held`. That frees the hands and clears the conflict, but the prop disappears from the frame and the prompt until it is held again. Nothing records where it rests. No prop change was made. Answered by the next entry.

## 2026-12-26 — A prop can be put down (`rest`)

Status: accepted. A fifth director run, on `854490e`, chose `rest` by itself before a gesture that needs both hands, kept it for four scenes and then carried the prop again. None of its 25 shots has a hand conflict. The result is in `ai-storybook-artifacts/2026-12-26-director-validation-854490e/`. One run, one narrative.

**Decision.** `hold` gets a third value, `rest`, beside `carry` and `offer`. The prop keeps its ID, owner, size, colour and approved image, and occupies no hand, so the hand conflict clears.

- **Staging picks the place, not the director.** The prop is laid 0.75 to 1.2 m from its owner, beside them first. The whole base, plus 8 cm, must sit on one level ground, platform or seat surface, within 0.65 m of the owner's height, clear of scenery, plants, other resting props and every body, with no wall between. A rod lies flat.
- **The place is saved** as `held.spot` (x, z, yaw), like `mark` for a character. Later scenes in the same location version reuse it while the prop stays at rest, even when the owner turns, changes pose or walks away. Carrying or offering clears it. Restaging to another location version finds a new one.
- **No valid place means "Needs review".** The prop is then not drawn, and the prompt starts with REVIEW REQUIRED. A saved place that lost its support, or that a character now stands on, is flagged the same way and never moved.
- **The director may plan `rest`** when the narrative puts the prop down, or just before an action that needs free hands if the narrative does not say the prop stays in hand. This replaces "end held when put down" and "never move a prop to make an action fit" in `HANDS_RULE`. The user approved it. Dropping, duplicating or passing on a prop to fit an action stays forbidden, and code still never changes a plan.
- The prompt names the surface and says nobody holds the prop.
- **An automatic camera may turn when a prop is put down.** A wide shot includes the prop in its framing, and any shot avoids an angle that hides it. In the test plan S5.1 turned 15° and S5.2 and S8.1 30°, because the stone seat hid the pot. Other shots may still crop it, with a warning except in close-ups.
- **A camera the user set ignores the resting prop**, unless the shot is about that prop. Its view equals that of an actor holding nothing. Changing carry to rest can still shift it slightly, because the framing no longer includes the carried prop, exactly as removing the prop always did. With a manual angle that was at most 0.12 m. With only height or distance set, the angle stays automatic, and in one shot (S4.1) the old search picked another angle once the carried prop was gone.

Rejected: a scene-level list of loose props. It would give a prop two sources of identity and ownership, and needs a new director schema and editor.

**Accepted limits.**

- The prop belongs to an actor entry, so a scene without its owner cannot show it. This is a warning, not "Needs review". Showing it would need the scene-level list.
- Editing one scene does not change later scenes, as with `mark`.
- Tables, rocks and other props are not used as supports. Rocks are drawn rounded, so a prop near the edge would float.
- Putting down and picking up are not shown as movements. The next entry makes the wording follow this.

Checked with no AI request. In the saved 21-shot plan, only `hold` was changed by hand in Scenes 5 and 8: S5.1, S5.2 and S8.1 go from a hand conflict to none, and the pot stands beside the kneeling man in all three. With `rest` kept through Scenes 5 to 8, its position is the same in all four, and Scene 9 carries it again. All 128 saved shots keep identical frames and prompts.

Contact was measured by casting rays from the prop's base to the drawn scenery, for eight sizes of the four forms beside every actor in six saved plans. The first version checked too few points and read lying roots as upright, so long rods passed through posts and flat props overhung edges. After the fix, no placed prop is more than 1 cm above or below its surface, and the rest are flagged for review.

A browser check on an isolated copy covered choosing `rest`, free hands, the visible pot, its reference image, the warnings, and the same position after a reload. This showed that the state works, not that the director would choose it.

## 2026-12-26 — Departure direction and the moment a resting prop shows

Two problems from the fifth director run. Fixed from the saved plan, with no AI request. **Unverified: how the director follows the new wording, and whether Flow follows the moment line.**

**A departing walker turned back.** The director's plan was right: walk at the way out, facing the step outside. That exact spot does not support a walker, so staging moved him to the far side, past the step. The direction was then worked out again from the new spot and pointed back inside. The run on `5298b34` has the same fault; its report missed it.

- **Decision.** When staging moves a traveller who walks toward a location part, and the new spot lies past that part, they keep the direction from the planned spot. Position and every other direction stay as they were.
- Only for `walk`, where facing is a heading. Someone who stands or kneels still looks at the part. Facing a person is unchanged.
- Rejected: choosing only spots before the part. It put the walker beside the step, facing sideways.

**A shot said the prop was being put down while the frame showed it at rest.** `HANDS_RULE` asked the director to mention putting it down in the action. The frame can only show the result, and the prompt said both "puts the pot down" and "nobody holds or touches it".

- **Decision, prompt.** A shot that shows a resting prop says which moment it is: putting down has just finished, picking up has not started. The line is left out when the plan lists nothing as unshown, because such a shot has neither.
- **Decision, director.** `HANDS_RULE` now asks for putting down to be worded as already done, and for a picked-up prop to be worded as already in hand. This replaces "mention it in that action". The user approved it.
- Rejected: reading the action text for words like "puts down". It depends on wording and language.
- Accepted: the action text of a saved plan is not rewritten, so it can still say "puts down". The line after it settles the moment. The line is conditional, so it also appears in shots of joined palms or bowing beside a resting prop.

Checked on 153 shots of seven plans. 142 keep identical frames, staging and prompts. Six departure shots turn outward: one scene in each of three plans, and two of those plans are the same run merged twice. Five shots with the pot at rest gain only the moment line. All 27 planned walks were listed: every arrival still faces inward and every departure faces outward. In a sweep of 3,438 made-up walks over the saved locations, 4 changed, all of them walkers who had turned back.

**Remaining limits, left open.**

- Untested: whether the director follows the new `HANDS_RULE` wording, and whether Flow follows the moment line. Neither has run since this change.
- In the fifth run's plan, S6.1 and S8.2 are the same frame, and so are S6.2 and S9.2. Nothing warns about repeated frames.
- S4.2 shows the old man drinking partly hidden behind the young man, without a warning.
- The old man moves 0.3 m between Scenes 3 and 4 although he stays, because a root is under his turned legs in Scene 3.

## 2026-12-26 — Five P1 corrections from the end-to-end audit

Status: accepted after a closeout check. The audit is in `ai-storybook-artifacts/2026-12-26-end-to-end-audit/`. No AI request and no Flow run. Geometry, cameras, staging and saved plans are unchanged.

- **"Facing the camera" now means within 15°.** It used to cover 60°, so people looking at someone beside the camera were described as looking into it. Up to 60° is now a three-quarter view with its screen side. The composition line also says who a character looks at, and "not into the lens" when their face is turned toward the camera side. The target comes from the plan's `facingId`, and is left out when a seat or a walk turned the body more than 15° away from it. A target outside the frame is not named, because naming someone can make Flow draw them.
- **Character descriptions are no longer shortened.** The 90-character cut left "cranial prominence covered, like the rest of the head", which states a covered head. Rejected: a higher limit or cutting at sentences, because either can still drop part of an outfit. Object descriptions keep their limit.
- **A required prop must be visible.** Required means structure, as for characters: every carried or offered prop in a wide shot, a resting one when the camera frames it, and any prop the shot is focused on. Other shots may crop or leave out a prop. A focused prop nobody holds, and a planned prop the staging had to drop, are flagged too.
  - Rejected: looking for prop names in the action text, in line with the earlier rejection of keyword checks. Accepted consequence: a plan where nobody holds a prop that the action mentions is not flagged.
  - **Known legacy gap:** Pilot S2.1, S2.2, S4.1 and S4.2 mention the water pot, but their saved scenes have no holding, so nothing structured says it is required. They show "3D ready" without the pot. Check them by eye, and set the holding or regenerate the scenes before using them.
- **Characters use the same size limit as objects:** 10 pixels of the 320 × 180 check, or 20 when cropped. Below it, a required character is "must be visible" and anyone else counts as out of frame. A subject in frame whose head has fewer than 3 pixels is flagged but stays in the prompt with their reference. The foreground person of an over-shoulder shot is exempt, because a cropped head is normal there.
- **Which warnings block a shot:** the above, plus geometry that is simply wrong: something intersecting, people overlapping, or an offered prop out of reach. Framing notes do not: a small but recognizable secondary character, crossing the dialogue axis, partial obstruction, slight shifts. "Ground contact unresolved" also stays a note (see the closeout below).
- The shot list, header, prompt and ZIP message read the same reasons. The list and the ZIP now run the visibility check too.

Checked on the 153 saved shots: all frames, cameras, positions, warnings and, except one, attachments are identical. "3D ready" went from 131 to 127. New reviews: ORIG S4.1 and S5.1, and S4.1 of the third run in both of its copies. "Facing the camera" went from 149 uses, 118 of them more than 15° off, to 30, none of them off. ORIG S10.1 no longer lists or attaches someone seen as a single pixel. Undoing only the new wording gives back the old prompt text in the other 152 shots.

**Closeout.** 25 of the 127 ready shots still carry one of these notes. None moved from "Needs review" to ready, and no warning was reworded or removed.

| Note | Shots | Why it does not block |
| --- | --- | --- |
| Small secondary character in a wide shot | 9 | 55 to 102 pixels with a visible head; the main character has over 500. Two of them also have a partly hidden pot, still above the size limit, described and attached. |
| Camera crosses the dialogue axis | 8 | Accepted earlier; the subjects are visible. |
| Body or hands partly hidden | 3 | The person is recognizable. |
| Ground contact unresolved | 5 | The seated old man in Scene 3 of ORIG and D5. His body is on the ground, not floating. In the two scenes measured, one corner of his footprint lies over a 0.24 m tree root, so his legs can touch the root in the frame. A real but small staging flaw, left open. |

In the browser, ORIG S4.1, S5.1 and S7.2 showed the review status and the prompt warning. S8.2 showed the new eyeline and the full description. S10.1 had no Buddha in the prompt or the attachments. All 25 shots of D5 showed "3D ready". Saved projects were unchanged afterwards. The ZIP download was not run in the browser.

**Unverified:** whether Flow follows the eyeline wording.

## 2026-12-26 — Generic semantic color classification

Status: approved by the user after a PoC, and in production. It supersedes two decisions: one green for vegetation with design-group colors for all unassociated objects ("Semantic Color blocking PoC"), and paths left in the floor color ("Medium geometry standard"). The audit, frames and prompts are in `ai-storybook-artifacts/2026-12-26-semantic-color-poc/`.

**Why.** The colors merged things an image model must tell apart and split things that belong together. The forest trail had the ground color. Trunk, roots and leaves were one green. Each grass patch, hill or forest mass recorded as a prop took a color from the character palette, so the forest ran past the 12 named colors into "marker 13".

**Rules, in order.** They read kind, `usable`, parent, position, size and category words. No location or story names.

- **Saved identity first.** Characters, held props and associated objects keep their own color, even when the object is a rock.
- **Nature by meaning, not by recorded kind.** Tree wood, foliage, and natural stone and terrain. Trunk, branches and roots share one color on purpose, so a root still reads as part of its tree. A tree drawn as one part gets both wood and leaves.
- **Walkable surfaces by function.** The widest ground slab is the base. Ground nobody can stand on is water or a barrier. A path word, or any smaller ground slab lying on the base, is a path or separate ground area; the geometry half works for names in any language. Steps, corridors and other platforms keep their rules.
- **An unknown type is named, not guessed.** It has a reserved color and the legend prints its name. The old fallback called it "Structural architecture" in a grey close to the walls.
- **The legend describes the frame.** It lists visible markers with the members in view, and prints the color measured in the frame. The material color it used to print is lighter than what scene light and tone mapping produce, so a blue character's pixels were closer to the charcoal of the pillars. A level surface uses its top, because its sides are darkened.

**Rejected**

- Sage for paths, to share the corridor color: a winding grey-green strip looks like a stream. Tan was the option whose rendered pixels stayed closest to their own legend color.
- A redder wood color: too close to a red character. A darker one: too close to beams.
- Coloring leafy hills as stone: they are drawn as foliage, and the stone color blended with the palace railings.
- Merging roof, ceiling and beams, or adding a color per platform level: the first loses a useful distinction, the second adds clutter.

**Checks.** On 24 frames (21 saved shots and 3 views of the archived palace draft), cameras, placements, visibility, display geometry, character colors, attachments, Original mode and all prompt text outside the legend equal `a92a39f`. Path against ground went from ΔE 0.3 or less to about 21, and pixels whose nearest legend color is the right one from 68.5% to 97.9%. The three palace frames are byte-identical. The production frames differ from the approved PoC frames in at most 18 pixels, by at most 8 of 255 levels. No AI request and no Flow run.

**Known limitations, left open**

- Whether Flow follows the colors better is unverified.
- Two levels with the same color merge when seen from far away at eye height, for example dais and terrace, or two stair treads.
- Trees seen behind beams are closer in color than before (ΔE 9 to 14, was 25 to 31). So are yellow stones on a tan path (12, was 30).
- Scene light tints the markers. The monastery's "muted khaki" ceiling renders brown, so name and measured color can disagree. Night scenes were not checked.
- A smaller ground slab that is not a path, such as a rug recorded as ground, shares the path color.
- A rock or platform whose name is not in English keeps its general category.
- Visible pieces under the size limit are not in the legend.
- Beyond 12 objects, colors are readable but not guaranteed to be far apart. They still depend on the project's current set of characters and objects.

## 2026-12-26 — Asset cards: prop groups and file names

Status: requested by the user. UI only; saved data, matching and prompts are unchanged.

- **Props are shown in two groups.** Handheld Props can take a reference image at once. Location Objects need a 3D location first, so that note appears once under the heading instead of on every card. Rejected: marking the waiting cards by color, because it does not say why they differ.
- **A waiting Location Object has no Copy prompt**, because its card has nowhere to upload the result yet. Copy object prompt and the upload appear once a 3D location contains a match. Choosing a handheld form moves the card to Handheld Props.
- **The copy icon beside a card title copies the file name form** (`Sumana-s-Old-Mother`), not the title. Location image files also end with their direction. The icon in the Storyboard reference list copied the plain name until 2027-01-02, see "Reference rows show the file name".
- **Handheld settings are collapsed by default** to a one-line summary. They stay open while values are edited, so the component must not be keyed by the handheld values again.

## 2026-12-26 — Parallel location analysis

Status: requested by the user to save time. It supersedes "one at a time" for Analyze All and Re-analyze All. The number of AI requests is the same.

- **Two locations at once** (`PARALLEL_LOCATION_JOBS`, used by the worker and the editor). Four was the first choice. The user lowered it because the worker runs on an 8 GB Mac that already swaps, and each job is its own CLI process. The memory per job was estimated, not measured. Keep it under six, a browser's usual limit of connections to one host. Only location analysis runs in parallel. Every other worker job still runs alone, because asset extraction and scene planning read and replace the whole project.
- **A finished analysis is added to the project as it is then**, not as it was when the request started. The route reads the latest revision, changes only that location, and tries again when another save came first. So `analyze` no longer refuses an older revision; all other actions still do. It does refuse when that location's master images changed while it ran.
- **A failure stops the waiting locations, not the running ones.** The cause is often shared, such as sign-in or a usage limit. Finished locations stay saved, and Analyze All continues with the rest.
- **Stop** ends all running analyses. As before, one that is already being written when Stop is pressed can still be saved, and the page then asks for a reload.
- Rejected: one request for all locations, because a single failure would lose every result and the worker's time limit covers the whole request. A queue in the worker was not needed, because the editor already holds the rest back.
- `scripts/dhamma-codex-worker.test.ts` starts the real worker with a stand-in CLI and no AI request: two locations at once, everything else refused, and the place freed after a failure, a stop and the time limit.

The worker must be restarted for this. An old worker refuses the second location, and the message says to restart it.
**First real run (Claude Code, two at a time).** One location finished in 3.2 minutes. Two others stopped at exactly 4.0 minutes, the old limit, and showed only "returned 502". The third had run alone for most of its time, so running in parallel was probably not the cause.

- **A location analysis may now take 10 minutes** (`LOCATION_JOB_TIMEOUT_MS`). Other jobs keep 4 minutes. The longer limit has not been tried with a real analysis yet.
- **A job that runs out of time says so**, and suggests a faster model or lower effort, instead of a bare 502.
- The production route calls the worker with `node:http` instead of `fetch`, because Node's `fetch` gives up when no response starts within five minutes. Do not change it back.
- The route keeps `maxDuration = 300`. That is not enforced by the local server, where the worker runs. A deployed site would still be cut off at five minutes.

## 2026-12-26 — Search the intended surface for an `on` placement

Status: reviewed as a PoC in a temporary copy, then approved. It supersedes "not applied to `on` placements" in "Stay at the landmark when the exact spot does not fit".

**Cause.** The village scene planned the old mother cross-legged on a 3.4 × 0.75 m doorstep. The metadata was right and there was room beside the water pots, but staging tried only the middle of the surface. A pot stood there, and the folded legs passed the front edge by 3.5 cm. The next step looked around the person she faces, so she sat on the ground 2 m away. Any surface with something in its middle had this problem.

**Decision.** When the planned spot does not fit, staging takes the nearest clear spot on the same surface (`spotOnSurface`), before looking anywhere else.

- A planned spot the old check accepts is never moved. Pose and facing target stay as planned. Saved `mark`s and the other placements are untouched.
- A searched spot must hold the whole body: every footprint point level on the surface, no solid part inside the body, and no contact with another character. Sloped parts are measured at each point, because a roof reaches lower than its recorded height.
- The search walks a 5 cm grid, nearest first, with a fixed order for equal distances. A 2.5 cm grid runs only when nothing fits. Surfaces longer than 6 m get a proportionally wider grid.
- Seats use the same search when the middle is taken or two people share it. Someone with legs hanging down only slides along the seat. A seat too small for folded legs still falls back to `sit-seat` with a warning.
- An arrival or departure `on` a landmark tries its surface before the ground beside it.
- **An `on` placement that ends off its surface is always "Needs review"**, also when it is close. The older limit of 1.9 m let a person stand beside a step they were planned on. Arrivals, departures, saved positions and someone who stepped away to offer a prop keep the older limit. (Narrowed on 2026-12-26 to people who walk or offer: see "Reliability of the ready status".)
- Rejected: changing the surface's `usable` value or removing the pots. The first loses the pose, the second still fails on the front edge.
- Rejected: applying the full body check to planned spots. It would move people in accepted frames.

**Checked offline, without AI.** 24 small surfaces in four saved locations, five poses, with a partner: 77 of 120 planned spots were valid and stay identical, 10 are now on their surface, and 33 have no room and are all flagged (30 before). In the live project only the two shots of Scene 1 changed out of 38. The 21 pilot shots are identical. 571 valid saved positions and 780 cases with other placements are identical.

**The camera moved in Scene 1 because the people did.** `cameras.js` is unchanged. An automatic camera is chosen from the focus character's position and facing and the side of the dialogue. The mother now sits on the doorstep and faces outward (16° instead of -140°), so the camera crossed to the other side of the pair. Its angle to her face is the same as before: 65° in the wide shot and 30° in the medium shot. Operator values are used exactly. A manual yaw keeps its world direction and a manual field of view keeps its value. With only height, distance or field of view set, the direction is still automatic and follows the character.

**Known limits, left as they are.**

- (Superseded in part on 2027-01-02 by "Wide shots of a place": a centre far from the scene is no longer used.) Surfaces of 6 m or more on both sides keep the older rules: a few spots around the person faced or the planned point, all on the surface, not the nearest one.
- Two of the 77 unchanged spots already touch something the old check misses, because it tests only the middle of the body. Both are on the right hut porch, where a person kneeling or sitting on the floor has a limb in a post. They are not flagged.
- A surface with no room costs up to about 0.3 s per scene, against 0.1 ms normally, because both grids are walked. All 23 live scenes together take 40 ms instead of 30 ms.
- The two director plans kept in `ai-storybook-artifacts` were not replayed. Their location and character IDs do not match the saved projects used here.
- Standing `on` a part marked `blocked` is not searched and keeps the older limit.
- The cases above were run by a script outside the repository, with results in `ai-storybook-artifacts/2026-12-26-on-placement-poc/`.

## 2026-12-26 — Reliability of the ready status

Status: reviewed and approved. The gaps come from `ai-storybook-artifacts/2026-12-26-coverage-gap-review/`. Every fix started from a failing test with made-up scenes. No AI request and no Flow run.

**Why.** Four situations could show "3D ready" for a shot that was wrong or never checked.

- **A frame that cannot be drawn is "Needs review".** Verified first in a browser with WebGL disabled: all four shots of a test project and the main preview said "3D ready" or "Final ready". The shot list treated an error as "nothing to review", and the preview header read a missing frame as fine. Both now use `needsReview` and `shotStatus` in `prompts.js`. The header also says "Checking view" until its frame is drawn.
- **Only a walk may end beside a surface it is planned `on`.** The older exemption covered every `travel` and every saved position, so someone planned to kneel on a step could be on the ground beside it unflagged. Offers keep their own exemption.
- **Whoever stays where a walk or an offer left them is recorded beside the landmark.** `continueStaging` stores the real side (`left`, `in-front` and so on) instead of `on`. Without this, the narrower rule would flag every arrival that then stays. Only new plans get this. In an older saved plan, such a person can now be flagged; choosing the placement again clears it. None of the 59 saved shots checked has one.
- **Choosing an anchor or placement removes `travel`, unless the character walks.** The operator's choice replaces the director's arrival. A walk keeps it, because it still arrives, only somewhere else. Restaging keeps it too: without it, people who leave would be put in the middle of the ground.
- **A character planned twice in one scene is "Needs review" in every shot.** Any change to that character under Staging keeps the first copy and removes the others. Rejected: refusing the whole plan, which loses a job of several minutes, and silently keeping one copy, because nothing says which one the director meant.
- **A drawn pose that differs from the planned one is "Needs review"**: an unknown pose, `sit-seat` without a seat, or a seat too small for folded legs. These were notes before.

**Access.** `access.test.ts` runs the real route code signed out, without the feature, and against another user's project and images. `access-policies.test.ts` applies every migration to a temporary Postgres on this computer and acts as three test accounts. It is skipped where Postgres is not installed. Loosening the policies on purpose makes it fail. Both layers held, so nothing was changed. **This is verified against the local test database only, not the live one.**

**Checked on saved plans.** All 38 live and 21 pilot shots keep identical staging, cameras, warnings and review status, also when their scenes are planned again from the saved anchors.

**Render check in a browser.** The real editor was bundled outside the repository with a made-up project and opened in a browser, without signing in or saving. With WebGL disabled, the four shots and the preview header went from ready to "Needs review". With WebGL on, frames were drawn, the two valid shots stayed "3D ready" and "Final ready", and the misplaced and the repeated character were "Needs review", with the reason beside the prompt. The pose rule was added after that check and is covered by tests only. The signed-in website and the ZIP download were not run.

**Known limits.**

- The live database was not read. The policy test proves what the migrations define, not what is deployed, and Supabase itself is represented by a small stand-in.
- Two characters with the same name still share a facing target, because staging looks partners up by name. An expected-failure test records it. The shot is not flagged.
- Drawn elbows and knees reach past the footprint staging checks. Beside an object, someone sitting on the floor can overlap it by up to 12 cm. Neighbours sitting 0.8 m apart can overlap by about 5 cm. Neither is flagged.
- When another tab saves during scene generation, the finished plan is refused and lost. The error is clear and nothing saved is damaged.
- Editing one scene still leaves later ones as they are, without a note when a resting prop moved.
- No automated test draws a real frame, because the test setup has no browser. The check above was done by hand.

## 2026-12-26 — Must fix and Check cards

Status: requested by the user. Display only: which messages block a shot, the Flow prompt and saved data are unchanged.

- **Each problem is one card with Expected, Actual and Fix.** Before, all blocking reasons were joined into one line after "Needs review:".
- **Two levels.** "Must fix" is everything that makes a shot "Needs review", shown in the Flow panel. "Check" is every other note, folded under the 3D preview where "Review warnings" was. A reason under Must fix is not repeated under Check.
- Rejected: High, Medium and Low. A middle level does not say whether the shot can be used.
- `review-issues.ts` turns the existing messages into cards by their wording, because the Flow prompt needs the same sentences. Rejected: rebuilding every message as data at its source, which touches all staging and camera code for no change in behavior. A test reads the message texts from the source files and fails when one is new or reworded without a card. Unknown wording is shown as it is.
- A frame that cannot be drawn now has its own Must fix card. Before, the shot said "Needs review" without a reason in the Flow panel.
- In the 3D Locations step every note is "Check", also for an incomplete analysis, because "Use anyway" is allowed there. Its "Needs review" label stays.

## 2026-12-26 — Controlled AI Repair

Status: policy approved by the user. It supersedes "the plan is never repaired". Only a proof of concept exists, as a patch in `../ai-storybook-artifacts/2026-12-26-shot-repair-poc/`. Nothing is in the app yet.

- **AI chooses names, code computes positions.** A repair may change only `shot.view`, and an actor's `partId`, `placement` and `pose`. `view` is a word such as "left" or "high" that the camera compiler resolves, so AI never writes camera numbers. Manual cameras and edited fields are not touched.
- **Scope:** character placement, pose compatibility, and visibility of required characters and props. Holding and hand conflicts wait for Phase 2, and are still only reported.
- At most two requests per scene. A view is tried before staging. Staging is judged on every shot of the scene and against the neighbouring scenes.
- **A clean result is not enough.** Removing a person, a prop, a free hand or a declared gesture, or changing the shot type, also clears a warning. Every field outside the allowlist must therefore be unchanged.
- **A repair may not make the picture worse.** The first accepted view showed the prop but left the people tiny, and another hid a character behind a wall. Neither is a blocking message, so candidates that newly add such a note are refused. Accepted consequence: some scenes stay unresolved although every blocking check would pass.
- A character may not be moved away from the landmark the plan names, nor may a wrong position be fixed by renaming the landmark.
- A failed repair leaves the plan as it was. A candidate needs the user's approval and the same project revision. Approval is always needed, because saved plans do not record which fields a person edited.
- Rejected: letting AI edit camera coordinates, and repairing later scenes automatically. A change that breaks a neighbouring scene is refused.

- **A repair may not make a required person small in a wide shot.** The visual review found a candidate that showed both people by moving back until the shot's subject fell from 32% to 12% of the frame height. The compiler's existing 14% note now refuses it. Someone who was already that small, such as a distant seated figure, does not. Accepted consequence: a deep wide shot that newly makes a person small is refused even when it would suit the story.

After the review, 4 of 5 synthetic scenes and 1 of 3 saved scenes have an accepted candidate, from 10 requests in total. The user accepted the proof of concept provisionally; production integration is not approved.

## 2026-12-26 — Diagnose before repairing

Status: direction set by the user. Investigation only; nothing is in the app. Report: `../ai-storybook-artifacts/2026-12-26-repair-diagnosis/`.

- **The goal is to find the cause of a Must fix, not only to clear it.** Only an AI planning error may be repaired by AI. A code bug gets a reproduction, a root cause and a test, and the plan stays as it is. Missing data, unsupported actions and unknown causes are reported as such.
- **Corrects the repair test above.** Of its eight scenes, two were planning errors, and none of the three saved ones. Three of the five accepted repairs changed a plan that was reasonable: one had lost its travel record in an older format, and two asked for sitting on a platform edge, which staging does not support.
- A message does not name its cause. "Planned at X but placed away from it" came from old data in one scene and from an occupied step in another. A camera message hid a staging bug.
- **Bug, fixed on 2026-12-27** (see "Elevation of a placement"): staging took the highest standing surface above a point, so someone planned beside a ground-floor pillar under a mezzanine was put on the mezzanine, with no message.
- **Open limit:** the camera search looks further only when a character is hidden, not a required prop. Usable cameras exist for the arrival shot, so the hidden pot is not a physical limit. Retrying for props alone finds a camera that makes people too small.
- **Failed repair is not evidence of a code bug.** A code bug needs a plan that meets its preconditions and a drawn result that contradicts it. Without proof of one cause the answer is unknown.

## 2026-12-27 — Elevation of a placement

Status: approved by the user. Corrects staging, which took the highest standing surface above a point: someone planned beside a ground-floor pillar under a mezzanine was put on the mezzanine, with no message.

- **The planned landmark decides the storey.** Something beside a landmark belongs to the floor the landmark starts on, also when it reaches through upper storeys. A hanging landmark belongs to the floors below its middle. `on` a walkable part means its top. Surfaces a person could walk under are ceilings, not floors.
- The same rule covers seated feet, props put down, and people above each other, who no longer collide or count as overlapping.
- **A placement on another storey is Must fix,** whichever step caused it, including stepping up to offer a prop. The search never uses another storey as a fallback.
- **Known limitation: the 1.8 m threshold.** A storey is a height difference of 1.8 m or more, about a person's height. Someone who ends less than that above or below the planned level, for example on a 1.5 m terrace beside a ground pillar, is neither moved nor flagged. The same number decides whether a surface is a ceiling, so a deck with less room under it still counts as the floor. Rejected: 1 m. It moved 42 valid placements beside a 1.4 m dais in a saved location. Do not lower it without repeating that comparison.
- A resting prop's `spot` gets a fourth number, its height, only where another storey is above it. Older spots there use their owner's storey, because nothing recorded says which one was meant.
- Plans, saved positions and geometry are unchanged. All 15 saved validation scenes and every tested placement in the 12 single-storey location files gave identical staging. Live projects were not checked.
- Browser check: people beside ground pillars stand under the mezzanine, a placement on it is unchanged, and seven frames of three saved scenes are pixel-identical. Two people 20 m apart in one wide shot are now "Needs review" because one is too small, which the wrong floor had hidden behind another message.

## 2026-12-27 — Diagnosis-first proof of concept

Status: approved as an experiment; see "Diagnosis and repair in the Storyboard" below. Patch, cases and results: `../ai-storybook-artifacts/2026-12-27-diagnosis-poc/`.

- **A cause needs proof by experiment, not by message.** The check changes one thing on a copy and looks whether the finding goes away. A planning error needs both a plan that contradicts saved facts and an allowed change that puts it right. Otherwise the answer is unknown.
- **The defect rules do not use the staging's own surface lookup.** Sharing it would hide a defect there. They also run when nothing was reported, because the wrong-floor bug had no message.
- A better camera that the automatic search missed is only a suspected defect. A defect is confirmed when the drawn result contradicts a plan that nothing prevents, and it is reported with the fewest parts that reproduce it.
- Repair waits while the scene has a confirmed defect or a missing record, because the same pipeline judges the repair. It may change only the fields the diagnosis names.
- Hand conflicts stay unknown: the director may keep a conflict on purpose, so the plan alone does not prove an error.
- It found one bug in the app, the side of a landmark measured along the wrong axis. Fixed in the next section.
- Known gaps: a wrong storey beside a hanging landmark is not detected, and a defect in a tight place is reported as unknown.

## 2026-12-27 — The side of a landmark follows its front

Status: approved by the user. `stageScene` measured the edge along the part's own width and depth, then turned by `frontDeg`. Where the two directions differ, a person in front of a 22 m parapet stood 10.9 m away and the shot needed review.

- **The edge is measured in the direction the person is placed,** from the real outline of the part, for any front, size or shape. `placementAt` uses the same measure, so the next scene names the same side.
- Rejected: swapping width and depth at quarter turns, which leaves other angles wrong, and correcting `frontDeg` in saved locations, which are approved geometry.
- Placements at parts whose front follows their own axis are unchanged, as are saved positions and all 18 saved scenes. Live projects were not checked: an unsaved position there may move, which is the correction.
- The diagnosis rules stayed frozen. The false reports are gone, and a real planning error at the same parapet still goes to repair.
- The test cases the diagnosis misses are listed apart in `../ai-storybook-artifacts/2026-12-27-landmark-side-fix/`: seven silent ones at hanging landmarks, and eleven reported as unknown.
- Browser check: a guard planned in front of the parapet now stands beside it, and five frames of two saved scenes are pixel-identical. The 18 warnings at the two distant courtyard buildings were there before: the buildings lie 10 m outside the ground, so nobody can stand by them.

## 2026-12-27 — Diagnosis and repair in the Storyboard (experimental)

Status: V1, approved by the user as an experimental feature. The diagnosis rules, limits and test cases are those of the proof of concept.

- **Permanent requirement from the user: every solution is generic, reusable, metadata-driven and story-independent.** A rule reads plan fields, part data and geometry, never a story, place, character or project name.

- **A person starts every step.** "Find the cause" runs in the browser without AI. "Create AI repair" is offered only for a proven planning error, with at most two requests per press. "Approve and save" is the only step that changes the plan. Diagnosis and repair are separate buttons, so nobody spends an AI request to learn that the cause is something else.
- **Only planning errors reach AI.** A code defect gets a bug report to copy, with evidence and the data to reproduce it, and no script, action or dialogue. Older data, unsupported actions and unknown causes get an explanation. A missing travel record is only explained, not filled in, as the user asked.
- **The server checks an approval again.** It cannot draw frames, so it trusts the browser for what a frame shows. It repeats everything else: allowed fields, story intent, continuity, new staging problems, and the project revision. It takes the list of changes, never a finished scene.
- A person's changes of part, placement or pose are now recorded in `edited`, and a repair leaves those fields alone. Older edits are not marked, so the panel says so. A manual camera value, or Reset, removes a view chosen by a repair.
- A result belongs to one scene and one revision. Any saved edit discards it and stops a running request. (Since 2026-12-28 only an edit that could change the result discards it, see "Diagnosis results are kept in the browser".)
- The panel appears only in scenes with a known problem, so a defect without any message is not looked for in scenes that look ready.
- The worker has a new job, `repair`. An older running worker answers 400, and the app then asks to restart it.
- **What was validated with stand-ins:** the browser check ran a copy of the app with a file in place of the database, no sign-in, and a fixed AI answer. Route tests mock the database and the worker. So saving through Supabase and its access rules was not exercised for the new actions.
- **What is not verified:** how the real AI answers a repair request sent from the app, how often its answers pass the checks, and how long they take. Live projects were not checked. The user validates these next through the normal website.

## 2026-12-27 — New shots search for a camera that shows everything required

Status: approved by the user. Evidence is in `../ai-storybook-artifacts/2026-12-27-root-cause-corrections/`. No AI request.

**Causes.** A wide camera only aimed at the middle of the group, so people who stand far apart became tiny. It searched further only when someone was fully hidden, although a required prop that cannot be seen already blocked the shot. An over-shoulder camera zoomed in on a distant subject without a limit, so the foreground head filled up to 38% of the frame. The view checks used the plain shapes of `buildPart`, where a tree crown reaches the ground, and rejected views that the drawn frame shows as clear.

**Decision.** This replaces two earlier rules, for new shots only: "search further only when a required character is fully hidden", and "cameras keep the primitives".

- **Wide.** When the usual frame leaves someone under 10% of its height, without a visible head, or without a required prop, the camera also tries views from near each person. A view must show everyone and every required prop, and it is judged by the drawn shapes (`display-part.js`). If none passes, the usual frame and its messages stay.
- **Over-shoulder.** When the foreground head covers more than 15% of the frame, the camera steps back.
- (Superseded for new shots on 2026-12-28: see "New shots compare how clearly a camera shows the subject".) Partial obstruction still does not start the search. The usual camera choice and staging still use the plain shapes, so frames that already pass do not move.
- A manual camera and a view chosen by an approved repair are never searched.

**Saved shots keep their camera.** Cameras are computed on every load, so the new rules would silently change frames that Flow images were made from. `Shot.cameraRules` records the rules a shot was planned with. New scene plans save 2. A shot without the value keeps its old frame. The existing Reset button moves a shot to the new rules, unless it has an uploaded final image.

- Rejected: writing today's camera into each saved shot. It would mark every camera as manual and need a rewrite of live projects.
- Rejected: protecting only shots with a final image. A Flow image can exist without having been uploaded, and the app cannot know.
- Accepted: saved shots with a poor frame do not improve until a person presses Reset, and one with a final image cannot move to the new rules.

Measured on 196 saved shots with the new rules switched on: 18 wide shots missed something required, now 1. Three over-shoulder shots had an oversized head, now 1. The other 177 were identical. The two left are listed below. A shot that searches takes 0.1 to 1.3 s. The 10% and 15% limits were chosen on this data and not tested on a new story.

Browser check on an isolated copy with a stand-in database: saved shots opened with their old frame, Reset moved a wide and an over-shoulder shot to the new rules, a shot with a final image kept its frame after Reset, a manual camera did not move, and the choice survived a reload. Live projects were not opened.

**Known limitations, left open:**

- A wide shot of people far apart in a long hall with a very small required lamp: no view shows everyone and the lamp at a readable size. The usual frame and its messages stay.
- An over-shoulder shot with a person against the back wall: the camera cannot step back far enough, so the foreground head stays over 15% of the frame.
- A Flow image made outside the app and not uploaded is unknown to the app. Its shot keeps the old camera on load, but Reset moves it to the new rules, and the frame may then differ from that image. Upload the final image first to protect the frame from Reset.

The experimental repair loop is not integrated. Its patch is kept with the evidence.

## 2026-12-27 — Script tab is a minimal text editor

Requested by the user: the Script tab gets an editor instead of the text box, and the workflow stays as it is.

**Decision.** `NarrativeEditor.tsx` offers bold, italic, one heading level, undo, redo and copy. The project still stores the script as plain text, so autosave, tab saving, asset extraction, scene planning and the "Narrative changed" check are unchanged. `lib/tiptap/narrative-text.ts` converts between the text and the editor.

- Formatting is stored as Markdown (`**bold**`, `*italic*`, `## heading`), so the AI receives these marks as part of the narrative. Their effect on extraction and planning has not been measured. Changing only the formatting counts as a narrative change.
- Opening a script changes nothing, so existing projects do not ask for a new extraction.
- Lists, links and other formatting are off, because the saved text could not restore them. The trailing empty line is off, because it would mark an unedited script as changed.
- Typography is its own (`.narrative-doc`): 17px, line height 1.9, 700px wide, and short blank lines. The Stories values were compared in the browser on a Burmese script: lines were tight and paragraphs about 50px apart. Stories keeps its values.
- Rejected by the user: the Stories screenplay editor with its Scene, Action and Dialog blocks. Buddha Stories scripts are plain prose.
- Rejected: storing a Tiptap document as Stories does. It would change the saved state and every reader of `production.script`.

## 2026-12-28 — Diagnosis checks frames without drawing the picture

Requested by the user, because "Find the cause" slowed the page down. A camera problem checks 144 cameras, and each one staged the scene, built the place, opened a WebGL context, drew the lit picture and exported a PNG. The checks read only the object-ID pass.

**Decision.** `createShotChecker` in `render.js` keeps one place and one WebGL context for all frames of a request and draws only the ID pass. The scene is staged once per request. `actorSeen` and `reviewOf` are shared with `renderShot`, so the preview and the checks cannot disagree. The number of cameras, the rules and the messages are unchanged.

- Measured on saved copies in headless Chrome on an M1: a camera problem went from 15.0 to 2.9 s and from 5.7 to 1.9 s. All 31 scenes gave the same diagnosis and the same frames, and 47 preview pictures were identical. Live projects were not opened.
- Superseded the same day by the next section: the checks no longer run on the main thread.
- Rejected: fewer cameras, or stopping at the first good one. Both change the evidence shown.

## 2026-12-28 — Diagnosis and repair checks run in a Web Worker

Requested by the user, so that the page stays usable during the checks.

**Decision.** `diagnosis.worker.ts` runs `diagnoseScene` and `repairScene`; `diagnosis-client.ts` starts one worker per job and ends it when the job finishes or is stopped. The AI request is still sent by the page, which holds the session and the progress log. The rules, results and the two-request limit are unchanged.

- Measured on the same saved copies: the longest page freeze went from 1,095 to 5 ms for a staging problem. All 31 diagnoses and both repairs tried, with fixed answers, were identical to the old code. Stop ends a run at once.
- Checked in the running app in Edge on one live scene, without saving: the worker loads, Stop works and the diagnosis appears. The before and after pictures of a repair are still drawn on the page.
- **Open: some scenes are still slow.** That live scene (100 parts, three shots) took over a minute. The likely reason, not measured, is that every tried staging change also repeats the camera search for each shot. Skipping it is not a plain speed-up, because "Camera intersects scene geometry." counts as a finding.
- A browser without `OffscreenCanvas` gets an error message instead of false "cannot be drawn" findings.

## 2026-12-28 — A repair is approved shot by shot

Requested by the user: look at each repaired shot and take it or keep the original. Not a choice per changed field.

**Decision.** "Review shots" opens a dialog with the original and the repaired frame of every affected shot, and "Keep Original" or "Approve Shot" below them. Nothing is saved until every shot has a choice and "Save approved shots" is pressed.

- **Supersedes in part "staging belongs to the whole scene".** A shot may now carry `staging`: `partId`, `placement` and `pose` per character. Props, facing and hands still come from the scene. `sceneForShot` in `shot.js` applies it, and `resolveShot` uses that everywhere.
- If every affected shot is approved, the scene itself changes, as before. Otherwise the scene stays as it is and only the approved shots get their own positions, so a kept shot cannot change.
- The whole repair is still judged on every shot, by the browser and again by the server, before the choice is applied.
- **Accepted consequence:** a character can stand in different places in two shots of one scene. The dialog warns about it. The next scene continues from the scene's position, not from a shot's own one.
- Under Staging, a shot with its own positions says so. Part, placement and pose then change that shot only, and "Use scene positions" removes them. A view that the repair chose stays; Reset under Camera removes it.
- "Restage using active location" removes the positions of single shots, because their parts may not exist in the new version.
- Diagnosis does not explain or repair a staging problem of a shot's own position, since the scene's plan is not its cause.
- Rejected: choosing single changes (the user does not want it), and asking AI for another repair that fits the kept shots (not needed, since shots can be separated).
- Checked in Edge on a live scene with a fixed answer in place of AI and saving blocked in the browser: dialog, choices and the request sent. Saving was tested with a mocked database only.

## 2026-12-28 — Diagnosis results are kept in the browser

Requested by the user: a refresh or a look at another scene lost the diagnosis and the AI proposal, which cost over a minute and up to two AI requests to get back.

- `diagnosis-store.ts` keeps the diagnosis and the proposal of each scene in localStorage, per project. The frames are not stored; "Review shots" draws them again.
- **An edit discards only the results it could change.** Requested by the user, because saving a repair of one scene lost the results of all others. Each result is kept with a hash of what the checks of its scene read: the scene, its location version, character names, props, the scenes it shares positions with (the one before, the one after, and the last one in the same place with the same character), and who held what earlier. A new check that reads something else must add it to `basisOf`.
- A final image, the Master photo switch, the script and changing tabs do not discard anything. The revision is not compared for that reason.
- Not chosen: discarding every later scene in the same location. It is simpler, but most scenes of a story share a few places.
- Accepted consequence: another browser or device does not have the result, and leaving a scene while a check runs still stops it.
- The server checks an approval as before, so an old stored result cannot save something invalid.

## 2026-12-28 — A person can accept a shot as it is

Requested by the user: a shot marked "Must fix" may still be good enough. Supersedes in part "Must fix blocks the shot".

- **"Accept as is" under the Must fix cards** saves `shot.accepted`: the exact problems, and a hash (`basis`) of what decides the frame. The plan does not change. "Undo" removes it.
- **The status is "Accepted by user", never "3D ready" or "Final ready",** also with a final image, because the checks did not pass.
- The Flow prompt loses its REVIEW REQUIRED lines, and "Download all" no longer names the shot as a problem. The rest of the prompt stays, including a required character that is "not visible in the 3D blocking frame".
- The problems stay readable under "Known problems", and Diagnosis stays available.
- **The acceptance ends** when a new problem appears, or when the shot's camera, type, action or positions, the location version, or a prop it uses changes. It then says so. Another shot, the final image, the Master photo switch, the lighting and a disappeared problem do not end it.
- **A frame that could not be drawn cannot be accepted,** nor can a message without a code in `review-issues.ts`. The server cannot draw, so it takes the problems from the browser, but refuses a shot whose staging fails.
- The hash sorts field names, because the database returns them in another order.
- Checked in Edge on a live scene with saving replaced in the browser: button, status, prompt, problems and Undo. The real database was not used.

## 2026-12-28 — Thumbnails follow the color choice

Requested by the user. The Original / Semantic pill over the 3D preview now also decides the colors of the shot thumbnails. Before, they were always Original. The bulk ZIP is unchanged.

- How they are drawn: see "Thumbnails are drawn in a worker" below.
- Colors do not change the review: statuses were the same in both modes.

## 2026-12-28 — Tab actions in the header

Requested by the user, to save the height of a toolbar row that held one or two buttons. Supersedes the toolbar part of "Studio workflow usability" and "Tab-only navigation" (2026-12-22).

- The work actions of Assets, 3D Locations and Storyboard sit on the right of the header. These tabs have no toolbar row. Each tab still offers only its own actions.
- Labels are short (Extract, Analyze, Generate, and their "Re-" forms) because they share the row with the title and the tabs. The full name is the button's tooltip.
- The Script tab keeps its toolbar: it holds text formatting, not work actions.
- Accepted consequence: Studio and Stories now place these buttons differently. Stories is unchanged.
- The Storyboard side panels fill the freed height. They are sized from the scroll area (`cqh`), not from the window height minus a fixed number, because that number is wrong as soon as the header changes.
- The Storyboard ⋮ menu is a download icon that saves the ZIP of all shots at once. A dialog to choose between the ZIP and the current frame was tried and removed by the user: the References list beside it already downloads the current frame.

## 2026-12-28 — Thumbnails are drawn in a worker

Scrolling the shot rail stuttered. No request was involved: each thumbnail built the whole place, a WebGL context and its shaders again on the page's own thread.

- `thumbnail.worker.ts` resolves, draws and checks one thumbnail at a time. A browser without `OffscreenCanvas`, or a worker that stops, falls back to the same code on the page.
- `createShotPainter` keeps one WebGL context and the last 3 built places. A place is keyed by its content and colors, not by an id, so a changed place is never reused.
- Trap: three.js deletes a shader with its last material. The painter therefore keeps the last frame's materials until the next frame is drawn. Disposing them at once compiles the shaders again for every thumbnail.
- `thumbnail-queue.ts` takes visible thumbnails first. The others are drawn afterwards, so later scrolling shows finished pictures and every shot gets its status without being scrolled to. An edit cancels the old request, and a picture is shown only for the plan it was drawn from.
- After 20 seconds without work the worker ends and gives its memory back. Each shot keeps at most two small pictures, Original and Semantic.
- The big preview, the bulk ZIP and the diagnosis still use their own paths.

Compared with the old code on 180 pictures from 4 test projects: every pixel and every review is the same. Measured in Edge with 50 shots, scrolling the whole rail right after opening:

| | Before | After |
|---|---|---|
| Page blocked while scrolling | 7,354 ms | 0 ms |
| Slowest screen update | 617 ms | 18 ms |
| Screen updates over 50 ms | 39 of 146 | 0 of 143 |
| One thumbnail (test projects) | 109 ms | 32 ms |
| Page process memory | 261 MB | 410 MB while drawing, 268 MB after |
| GPU process memory | 71 MB | 113 MB while drawing, 87 MB after |

Saving pictures in the browser between visits was left out on purpose: these two changes were enough, and saved pictures could outlive a change to the drawing code.

## 2026-12-28 — The director paces by importance (`PACING_RULE`)

Status: approved, implemented and checked with one director run on each of two saved stories. Checkpoint closed on 2026-12-28. Evidence is in `ai-storybook-artifacts/2026-12-28-narrative-pacing-investigation/` and `2026-12-28-narrative-pacing-validation/`.

**Cause.** The director was told to split "each distinct action" into a scene and give every scene shots, with nothing about importance or what a shot is for. In five saved plans of two narratives, scenes were cut with nobody's staging changing, and the repeated shots gave identical frames. Shots stayed at 2.0 to 2.5 per scene, so passages got as many as decisive actions.

**Decision.** `PACING_RULE` replaces those two sentences. The director weighs the whole narrative first, starts a scene for a change of place, time or staging, and gives every shot something its neighbors do not have. The goal is fitting coverage, not fewer shots.

- Scenes still split when a position, pose, facing or holding changes, because the plan records these per scene. 15 of the 19 same-place cuts in the 50-shot plan had such a change, so the scene count may fall only a little.
- Rejected: shot limits and fixed camera sequences (they take away creative freedom), copying the classic storyboard's SHOT ECONOMY (it has a fixed limit and uses fields this plan lacks), a separate outline request, staging per shot in the director schema, and removing repeated frames in code (a return can be deliberate).
- A `purpose` field per shot is held back unless a director run shows that the rule is not followed.
- Accepted consequences: one `dialogue` may hold lines of several speakers without names, and `freeHands` and the diagnosis cover larger scenes.
- The tests check the instruction and that `mergeScenes` keeps the chosen counts. They cannot show what the AI does.

**Checked with AI.** Two requests on isolated copies (`claude-opus-5-6`, effort medium), without retries. No Flow run.

| | Water pot | Oil lamp |
| --- | --- | --- |
| Scenes / shots | 9 / 21 to 6 / 19 | 25 / 50 to 20 / 38 |
| Scene cuts where nobody's staging changes | 3 to 0 | 4 to 0 |
| Groups of identical frames | 2 to 0 | 2 to 0 |
| Shots with a Must fix | 2 to 0 | 2 to 4 |

- Lamp shots of passages went from 10 to 5. The share of its decisive parts stayed the same (40% and 39%), so they did not gain weight. Its dialogue stayed verbatim.
- The water pot's "before" plan is older and was made with older rules, so that column does not show the effect of this rule alone.
- One run per story does not show how much results vary.

**Known limits, left open.**

- The four lamp Must fixes (S2.1, S2.2, S3.1, S3.2) say the camera is inside an object or a person. Their cause was not studied.
- The pot story turned reported speech into direct speech.
- **A medium or close-up cannot say that it needs two people.** Lamp S1.2, S7.2, S8.1 and S11.1 describe two people together but show one, and are "3D ready". The older lamp plan had this too (S8.2, S10.1), so the rule did not introduce it. Required characters follow the shot's structure, never words in the action (see "Required character visibility and reference consistency"). Solving it needs a new decision about that rule or the director schema, so it is recorded as a separate capability. (Added the same day: see "A plan can name who must be seen".)

## 2026-12-28 — An automatic move stays on its side of a wall

Status: approved and implemented. No AI request, no Flow run and no schema change. Evidence is in `ai-storybook-artifacts/2026-12-28-wall-crossing-fix/`.

**Cause.** When a planned spot does not fit, staging tries spots around it and takes the first one with room. Each spot was judged alone, so nothing noticed a wall on the way. In lamp S1 a man planned outside a hut was moved 1 m, into the hut, and the shot was "3D ready" with only "Moved slightly to fit".

**Decision.** `sameSide` in `staging.js` rejects a spot when the straight line from the planned spot passes a wall, a railing or a closed door. It applies to moves beside a landmark, on a surface, away from plants, near a saved position, for an arrival or departure at a landmark, next to the person faced, and to offer a prop.

- A planned spot that fits is never tested, also when the plan puts the person behind a wall.
- A gap between wall parts is a way through, and so is a door standing in a doorway. A window with a wall below it is not, nor is a parapet or wall drawn across an opening.
- When nothing fits on the planned side, the existing reviews apply: no clear position, or placed away from the landmark. No new message was needed.
- A spot inside a wall has no side, so the landmark's side counts, unless the landmark is itself part of a wall or doorway. On a broad surface, someone who moves to the person they face belongs on that person's side.
- `wallBetween`, which lays props down, was not reused. It tests five points, so it can step over a thin wall on a longer line, it counts trees and furniture as walls, and it does not know doorways. Both now share the height test `atBodyHeight`. Props behave as before.
- Rejected: changing the plan, or a new rule version for saved shots. Earlier staging fixes apply to saved shots too, and saved positions (`mark`) stay.

**Checked offline.** 21 of the first 29 tests failed before the fix. 221 saved shots (63 different ones): only lamp S1.1 and S1.2 changed. Both now show the man outside and are "Needs review", because no spot fits beside the doorstep on that side. In a grid of 33,735 made-up placements over six saved locations, silent moves through a wall beside a named landmark went from 733 to 36.

**Known limits.** This stops one kind of wrong move. It does not solve every placement or visibility problem.

- Lamp S1.1 and S1.2 stay unresolved: the man is outside again, but 2.4 m from his mother and away from the planned doorstep. The plan was not changed.
- The 36 left are still silent. They start from a spot inside a wall or a door leaf, where no side is defined.
- Ten grid placements that were silent and had no wall on the measured line are now "Needs review". They are at a distant building, or lying down beside a post or eave.
- Someone leaving onto a broad surface still starts 3 m or more from their last position without this test, because leaving a room means passing its door.
- The line is straight. A free spot around a corner or through a door further along is not found, and is reported instead.
- `invariants.ts` has no rule of its own for this, so "Find the cause" would not name such a defect.
- Lamp S1.2 still shows only the mother. A medium or close-up cannot require two people, which is the separate open capability recorded under `PACING_RULE`. (Added the same day: see "A plan can name who must be seen".)

## 2026-12-28 — A plan can name who must be seen (`requiredIds`)

Status: implemented, waiting for review. No AI request, no Flow run and no database change. Evidence is in `ai-storybook-artifacts/2026-12-28-required-characters-v1/`.

**Cause.** Who must be visible followed only from the shot type and focus, so a medium or close-up about two people required one, and was "3D ready" without the other.

**Decision.** A shot has an optional `requiredIds`, a list of character IDs. The director fills it for every shot from what the moment means (`REQUIRED_RULE`). `focusId` still says whom the shot is mainly about. This extends "Required character visibility and reference consistency": words in the action are still never read.

- **Without the field nothing changes.** Saved plans keep the requirement from the shot's structure and the same frames.
- **With it**, the list decides in every shot type. Someone can be left out on purpose, also in a wide shot, and also the character in `focusId`. The one addition is the foreground of an over-shoulder shot, because without it the shot is not the one the director chose. The first version always required `focusId`; that was forced inclusion and was removed the same day.
- An empty list means nobody has to be seen. The list is saved as given: an ID that is no character is reported on the shot, not dropped.
- **Camera.** Everyone required is framed together with the crop of the shot type. Only the main person has to face the camera. If someone is not clear, or the camera would be inside an object, the existing search for another view runs, judged by the drawn shapes. When the list adds nobody, the frame is the same as before.
- A camera set by a person and a side chosen by a repair are not searched, only flagged.
- **Review.** A listed person who is hidden, outside the frame or not recognizable gives the existing messages. The one new message is for a listed ID that is not in the scene (`required-absent`). It can be accepted, and a repair does not touch it. Prompts and reference images needed no change, because they already follow the required characters.
- Rejected: a new shot type for two people, reading names from the action, a migration, adding a missing person to the scene, moving people closer, and listing required people only as an addition in wide shots (then nobody could be left out of one).

**Checked offline.** 25 of the first 44 tests failed before the change, 4 before the list was made to decide alone, and 3 more before two faults found in the drawn frames were fixed: plain foliage shapes hid people the frame shows, and a camera stood inside a bush. 192 saved shots resolve to exactly the same result. On copies of the two newest plans, requiring everyone in all 49 shots with several people left nobody outside the frame, where 24 shots had someone outside before, and added no Must fix.

**Known limits.**

- What the director writes in `requiredIds` is not checked with AI yet. The code cannot tell that a list is wrong or incomplete.
- The camera does not move people. Lamp S7.2 and S8.1 say one man supports the other, but the plan puts them on two sides of a tree, so both are now visible and still apart. Contact needs staging or poses, not a camera.
- People far apart make a medium or close-up as broad as a wide shot. "Subject is too small" says so, but does not block, like other framing notes.
- A shared frame can cross the dialogue axis. That is still only a note.
- When the main person can be cleared but another one cannot, the search changes nothing, and the shot is Needs review.
- There is no control for the list in the editor. Changing the type or the action keeps it. A person can accept the shot instead.
- The four lamp Must fixes of the camera inside an object (S2.1, S2.2, S3.1, S3.2) are not part of this.

## 2026-12-28 — The AI Director has creative authority

Status: permanent requirement from the user. The rule is in `AGENTS.md`.

**Decision.** The director decides the story and the camera work. Code decides what is physically possible, keeps the space consistent, draws and checks. When a shot cannot be realized, the conflict is shown. Applied at once to `requiredIds`, which was still under review.

**Existing rules that break it.** Found by reading the code. Each one is a recorded decision or changes what a saved feature does, so none was changed with this entry. The first two were corrected the same day: see "Silent changes to the plan are reported".

Buddha Stories 3D:

- (Corrected.) `continueStaging`: when an actor is planned to stay but with another part or placement, the previous place wins without a message.
- (Corrected.) `mergeScenes`: an actor with an unknown ID and a held prop without handheld data are left out, an unknown shot type becomes wide, and only eight `unshown` entries are kept, all without a message.
- (Corrected: see "The director can say how a shot looks".) Shot fields: four shot types and no way to ask for a camera angle, height or side, so such an intent can only be written in the action, which the camera does not read.
- The director instruction prescribes that putting a prop down is always shown as already done. (Corrected with the director skills: it also prescribed how to stage every arrival and departure.) This is a limit of the still frame, but it is given as a choice instead of being reported.

Older storyboard prompts (`lib/prompts/`):

- SHOT ECONOMY in `shared.ts` allows at most two static shots in a row and merges the rest.
- `storyboard-asmr.ts` sets 12 to 18 shots per minute, 3 to 5 seconds per shot and a fixed kind of ending.

`PACING_RULE` has no counts or shot types. Notes about the dialogue axis, size and cropping do not block a shot, so they stay.

## 2026-12-28 — Silent changes to the plan are reported

Status: approved by the user and implemented. Not checked with a live AI run. Covers `mergeScenes`, `continueStaging`, `resolveShot`, `stageScene`, the diagnosis and the review cards.

**Problem.** Between the director's answer and the frame, the code dropped or replaced parts of the plan without a message. The four saved director answers that can be replayed contain none of these cases, so they are defects found by reading the code and proven by tests, not by a damaged storyboard.

**Decision.** The plan keeps what the director wrote. What the frame cannot follow is a reason for "Needs review" where the shot depends on it, and otherwise a note. The code does not choose between two readings of the story.

- **Stay, but at another place.** The position from the previous scene still wins. The other place is saved in `Actor.planned` and reported when the position kept does not fit it (`fitsPlacement`). When it does fit, such as "on the ground" for someone who already stands there beside a well, only the wording differs and nothing is reported. Choosing a part or placement under Staging ends the conflict. Rejected: letting the new place win, because the plan says both and older plans rely on staying; and keeping the new part with the old position, because the facing and the later scenes then follow a landmark nobody stands at.
- **Unknown character.** Kept in `Scene.planned.actors` and not drawn, because there is no person to draw. It blocks a shot that lists them, is about them or shows everyone; elsewhere it is a note.
- **Held prop without handheld settings, or not in the project.** The holding stays in the plan. The staging already had a message for this, but `mergeScenes` removed the holding before it could speak. The prop appears as soon as its handheld settings are added in Assets.
- **Subject or foreground character who is not in the scene.** The camera still falls back to someone else, and the shot says so.
- **A landmark as the subject of a medium or close-up with people in the scene.** The camera framed the first person. When the plan requires nobody (`requiredIds: []`), it now frames the landmark with the object camera that scenes without actors already use. When people are required, they are framed and the shot is reported.
- **Unknown shot type.** Kept, framed as wide and reported, like an unknown pose.
- **`unshown`.** All entries are kept in full. The limits of 8 entries and 300 characters had no recorded reason.
- **Light.** Text that differs from the established light while `lightingChanges` is false is kept in `Scene.planned.lighting` and noted. The earlier light still wins.
- **Facing** someone or something that is not there is a note.

**Diagnosis.** Contradictions in the plan are confirmed planning errors with the route "report". No AI repair is offered, because only the story can settle them.

**Compatibility.** No migration. `planned` exists only where something was changed, so older projects have none and report nothing new from it. The checks of subject, foreground and facing also apply to older plans, but none of the saved ones has such a case. 249 shots of nine project copies give the same positions, cameras and messages as before, and so do the 100 shots of the replayed answers.

**Regression results.** 19 of the 26 tests in `director-intent.test.js` and the new route test failed on the code before this change; all pass now. The other 7 guard behavior that must not change. The full suite passes with 890 tests, and TypeScript and ESLint report no errors in the changed code. One older test expected a held prop without handheld settings to be dropped, and now expects it to be kept.

**Still open.**

- Not checked with a live AI run. How often a director answer contains such a conflict, and how the cards read on a real one, is unknown.
- The code reads IDs and fields. An action text that disagrees with them is not detected.
- The fallbacks inside the staging, such as another sitting pose or a spot nearby, were already reported and are unchanged.
- An over-shoulder shot without any second character stays a note, as before.
- What the director wrote is shown on the card, but there is no button that applies it, and the subject of a shot cannot be edited.
- A held prop without handheld settings is named on the card, but the Holding field under Staging shows it as empty.
- The fields for camera angle, height and side, and the instructions for arrivals and for putting a prop down, are unchanged. (The arrival wording was corrected later: see "Director skills".)

## 2026-12-28 — Director skills (`director-skills/`)

Status: approved by the user for production-pilot use on 2026-12-28; V1 development is closed. This is not a claim that every plan gets better or that the framing is always reliable. The research and design are in `plans/ai-director-skills-v1.md`.

**Problem.** The saved plans already show general film craft. What the director could not know is how its choices become frames: two people who should touch stood 3.7 m apart, place shots were built around people, and the light never followed the story.

**Decision.** Six short texts (story, camera, blocking, emotion, space, light) are joined into the one director request after `PACING_RULE`. Each has two parts. `Craft` is professional knowledge the director may set aside. `Here` states what the code does. Every statement was read in the code, and the main ones are tested in `director-skills.test.js`; not tested are the seat front that limits facing and the schema facts. When the code changes, change the text with it. The instruction grows by 6,472 characters. No new agent, request, schema field or worker change.

- **`AGENTS.md`** now says that skills may offer craft as options, never as requirements.
- **Light.** The director decides when it changes. Supersedes "only when the narrative changes them". How `lightingChanges` works is the same.
- **Arrivals and departures.** The staging is now how to show one, not something every one needs.
- **Removed** from the instruction: the old lighting sentence, "Characters may be absent in establishing shots", because a wide shot is built around whoever is in the scene, and "Return all scenes and all shots", which `PACING_RULE` already covers.
- **Near each other.** The same part and placement is offered as a technique, not a guarantee. On six saved locations it put two standing people within 1.5 m in 87 to 96% of the places tried; opposite sides never did.
- **Place shots.** The text says how a wide frame is computed and that this is no reason to split a scene or leave someone out.
- **`requiredIds`.** An empty list means nobody has to be seen: a wide shot is still built around everyone, and a medium or close-up may be about a part. A plan saved without the field requires whoever the shot's structure needs. The director always sends the field, so the text explains only the empty list.

**Deferred: declaring a camera wish in `unshown`.** `handConflicts` takes any entry there as a possible gesture. "Camera: seen from below" would report a hand conflict in a shot whose action needs no hands. The text only says that such a wish cannot be requested, so for now it is not reported anywhere. (Superseded the same day: a wish has its own field, `Shot.camera`. It still does not belong in `unshown`.)

**Rejected.** `SKILL.md` files, because the worker starts the CLI in an empty folder with skills off; reading `.md` at run time, because the Docker image has no `lib/`; choosing skills per story, because one request plans the whole story; camera-angle fields, as recorded on 2026-12-23 (superseded the same day, see "The director can say how a shot looks"); and fixed formulas such as the rule of thirds, a required establishing shot or percentages for cuts.

**Sources of the craft.** The IDs are those in the plan document, which links each finding to its skill.

- Read in full: Mackendrick, [Winged Witness](https://thestickingplace.com/alexander-mackendrick/invisible-imaginary-ubiquitous-winged-witness/) (S1), [Shoes of the Audience](https://thestickingplace.com/alexander-mackendrick/shoes-of-the-audience/) (S2), [Slogans](https://thestickingplace.com/alexander-mackendrick/slogans-for-the-screenwriters-wall/) (S3) and [overview](https://thestickingplace.com/alexander-mackendrick/) (S15); [Demme](https://www.dga.org/craft/dgaq/issues/1501-winter-2015/dga-interview-jonathan-demme), DGA (S4); [Murch](https://www.webofstories.com/play/56728?o=MS) (S5); [Murch and Coates](https://www.filmsound.org/murch/coates.htm) (S6); [Schoonmaker](https://www.filmcomment.com/interview-thelma-schoonmaker/) (S7); [Yale, Mise-en-scène](https://filmanalysis.yale.edu/?p=1671) (S13); Sharman, [Editing](https://uark.pressbooks.pub/movingpictures/chapter/editing/) (S14); American Cinematographer on [The Terminal List](https://theasc.com/article/the-terminal-list-3/) (S17), [Task](https://theasc.com/article/task-cinematography-disenhof/) (S18) and [Divinity](https://theasc.com/article/going-extreme-divinity/) (S20).
- Only the relevant sections read: Smith, [Attentional Theory of Cinematic Continuity](https://ualresearchonline.arts.ac.uk/id/eprint/21187/) (S16).
- Known in part, through a summary of the page: Bordwell, [The Cross](https://www.davidbordwell.net/blog/2010/06/01/the-cross/) (S8) and [Hands (and faces) across the table](https://www.davidbordwell.net/blog/2008/02/13/hands-and-faces-across-the-table/) (S9); [Oklahoma State, Mise en scène](https://open.library.okstate.edu/introfilmtv/part/mise-en-scene/) (S10); Sharman, [Cinematography](https://uark.pressbooks.pub/movingpictures/chapter/cinematography/) (S11); [Rooney and Bálint](https://www.frontiersin.org/articles/10.3389/fpsyg.2017.02349/full) (S12); American Cinematographer on [The Conformist](https://theasc.com/article/shadows-of-the-psyche-the-conformist/) (S19).
- Not accessible, so not evidence by itself: [Barratt et al. on the Kuleshov effect](https://pubmed.ncbi.nlm.nih.gov/27056181/) (X1), seen only in search results.

**A/B check.** Four AI requests, no retries: two stories, each with the old and the new instruction (`claude-opus-5-6`, effort medium). Narrative, assets and rendering code were the same. The new instruction also includes the removed and reworded sentences, so the six texts cannot be judged alone. The first comparison used hidden names, but Claude wrote the skills and could guess which was which. Evidence is in `../ai-storybook-artifacts/2026-12-28-director-skills-ab/`.

- **Oil lamp: better with skills**, in Claude's judgment. People who touch stand 0.85 and 1.20 m apart instead of about 2 m, the light moves from day to nightfall, and more close-ups show reactions. The baseline opened more clearly on the village and showed the change from coins to lamp better.
- **Water pot: no clear gain.** The first comparison slightly preferred the baseline, which is tighter and uses over-shoulder shots better. The plan with skills adds a departure.
- **Both** kept every event and line of dialogue. "Must fix" shots: lamp 1 with skills and 2 without, pot 0 and 0.

**Again with `cameraRules: 3`.** The same four plans were drawn again on copies, with only `cameraRules` changed and no AI request. 10 of 113 frames moved: five with skills (lamp S2.2, S9.1, S16.1; pot S3.1, S5.1) and five in the baseline lamp (S2.1, S5.1, S5.2, S10.1, S17.1). Staging and "Must fix" shots stayed the same. The two worst frames of the pot plan with skills were camera faults and are now clear, so the pot plans are about equal. This gain belongs to the camera, not to the skills. The Buddha became smaller in pot S5.1, lamp S16.1 and baseline lamp S17.1. This second review was not blind. Evidence is in `../ai-storybook-artifacts/2026-12-28-director-skills-ab-rules3/`.

**Overhead.** One run each, so output and time also vary by chance.

| | Lamp, without → with | Pot, without → with |
| --- | --- | --- |
| Input tokens | 27,312 → 29,294 (+7%) | 14,155 → 16,139 (+14%) |
| Output tokens | 17,721 → 18,519 (+5%) | 7,423 → 8,357 (+13%) |
| Response time | 122 → 133 s (+9%) | 54 → 60 s (+11%) |

**Still open.**

- Two stories with one run per configuration cannot separate the skills from chance. More stories, other locations and the final Flow images were not tested.
- The skills say that a prop at rest cannot lie on other objects, yet the plan with skills still put the lamp "on the stone table"; the frame shows it on the floor. The baseline did the same.
- Not solved by the skills: small people in wide shots, tiny props in close-ups, and faces, touch and flames, which the 3D frame does not draw.
- `lightingForScene` reads "soft" anywhere in the lighting text as overcast light, in all 26 scenes of the two saved plans. It is a separate code defect. The skills do not mention or work around it.

## 2026-12-28 — New shots compare how clearly a camera shows the subject (`cameraRules: 3`)

Status: accepted by the user as a bounded occlusion and composition improvement. No AI request. Evidence is in `../ai-storybook-artifacts/2026-12-28-camera-clear-view/`.

**Problem.** The blind review of the director skills found three frames that defeat a valid plan: a porch post in front of the holder in a close-up of coins, a trunk over a seated man, and a hall seen from behind its rear wall. The plans were right. The camera only counted warnings and took the first angle without any. It judged a body by eight points, so 39% hidden counted as 25%. "Body hidden" cost as much as "very small", so a wall over 92% of the Buddha won. Something large in front was not noticed when the subject itself stayed visible. Older plans without the skills show the same faults.

**Decision.** This replaces "partial obstruction does not start the search", for new shots only.

- **Measured, not sampled.** `seenPixels` counts how much of each required person, or of the prop or object the shot is about, is hidden by the drawn scenery.
- **In relation to the subject.** `crowding` measures what covers the area around the subject, not the whole frame. A trunk or post at the edge stays when the subject is clear.
- **Compared.** A usual camera that is already clear is kept, so ordinary frames do not move. Otherwise the other usual angles are compared, and a wide shot may use the existing search near each person. Being mostly hidden costs more than being small, turned away and across the dialogue axis together. A move must gain a clear amount.
- **No new obstacle.** A move may not put something right in front of the camera. The first version did: it traded a low table for a pillar in a hall. The limit is the one the wide search already used.
- **Over the shoulder.** The foreground person never counts as in the way, and the camera turns at most 30°.
- **Reported.** When nothing better exists, the frame stays and a note says that the person is mostly hidden or that scenery fills the area in front of them. It is a "Check", not a "Must fix".
- Shot size, focus, required people and staging are not changed. A camera set by a person and a side chosen by an approved repair are not compared.

**Compatibility.** Only plans made from now on get 3. Shots with 2 or without a value keep their frame. Reset moves a shot to 3, unless it has an uploaded final image, as before.

**Measured on 241 saved shots of eight plans.** With their own rules, all 241 give the same cameras, positions and messages as before. With 3, 20 move and no "Must fix" appears or disappears. Shots with a required person more than a third hidden went from 4 to 0, and more than 12% hidden from 21 to 6. The drawn parts of the last place are kept in memory, so checking 576 manual cameras for a diagnosis went from 23 s to 3.5 s.

**Performance cost.** Choosing one automatic camera takes 114 ms on average instead of 75 ms (Node, 241 shots). The slowest takes 1.47 s instead of 1.29 s. In the browser, the 38 thumbnails of one project were ready about 4.2 s after the list appeared, instead of about 2.9 s with rules 2 (development build, two loads each). The longest block of the page while loading was 0.55 s instead of 0.35 s. Accepted, not optimized further.

**Website check.** On an isolated copy with a stand-in database: frames and thumbnails drew, Reset moved a saved shot to 3 and the frame survived a reload, a shot with a final image kept its rules and frame after Reset, and a shot turned by hand drew the same frame under 2 and 3. Reference images and uploading were not part of this check, and live projects were not opened.

**TypeScript.** `tsc --noEmit` reports 18 errors, all in the generated `.next/types/validator.ts`, which still lists routes that no longer exist. The source files have none.

- Rejected: one limit for how much of a frame the foreground may cover. Two frames had the same 19% in the middle; one was good and one hid a person.
- Rejected: a field for wanted occlusion in the plan. It would extend the schema, and no plan has asked for it. (Superseded the same day by `concealedIds`, see "The director can say how a shot looks".)

**Known limitations.**

- The limits (12% hidden, 20% around the subject) were chosen on two similar stories.
- Subject scale is not solved. A clearer view can show a person smaller: in the hall arrival both people are now clear, but the Buddha is only about 14% of the frame height. Four of the 20 moved shots gained a "Very small" note.
- The camera does not read the action. It cannot know that a story wants someone half hidden, and will prefer the clear view.
- A tiny prop such as coins stays tiny: only the view of it is cleared, the framing distance is unchanged.
- How the frames look after Google Flow was not tested.

## 2026-12-28 — The director can say how a shot looks (`Shot.camera`)

Status: V1 accepted by the user for production-pilot use on 2026-12-28, after one successful live plan. This is not a claim that every plan or frame is cinematically reliable; see "V1 accepted for the production pilot" below. Evidence is in `../ai-storybook-artifacts/2026-12-28-directed-camera/`.

**Problem.** All three problems had one cause. The director chose a shot type and a subject, and code decided the rest. An angle, a small figure in a large place or someone cut off on purpose could only be written in the action, which the camera does not read. The type fixed the scale: a wide shot had to fit everyone required, so a far subject stayed tiny.

**Decision.** With the user's approval this replaces two recorded rejections: camera-angle fields (2026-12-23, repeated with the director skills) and a field for wanted occlusion (`cameraRules: 3`). Each shot of the director's plan has `camera`:

- `side`: front, three-quarter, profile, behind. `height`: low, eye-level, high, overhead.
- `framing`: how much of the subject fills the picture, whatever the shot type: in-place, whole, knees-up, waist-up, chest-up, face, hands, feet.
- `foregroundId`: a character or part in front of the subject. `concealedIds`: characters meant to be partly hidden or cut off.

**It is a wish, not a rule.** Every value has `auto` or empty, and only what was asked for is saved. `CAMERA_RULE` explains what the values mean and recommends none. What is left open stays near the automatic frame.

**How it is carried out.** `camera-intent.js` proposes cameras that follow the wishes and measures what each frame shows, with the pixel counts of the drawn frame.

- With a framing, the subject gets that size. Everyone else required only has to be visible, at any size.
- A wish that is not met costs less than losing sight of someone required. When the wished side or height hides someone, other angles are tried.
- A prop that only the shot type asks for costs less than a wish.
- `usual` in the code is the automatic camera of the same shot.

**Reported, never replaced.** An unmet wish, an unknown value and an unknown ID become "Must fix" cards (`camera-wish`), which a person can accept. The rest of the frame still follows the plan. No AI repair is offered on a shot with wishes, because a repair could only turn the camera away from what was asked. Met wishes are named in the Flow prompt, so that the image model keeps the crop. The Camera panel shows what the director asked for.

**Priority.** A camera set by a person, and a side chosen by an approved repair, win over the wishes. Reset brings the wishes back. When a person changes the shot type, the wished framing is removed, because the new type is the newer choice.

**Compatibility.** `cameraRules` stays 3: a shot without `camera` runs the same code as before. Six saved plans (184 shots) with rules 3, and four (113 shots) with their saved rules, gave identical staging, cameras and messages before and after. No migration. The Terminal CLI worker must be restarted to send the new schema.

### Shot benchmark

`lib/fixtures/shot-benchmark.json` holds 12 shots of four saved plans, one for each kind of framing problem. The wishes in it were written by hand from the action of each shot, not by the AI. `shot-benchmark.test.js` pins the automatic frame and what the wishes give, and checks that a required person counts as seen only when the drawn frame shows them. Add a shot only for a kind that is missing.

Share of the frame height, before → after:

| Shot | Asked for | Result |
| --- | --- | --- |
| The Buddha in the hall, with a witness (S17.2) | whole | 0.15 → 0.73, witness still visible |
| Coins in a palm (S2.2) | the prop whole | about 0.07 → 0.20 |
| Small figure in a courtyard (S13.1) | high, in place | 0.61 → 0.20 |
| Face with reverence (S14.2) | low, face | body 2.5 → 9.5 frame heights |
| Someone leaving, seen past who stays (S4.1) | behind, whole, past the mother | behind only; two conflicts reported |

The other seven meet every wish.

**Regression suite.** One full run at the end of the phase: 974 passed, 1 failed. The failure was the benchmark test of S4.1 "keeps its automatic frame", which passed the default 5 s limit while other test files ran in parallel. No assertion failed. The benchmark suite now has a 20 s limit, and that file passed 24 of 24 in three targeted runs under parallel load. The full suite was not run again after this test-only change.

**Found by the tests on the way.**

- A side blocked by a wall gave a frame of the wall, because only the wished angles were tried.
- Where a place has ground at two heights, a low camera was put under the upper one. The ground is now measured below each camera.
- A person far away behind other things counted as seen although the drawn frame showed too few pixels of them.

**Rejected.**

- A new `cameraRules` version. The presence of `camera` already says which shots are affected.
- Free text for the camera, because nothing could check it, and exact angles or lenses, because the director does not know the coordinates.
- Dropping a wish that cannot be met, or changing the staging to meet it.
- Reading camera wishes out of the action text.

**Known limitations.**

- One live director plan with this field was tested, and no Flow image (see the live check below).
- The frame shows where things are, not whether they look good. In S5.1 the low camera meets the wish, but a stone block stands large between the two people.
- The search tries a limited number of cameras. A shot with wishes takes 0.02 to 2.4 s in Node, against 0.01 to 0.6 s for the same shots without; the slowest are open places with many parts.
- Tiny props are larger but still have no detail: the coins are drawn as one simple shape.
- `concealedIds` accepts someone cut off or covered; it cannot say which side or how much.

### First live director check: no result (2026-12-28)

One approved request, no retry: the saved water pot story on an isolated copy, `claude-opus-5-6`, effort medium. The worker accepted the new schema, but the answer was one scene with an empty `shots` list, so there was no camera wish and nothing to draw. `mergeScenes` refused the plan and nothing was saved. The CLI reported a normal finish after 24 s, 2,483 output tokens and $0.18; it was not cut off by a limit or an error.

- The saved answer shows one finished tool call that the model closed after the first scene's actors. It had also put the Buddha's ID on the young man. The prompt asked for "always at least one" shot, so its text was not the gap. Why the model closed the call is not known.
- System gap (corrected below): `sceneSchema` allowed an empty `shots` list, so the CLI took the unfinished plan as valid ("Structured output provided successfully") and the job ended. The message, "Invalid scene or location without a 3D version.", did not say that shots were missing.

### Corrected defect: the prompt named the wrong people for a wished side (2026-12-28)

Found while rehearsing the live check with hand-written wishes. `side` is measured from the person in `focusId`. In a shot built around several people without a framing, the subject's name is all of their names (`groupSubject` in `camera-intent.js`). With "behind" in a shot of two people facing each other, the camera stood behind the old man as asked, but the Flow prompt said that both are seen from behind, while the young man faces the camera. The camera was right; the text was wrong, and the text of an unmet side had the same fault. Corrected below.

### Complete plans, and the side of each person (2026-12-28)

Approved by the user, with one more live request.

- **At least one shot per scene.** `scenes` and `shots` have `minItems: 1`. This says what a scene is, not how many shots to choose: there is no upper limit, and the prompt did not change. The CLI can now refuse such an answer inside the same job. The app itself still never sends a request again.
- **Messages.** `requireWholePlan` checks the plan before anything is built, and tells apart no scenes, scenes without shots (by number), no list of characters, an unknown location and a location without a 3D version. It cannot see that a plan with complete scenes ends before the story does.
- **Orientation.** With several people, a wished side is measured from the person in `focusId` (`lead`), at that person's own place instead of the middle of the group. The Flow prompt names what the frame shows of each of them, such as "Poor Young Man from the front; Old Man from behind". An unmet side names only the lead. Shots without wishes do not use this code.

Checked: the new tests failed before the change. All tests of `lib/production-3d` pass; one unrelated test passed its 5 s limit while types and lint ran beside it, and its file passes alone. Four saved director answers still merge, and the incomplete one gives the new message. The full suite was not run again.

**Second live check.** Same story, model and effort: complete, 7 scenes and 20 shots, 66 s, 9,186 output tokens, $0.32. Evidence is in `../ai-storybook-artifacts/2026-12-28-directed-camera-live-2/`.

- The director used `camera` in 15 of 20 shots and left it open in 5. It chose side, eye level and framing, and never low, high, overhead, foreground or concealment.
- 14 of the 15 met every wish. S6.5 (face from the front) reports a three-quarter view instead.
- Clear gains: S1.1 small in the forest, S3.3 and S3.4 faces, S6.4 the pot. In S2.2, S3.1, S6.1, S6.2 and S6.6 the frame is almost the automatic one, because that already fits.
- Weak: S3.2 asks for the young man's hands and gets them, but the old man's head stands large in front and his receiving hands are not in the picture. `framing: hands` can name only one person's hands, and nothing reports the missing ones.
- One run on one story: no proof of general quality. No Flow image was made.

### V1 accepted for the production pilot (2026-12-28)

Accepted by the user on the evidence of the shot benchmark and one complete live plan of one story. Not proven: that it works as well for other stories, or that a met wish makes a good picture.

**Interaction between several people is the weakest part.**

- A framing belongs to the subject in `focusId`. For hands, that is one person: the hands that receive can be outside the picture, as in S3.2.
- Everyone else in `requiredIds` only has to be visible. Someone near the camera can stand large in front of the subject without a message.
- The blocking frame shows no contact, pouring or receiving, so the Flow prompt has to carry it in words.

**Not tested in a live plan,** because the director did not choose them: low, high and overhead cameras, `behind`, a foreground, concealment, and the framings knees-up, feet and a part of the location. They are covered only by tests and by benchmark wishes written by hand. No Flow image was tested.

### Corrected defect: a wide shot about an opening crashed (2027-01-01)

A wide shot with a camera wish, several people and an `opening` in `focusId` threw "Cannot read properties of undefined (reading 'updateWorldMatrix')". A wished side is measured from that part, but `objectSubject` looked for it among the drawn parts, and openings are not drawn.

- **Decision.** An opening is a valid subject of a wide shot. `objectSubject` builds the undrawn part, measures it and disposes it. Openings are still not drawn.
- **Rejected.** Ignoring the opening as `focusId`, because that would silently drop the director's choice.
- **Unchanged.** A shot about an opening that is not built around people still uses the reference view.
- **Checked.** The new test failed with this error before the fix. All tests of `lib/production-3d` pass and the benchmark measurements are the same. The shot of the original report is not known; the crash was reproduced with benchmark shots whose focus was changed to an opening.

## 2027-01-02 — Design sheet for built locations, and real materials in the color legend

The user reported that building elements changed shape between shots, and that attaching the location photo made Flow copy its view instead of the blocking frame. The swatch sheet shows surfaces only, so no reference defined the form of a post, roof or wall. The color legend named a wall only "Walls", while the seat and floor, whose names include their material, came out right.

- **Built locations get a design sheet:** isolated building elements on grey, made from the location photo. The photo is used to make the sheet and need not be attached to a shot. The prompt (`design-sheet.js`) comes from the recorded part kinds, names and `materialIndex`, with no AI request.
- **The legend names the real surface** of every visible building color, from the same data, and says a marker color never decides a material. It applies to saved built locations at once, also with an older sheet.
- **Natural locations are unchanged.** They keep the swatch sheet of 2026-12-19, because the design sheet was tested on one building only.
- This supersedes "Environment Material Reference only" (2026-12-19) for built locations. The user approved it. The reason for that entry still holds: no reference may carry a composition, so the sheet shows no room or view.
- `ImageRef.design` marks sheets uploaded to a built location from now on. A sheet without it is an older swatch sheet and is described as one. Uploading a swatch sheet to a built location now would describe it wrongly.

**Flow evidence**, three shots of one hall, made by hand:

- Sheet alone: posts, thatch edge and seat matched, but the walls were plaster and differed, and a stone step became wood.
- Sheet plus materials in the legend: the walls were the same mud brick in all three shots, the step was stone, and the views followed the frames. Rafters still varied between timber and bamboo.
- S6.1 and S7.2 each had a structural error in one of two images (an extra post and hut; a missing low wall). Some shots need a second generation.

The tested text was written by hand. The app's text says the same from saved data, in other words, and was not tested in Flow. The tested text also repeated the materials above the setting and said what a wall is not ("not plaster"). Both were left out: the first would name materials outside the view, the second cannot be derived from the data. Marker color leaking into the image is a likely cause, not a proven one.

Limits: a part without a recorded material gets no real surface. The Original preview has no legend, so it names no materials.

Checked on 20 saved shots: all frames are byte-identical, the 10 forest prompts are unchanged, and the 10 hall prompts differ only in the legend. Test package: `ai-storybook-artifacts/2027-01-02-design-sheet-test-v2/`.

## 2027-01-02 — Wide shots of a place, and people without an exact spot on a large surface

Status: approved by the user, who asked for a minimal fix that also helps other locations. The user reported that a wide shot of a city had nothing in common with its location image. Two causes, each proven by changing one thing:

- Someone planned `on` a very large ground without an exact spot stood at the centre of the slab: 84 m from everyone else and behind the city wall. A village in another story had the same fault (46 m).
- A wide shot about a distant landmark framed the centre of that landmark together with the people, so the camera went 54 m up and 91 m away, over plain blocks the location image never shows.

**Decisions**

- **People start near the scene.** When the centre of a broad surface is more than 10 m from the others, people without an exact spot start near them, on the same side of walls, or where the location image looks when nobody else is there. People who face each other start as one group. They do not line up as seen from the image's camera. They start in the open, under a roof only when nothing else is near, and rather where no wall hides them from the image's camera; without this, two walkers stood inside a shop behind its vendor. Railings do not count as hiding. Saved marks never move. This replaces part of "Surfaces of 6 m or more keep the older rules" (2026-12-26).
- **A wide shot about a place, or a landmark more than 15 m away, starts from the location image's own view,** if everyone required and every required held prop is visible and readable there and the landmark is in frame. Otherwise it uses the usual camera without the distant point, and a card names a lost landmark. Distance is measured to the landmark's nearest point.
- **A wish is followed while the landmark and the people stay in view.** Otherwise the image's view stays and the existing card reports the difference. A raised frame tilts only as far as the wish needs, which keeps the background of the image.
- The camera rule applies to `cameraRules` 3 without an operator camera or approved view. There is no new rules value, because the reported shots were saved with 3.

**Rejected**

- Keeping every shot on the image's side, or warning when it is not: 87 of 191 saved shots look from another side, good ones included.
- Only dropping the distant landmark from the frame: in the city the camera ended up squeezed between two houses.

**Accepted consequences**

- The staging rule is not tied to `cameraRules`, so an older or operator-set shot can also change when an unmarked person stood far from the scene. No surveyed shot did.
- A small prop held in such a shot brings the camera closer and can lose the landmark, with a card.
- An eye-level wish can keep the image's camera although it stands higher, because the wish is checked by its angle only.

**Open**

- City S2.2 has a house wall over the left of its frame. Its focus is a person, so this rule does not apply.

Checked: an independent check failed the first version and passed the corrected one. 191 saved shots were compared with the first version and 154 with the final one (the data of the other 37 was gone); the same 8 shots changed both times, all with one of the two faults. The benchmark measurements are unchanged. No Flow image was made. Evidence: `ai-storybook-artifacts/2027-01-02-place-shots/`.

## 2027-01-02 — Building names, the front of a figure, and people who hide the subject

Status: approved by the user, who asked that the same faults do not return in later stories. Reported from Flow images of a city and a forest road. The plans were valid in all three cases.

**Building names.** A house called "hillside house" took the stone color and the legend line "cliffs and rock faces", because one natural word anywhere in a name was enough. Flow kept it lilac.

- **The last noun decides** (`naturalSurface` in `natural-geometry.js`). For an unknown last noun, the recorded shape helps: a `mass` is nature, a box wall is built. Color, setting text, design sheet and displayed shape use the same answer.
- Rejected: only a longer list of building words. Every story brings new ones. The list of landforms and plants is the one that can be nearly complete.
- Accepted: a building with an unlisted name that is recorded as a `mass` still counts as nature, as before.

**The front of a figure.** A front three-quarter view was drawn from behind in Flow. The figure's front and back differed only by a small nose. That this misled Flow is likely, not proven.

- **Figures have two dark eye marks.** They show only from the front side and are left out of cameras, bounds, visibility and marker colors, so no frame changes because of them.
- **The prompt says whether each visible face is toward the camera,** from the measured view, and that the marks are not a feature to copy. Someone lying down has the face toward the ground, whatever way the body points.
- Left open: for a lying person with a wished side, the "Camera, chosen on purpose" line still measures the side from the body.

**People who hide the subject.** In a shot from behind, another person covered 64% of the Buddha and nothing was reported. Only scenery counted as hiding a watched person.

- **Other people count as well,** for wished cameras and for the comparison of `cameraRules: 3`. The foreground of an over-shoulder shot, a wished foreground and `concealedIds` are not in the way. The note names the person who hides someone.
- **Accepted consequence:** saved shots with an automatic camera can move. In the 21 shots of the reported story two did: S3.1 (64% hidden to 0%) and S2.2 (21% to 0% for the subject, while a table now covers 18% of a vendor). No benchmark frame moved. Choosing such a camera takes about 12% longer.

Not verified: no Flow image was made with these changes. Awnings still share the roof's plum marker, and that color showed in one Flow image.

## 2027-01-02 — Whole buildings get a recognizable shape, and roofs and awnings new colors

Status: approved by the user. It reopens "Medium Semantic Geometry V1 completed" (2026-12-25) for buildings only. The user's rule: a basic shape should show what the thing is, such as a house instead of an upright block.

**Problem.** The analysis records a distant house as one box of kind wall, without roof, door or window. Flow drew these boxes as blank plaster blocks, also after their color was corrected. Boxes with roof parts came out as houses. The prompt never named them: the legend lists only four names per material.

**Decisions**

- **A wall box thick enough to hold rooms is a building,** whatever its name or language (`volumeRole` in `built-geometry.js`). It gets doors and windows, and a sloped roof when its name says tiled, thatched, hut or similar, else a flat roof with a parapet. Towers get merlons or a pointed roof, and long fortified walls get merlons. Cliffs, monuments, thin walls and volumes under a recorded roof keep their form.
- **Everything stays inside the recorded box,** and the core stays a `BoxGeometry`, because `cameraInside` recognizes solid boxes by that type.
- **Doors and windows are dark marks** outside the marker colors, like the eyes of a figure. Without a recorded front, the door faces the location image's camera.
- **The prompt names every visible building** and says that each shape stands for a complete one.
- **Roofs are terracotta and awnings straw yellow.** Roofs were muted plum and came out purple in Flow, awnings too. Marker colors can leak, so the new ones are believable for the real thing.

**Accepted consequences**

- The roof form is a guess from the name and can differ from the location image.
- A thatched roof has the terracotta marker as well.
- The wider camera search sees these shapes, so a camera could move. None did in 21 story shots and 24 benchmark frames, and no message changed.

Open: no independent check was made, by the user's choice, and no Flow image exists yet.

### Same day: carts and market goods as well

The user approved these before a Flow result. `wareRole` in `built-geometry.js` draws carts (open tray, shafts, wheels), wheel assemblies, stalls and goods (a table with baskets, jars and heaped bowls), crates, baskets and barrels. The last noun of the name decides.

- A cart gets wheels of its own only when no wheel part is recorded under it.
- Goods are generic containers in one marker color. What is sold comes from the name in the prompt.
- Things that people sit or stand on stay solid boxes. So do stalls above 1.4 m, which are structures rather than a table of goods.
- A table named after its produce stays a bare table, because props can be put down on it.
- No camera moved and no message changed in 21 story shots and 24 benchmark frames.

### Same day: a catalogue of objects for later stories

The user asked to add the shapes that later stories are likely to need at once, instead of one at a time. `object-shapes.js` holds one row per category: the words, the believable proportions and a small form. It covers boats and rafts, chariots and palanquins, fire, lamps and stoves, wells and containers, household things, fences and ladders, drums and bells, stupas and statues, and common animals.

- **The form is stretched to the recorded box,** so placement and contacts hold. Outside the proportions of its row an object stays a plain block, because a stretched elephant is worse than a block.
- **The last noun decides,** as for the other shapes: a "horse stable" is no horse. Nature keeps priority over this catalogue.
- **Things that people are on need a form with a top at the recorded height,** such as a boat deck, a cart floor or the back of an animal that holds its head low. Without such a form they stay blocks. A deck of kind platform and the core of a stupa stay a `BoxGeometry` for the surface and camera checks.
- **An animal faces its recorded `frontDeg`,** else along its box toward the location image's camera.
- **The list was then completed for the time of the Buddha** (`period-shapes.js`): tools, weapons, instruments, crafts, offerings, cloth, palace, funeral and building things, more animals, and herds.
- **What no list knows is described in the prompt.** A bare block or cylinder is named there as an undetailed object, and Flow is told to give it its real form. So a missing row makes the frame plainer but not wrong. An English name is still needed for a form.
- Rejected: ready-made 3D model files. They need downloads and licenses, and do not fit any recorded size.

## 2027-01-02 — Situations sweep

Most faults appear when two valid things meet for the first time, such as a shoulder shot and a high rock. Tests written after a fault only cover what some story has already shown.

- `lib/production-3d/situations.js` combines seven made-up places with people, poses, props, shot types and camera wishes. A number always gives the same situation. `node scripts/check-situations.mts <output folder> [count]` checks them and groups the faults by rule. It uses no AI.
- The checks measure the result themselves. `silent` contradicts the plan without a message. `gave up` is a wish reported as impossible although plain trying finds a camera that meets it.
- It finds both camera faults of the entry below when it runs on the commit before them (`SOURCE=<folder of a copy>`).
- It judges only what the code owns. How good a picture looks, and whether Flow follows the prompt, stay with a person.
- A contradictory plan, such as overhead and over the shoulder, is not a fault of the engine as long as it is reported.

## 2027-01-02 — What the first sweep found

1,400 situations had five causes of faults. Each was fixed for every shot like it.

- **Lying bodies.** The position of someone lying down is at the feet, and the checks looked only there. The whole body is now checked against objects and other people. Searched positions prefer room for it. A planned spot is not moved, as decided on 2026-12-26 ("Search the intended surface"), but the contact is reported and the shot needs review.
- **Over the shoulder with a wished height.** Every camera tried had that height, so the person in front was lost. Cameras on the line past the shoulder are now always tried too. As with a raised person, the shoulder is kept and the height is reported.
- **A wide shot about a thing it does not show** was silent unless the thing was broad or far away. It is now always reported, and with camera wishes the search looks for a frame that shows it. Without wishes the frame stays the same.
- **Slow shoulder shots** took up to 20 seconds, because a ray was tested against every triangle of every tree. `quick-rays.js` sorts the triangles into boxes. The hits are the same as from three.js, which its test compares.
- **People too small in a wide shot were not a fault.** The drawn frame already reports them as missing. The sweep had read only the camera's own messages, and no longer counts them.
- Left open: a few frames reported as impossible although one exists, and things of 10 to 20 pixels that count as visible.

## 2027-01-02 — A wide view of a whole place, and a shoulder high above the subject

Two wished cameras failed although the place allows them. Both were proven by changing one thing in a copy.

- **"Small in the place" for a place itself.** A landmark had to keep half the pixels of its reference view, also when the plan asks for a wider view, which always shrinks it. The wished height was lost with it. Without people to show and with `in-place`, the landmark now only has to be visible.
- **Over the shoulder of someone raised.** Cameras behind the person in front were placed by the angle from the subject's level, so for someone on a high rock they ended inside or far above it. When the head in front is more than 1.5 m above or below the subject, cameras on the line between the two are looked at first. Losing the person whose shoulder it is now costs more than missing a height and a size together.
- **Accepted:** "high" and "over the shoulder" often exclude each other at a distance. The shoulder is kept and the height is reported, so such a shot still says "Needs review".

Of the saved story (23 shots) and the benchmark (24 frames) only the two reported cameras moved.

## 2027-01-02 — The shot prompt says each thing once

The same prompt gave a right image one time and a wrong one the next. Prompts had 500 to 1,500 words, repeated a person's place and pose up to four times, and could contradict themselves: a planned "three-quarter view" beside a measured "in profile", and "keep the face visible" for someone seen from behind. They never said which way a person in profile faces.

**Evidence, by the user in Flow:** one shot, same attachments, a hand-written prompt of 300 words against the generated one of 1,068. All four images of the short one kept the camera, people, awnings, cart and tables of the frame. The one image of the long one changed a roof and added objects. That is one shot, without marker colors, and only one image of the long prompt.

- **The rule to keep the frame comes first**, with what a stand-in is. It replaces the "Character geometry" and "Semantic mapping" blocks, but keeps their rule that a figure belongs to one person and never becomes a pillar or other object.
- **One line for each person** holds pose, measured view and side, gaze with its direction, place, crop, held object and contact. A planned side of a visible person is left out of the camera line, because the measured one can be a neighbouring word. Walking says that the legs are in mid-stride.
- **Objects are listed once, by screen region**, and real surfaces once for each material.
- **Left out:** visible faces of floors, things resting on the ground or along an edge, and repeated limits in the reference lines. The frame shows them.
- **Kept on purpose:** the full description of each character (a shortened one can state a different look), the color legend, references by filename, and the hints for held, resting, undetailed and distant things. Each prevents a fault seen earlier.

On 21 saved shots the prompts are about a third shorter (15,362 to 10,167 words in all). The generated text is longer than the hand-written one. Not yet tried in Flow.

## 2027-01-02 — The shot prompt says what the crop, the lens and the plants are

Status: approved by the user after a trial. An over-the-shoulder frame shows only a large head and shoulders, from a camera looking down. The image showed the man down to the thighs, with a smaller head, from eye level. The prompt said "sitting cross-legged" and no longer listed the visible body parts, which the shortening had removed. It had never said how the camera is tilted.

**Evidence:** the same prompt with only the camera line and that person's line rewritten, one image. Head size, crop, camera and the trees and shrubs then matched. Hanging vines at the right were missing, and a brook became a path, because nothing named them.

- **A cut body:** the parts that are in the frame and those not to show. A trace of a part that an edge cuts does not count, or the whole part would be drawn.
- **A sitting or kneeling pose is left out** when the frame cuts the body above the legs. Naming it made the model move the camera back.
- **A head of 20% of the frame height or more** gets its size.
- **Camera angle, measured** from the camera itself, so it also holds after the user moves it. No degrees: with a long lens 7 degrees already fills the frame with ground, and the number reads as almost level. Outdoors it says when the horizon is at or beyond an edge.
- **Plants, natural ledges, paths and water are named by region.** Only props, seats, buildings and bare blocks were. The largest ground is left out.

This adds back part of the length that the shortening removed. The generated wording itself has not been tried in Flow.

## 2027-01-02 — Vines hang, bamboo stands

Status: approved by the user. The designer records vines, bamboo, grasses and hanging roots all as `stalk-cluster`. Only grasses and roots had a form of their own, so everything else, vines too, was drawn as bamboo canes from the ground. An image then showed a bamboo thicket where vines hung from a tree.

- **Vines, lianas, creepers and ivy** at least 1.6 m high hang from the top of the part as thin leafy strands of different lengths. The name must end with the word, so "Bamboo with vines" stays bamboo.
- **Planning keeps the primitive,** as for all display forms. Vines now cover far less of the frame.
- **Accepted:** any other tall `stalk-cluster` is still drawn as canes. No saved place has one that looks wrong.

## 2027-01-02 — The situation of a place

Status: approved by the user, who asked whether the AI knows what a place is in the story. The designer and the scene planner read the whole script. The image model reads only the prompt, so it did not know that a forest rise was wild rock, and made a ruin of it.

- **`Location.situation`** says in one to three sentences what the place is in the story: its state and use, what is natural or made by people, and its feeling. The asset extraction writes it and the user can edit it on 3D Locations.
- **It goes to** the designer, the scene planner, the location photo prompt and every shot prompt. The prompts say that it explains the place and adds nothing.
- **It names no people or events,** because the photo must show an empty place and the looks of characters must come only from their references.
- **Text that exists is kept** when assets are extracted again, because it may be the user's own. Clear the field to have it written anew. Text that is not English is refused, because prompts use it as it is.
- Different from `Scene.life`, which is one scene's people, animals and mood.

Rejected: a role for each character. The planner already reads the script and wrote fitting expressions without it. A fixed label such as "outlaw" can also keep someone hard after a change of heart, and in an image prompt it can change the attached face. Reconsider it if expressions do not fit the story, or if the planner stops reading the whole script.

Accepted: a location from before this has no situation until the user writes it or extracts assets again.

Not verified: no extraction by the AI and no image with it yet.

## 2027-01-02 — Nature on ledges and floors is drawn as nature

Status: approved by the user, who asked that other objects do not fail the same way. A great boulder on four rocky ledges was drawn as a box on a stepped block, and the location photo became a ruined stone altar. The saved design was valid.

**Cause.** Every prop on a platform counted as furniture and kept its block, so loose rocks were round and the ones on the ledges square. Ledges and cliffs had no form of their own, and "rocky" was not known as rock.

- **What the part is on decides only for worked-sounding things.** On a natural ledge all nature keeps its form. On a built floor or wall a boulder, shrub or grass does too, but a bare "stone" stays a block there, and so does everything on a seat, door or pillar.
- **Natural ledges, banks, cliffs and cave walls get broken edges,** and hedges recorded as walls get foliage. A ledge keeps its top level at the recorded height. A rough stone step, slab or block lying on a ledge is as irregular as the ledge.
- **The mesh keeps the six face groups of a box,** because visibility tells top from side by them and the camera check treats it as solid. Cameras are now also kept out of convex rocks, which had no such check.
- **More names count as nature:** rocky, craggy, caves, earth banks, knolls, ferns and others. "Rock slab" is nature, "stone slab" and "rock-cut slab" are worked.
- **The color legend names natural ledges** under raised platforms. They keep that color, because walkable surfaces are colored by function.
- **The designer is told** that worked words give built edges.

Accepted: the drawn top is up to about 0.5 m narrower at the sides, and more at the corners, than the surface staging uses, so someone placed at the very edge can stand slightly past it. Saved locations change at once, without a rebuild. A "rough stone wall" stays a built wall.

Not verified: no photo was made from the new shape, and no design by the AI with the new line.

## 2027-01-02 — 3D locations are built from the script, and photos come from the 3D

The user's proposal and decision. It supersedes the photo as the source of a location's layout ("Generic production workflow", 2026-12-22, and the analysis steps of "Automatic by default, phase 2"). A photo shows one side, and the analyzer is told to add nothing it cannot see. In the pilot's market, the camera looking back saw two house sides and empty ground.

**Order now:** script, 3D place, photos of it, appearance sheet, scenes.

- **`design` asks for the whole place** (`space-designer.mjs`): story, description, props and, when they exist, the scenes there. The model writes the plan from above first, then the parts. Every side needs something near and a background that closes the view.
- **The result uses the same schema and compiler as an analysis,** without the fields only a photo can answer. Staging, cameras and prompts are unchanged. `Version.designed` marks it.
- **A complete design is active at once,** like an analysis. The operator looked around it with Front, Back, Left, Right and Above until Look around replaced them.
- **Look around (2027-01-02).** A button opens the place in a window that the mouse can turn, move and zoom (`look-around.js`, `PlaceViewer.tsx`). The user then had the fixed view buttons removed. The Front and Back frames remain, because photos are made from exactly those, and a button beside the photo switches between them. The window only shows: it changes nothing and has no people. In an interior the cover and the walls between the viewer and the room are hidden. It holds one WebGL context, only while it is open.
- **Front and Back become photos.** The downloaded 3D frame and `locationPhotoPrompt` go to Flow, and the results are kept in `version.references`, not in `location.references`. They give materials and style and never lead to a new analysis. The sheet prompt and Master Location use them as before.
- **`openSides` warns** when somebody in the middle would see only empty ground in one direction. It reports and adds nothing.
- **Building from photos stays as a choice,** for a place that must match an existing picture. "Build all" keeps each location's current source, so the locations of saved projects still use their photos until the operator picks the script.

**One test request** (the pilot's market, 236 s, 112 parts) gave a complete place on four sides and led to these generic fixes:

- A `stall` or `booth` above 1.4 m has posts, a cloth roof and a table of goods. This replaces "stalls above 1.4 m stay boxes". Stalls for animals still do.
- Wooden houses get a roof sloping to four sides, temples, monasteries and palaces one in two tiers, and mud-brick houses stay flat.
- (Superseded by "Places keep their true size" below.) Cameras see 200 m, so the request limits the place to 130 m from its middle. Raising the camera limit was not needed.
- A ground or bounds above the limit (500 m, now 1000 m) is shortened. The ground used to be dropped, and the bounds fell back to 12 m.
- The shadow map covers at most 80 m around the light's target, and its bias follows its resolution. Over a whole valley it drew stripes on the ground.

**Accepted consequences**

- A designed place follows the model's taste. It can be built again, and the earlier version is kept.
- Images of objects and the sheet do not carry over from a photo version to a designed one, because they share no photo. The location card names them.
- Existing scenes keep their version until they are restaged, and their objects may not exist in the new place.

Open: the final request wording was not run again, and no Flow photo was made from a designed place.

## 2027-01-02 — Places keep their true size, and a backdrop continues them

The user saw the designed city from above: a wall of 126 by 142 m with 26 houses read as a fenced village. The cause was in the request and the limits, not in that story: 115 parts, everything within 130 m, cameras that see 200 m, and "close every side", which the model answered with a small ring.

**The user's decision:** do not build the whole city. Show important places wide, and make the solution work for every later location.

- **The designer judges the size.** A place that is a piece of something larger is shown as such, and walls, rivers and shores run out of sight on the side where they belong. A room or a closed yard stays small. Code sets no size.
- **`backdrop`** (`backdrop.js`) lists what continues past the parts: name, kind, shape, size, color, rows or scattered, spacing, and a rectangle. It names things, not kinds of places, so a city, a village, a forest, a camp and a hillside use the same rule.
- **Code lays the copies out,** always the same for the same answer: not within 40 m of the origin, not on a part, route or water, not in the two saved views, at most 1000 in all. Kinds of buildings along the same streets share one grid, sparse things go first and loose buildings last, or the first kind takes every plot.
- **Copies are not parts.** They live in `space.backdrop`. Staging, landmarks and repairs do not see them, so saved places and their shots are unaffected. Prompts, colors, `openSides` and the visibility check read them through `drawnParts` or `backdropCopies`.
- **Cameras see 600 m** and a place may be 1000 m wide, so hills can stand behind a wide place.
- **A `Wide` view** showed a place with a backdrop from high up. Removed with the other view buttons, see Look around.

Rejected: filling the whole city up to its walls (the user: not needed), more parts for the AI (slower and dearer, and it still places houses one by one), and a fixed set of place types in code.

**Accepted consequences**

- Nobody can stand between the copies. A scene there needs its own location.
- Camera choice keeps cameras out of the copies in the searches, but does not count a copy as something that hides a person.
- The longer camera range moves a few pixels where surfaces nearly touch. In 21 saved shots cameras and warnings are unchanged.

Checked with pictures of a city (the saved test answer with its ring opened by hand), a village, a forest and a palace. Then one AI request (the pilot's market, 262 s, 112 parts, 12 backdrop entries) gave a city quarter with the wall on the gate side only and hills about 300 m away. It mixed loose houses into the streets' area, which led to the order above.

## 2027-01-02 — Every place has ground under all of it

A rebuilt city came back with streets and a square, but no ground between them, so the sky showed through. No scenery was drawn either. Code added ground only when a design had none at all, and laid the scenery on the largest ground, here a street 7 m wide. Scenery that found no room was dropped without a word. Whether that answer listed any scenery is unknown, because raw answers are not kept.

- **`ground.js` completes the ground** for designed and analyzed places. It samples the whole place, and the 40 m around the origin on their own. Where more than a tenth has nothing to stand on, one slab in `groundColor` goes under everything. Land that only ends too early is widened instead.
- **Water, pits and valleys that lie lower stay open.** The slab is then cut into pieces around them, thick enough to form the bank. Cuts are rectangles along the longest one, so beside a winding river some ground can be missing.
- **A room** gets a floor inside its walls and nothing outside.
- **Scenery stands on all wide land** (100 m or more on both sides), so on both banks of a river, and not on a field lying on other land.
- **Planned scenery without room is reported** as a check.
- **Battlements only on request.** Towers and bastions have them as a watchtower or turret, or under a name such as fort or city wall. Other towers in saved places now have a plain top.
- **The designer is told** that `groundColor` draws nothing and that the first part is the ground under everything.

Checked with the earlier saved city answer without its ground: same scenery as with it, also with a sunken river cut through. Places saved before this keep their gaps until they are built again. Not run: a new AI design.

## 2027-01-02 — An uploaded location sheet can be removed

The design or material sheet of a location version could only be replaced, so a wrong upload stayed attached to every shot of that version. `remove-material` takes it off that version only, without a confirmation, like a master image.

- The stored file is kept, because other versions can use the same image (`activateVersion` copies the reference).
- When an earlier version has a sheet, the "does not carry over" note appears after the removal. That is correct: the active version has none.

## 2027-01-02 — Reference rows show the file name

Requested by the user: a reference row showed and copied a label ("Design sheet") while the download had another name (`Place-design-sheet.jpg`). Every row with a description, and the blocking frame row, now shows, copies and downloads one exact file name with its extension. It is also the name the Flow prompt uses. Supersedes copying the plain label (2026-12-24). The line below the name still says what the image is for.

The icon beside an Assets card title still copies the name without an extension, because it names an image that is not made yet.
