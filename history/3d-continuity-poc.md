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

Reuse the Stories header, toolbar, button and section conventions throughout Studio. The user requested persistent server-side workflow tabs, image downloads and an Analyze All action. Store the active workflow step, selected shot and preview tab in the revisioned production state; successful extraction/planning advances the saved tab, and changing tabs from Script saves edits. The script also autosaves after a short pause, matching Stories. Analyze All processes pending locations with master references one at a time through the existing worker lock and saves each candidate independently; retry resumes pending locations without recreating reviewed versions. Individual uploaded images use owner-scoped signed download URLs and the blocking/location preview PNGs export locally.

## 2026-12-22 — Tab-only navigation

The user preferred Stories-style navigation without duplicated next/continue/build buttons. Workflow tabs are the navigation, Script autosaves with a compact saving/saved status icon, and Extract Assets is offered in Assets. Toolbars contain real work actions (extraction, analysis, shot generation, download).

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

Storyboard frame and final-image downloads used the internal shot UUID, against the 2026-12-19 rule that no internal ID appears in a filename. The frame now downloads as `1-3D-blocking-frame-Scene-N-Shot-N.png`: the numbered name shown under Reference order, plus scene and shot so frames from different shots do not collide. Other references keep their list label (`2-Name.jpg`), and the final image is `Final-Flow-shot-Scene-N-Shot-N.jpg`. The 3D Locations preview downloads as `<location name>-3D-preview.png`.

## 2026-12-23 — Download all shots as one ZIP

Storyboard has one "Download all (ZIP)" action covering every shot: `3D-frames/` holds each blocking frame, rendered at full size on demand, and `Final-images/` holds uploaded Flow results. Files keep their single-download names. Anything that cannot be included is named in an error message rather than silently left out. Final images are read through an owner-scoped `image-data` action because client requests must go through Spoosh. `lib/zip.ts` writes an uncompressed archive; a ZIP dependency was rejected because PNG and JPEG gain nothing from compression.


## 2026-12-23 — Deterministic production staging and cinematography

The first saved generic production plan (three scenes, ten frames) selected coherent narrative beats but exposed a compiler failure: a directional offset relative to a broad floor put an actor beyond its edge, and the single wide-camera midpoint cropped heads in narrower shots. The user approved P1–P4 repairs without another AI request. The runtime resolver retains exact anchor IDs and semantic poses, validates support and collisions, and searches compatible nearby surfaces for unsupported or distant interacting actors. Broad ground anchors can resolve to a lower walkable platform above the ground if no nearby same-level candidate is suitable; this is reported. Seated bodies remain on their seat, keep its front direction when required, and sample reachable foot support. Rotated part containment follows the actual renderer's transform. The saved plan, approved geometry and lighting remain unchanged.

The camera compiler now shares the actual posed mesh geometry with the renderer, fits the requested body/head region with headroom, derives interior limits from the ground footprint, and revalidates framing after restriction. Automatic coverage uses subject-facing angles, a consistent side of the dialogue axis, and offset composition; nonzero saved yaw is still relative to the authored reference direction, and explicit camera controls are respected. Candidate views are checked for projected shot size, head visibility and mesh obstruction; unresolved conditions produce review warnings. Rejected: project-specific placement recipes, changing the analyzer, regenerating narrative coverage, and adding camera-angle fields to the AI schema. Zero yaw is the legacy automatic default, so a deliberately authored zero cannot be distinguished from an untouched value. Support checks use authored level walkable surfaces and conservative pose footprints, with warnings when contact cannot be resolved. Tilted and irregular support surfaces need a future contact solver.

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

## 2026-12-24 — Copy reference names

Reference rows with descriptions provide a copy icon beside the name for use in Flow. Copy the original attachment label without its reference-order number, preserving Unicode. Keep image opening on the thumbnail and downloading as a separate action.

## 2026-12-24 — Semantic Color blocking PoC

Scene 2 Shot 1 Flow comparisons with and without Master Location both mistook the visible dais lamp cylinders for wooden posts, despite their correct approved shared-reference association. Add a local, optional Semantic Color preview, defaulting to Original. Recolor existing rendered mesh materials using a deterministic project-wide palette keyed by character identity and prop-design associations; reuse existing geometry-design groups for unassociated objects. Structural architecture is grey and vegetation green. A visible-only legend is derived from the existing depth-aware observation; approved references supply actual materials and colors. Keep original pose, geometry, lighting, camera, staging, source state, thumbnails and bulk ZIP behavior. Semantic single-frame export has its own filename. Rejected for this PoC: semantic geometry templates and location/asset/shot regeneration.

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
