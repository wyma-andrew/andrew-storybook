# 3D visual continuity proof of concept

Covers: `experiments/visual-continuity/`, `app/(app)/tools/visual-continuity/`, `app/api/3d-blocking/`, `lib/3d-blocking-planner.ts`, `lib/3d-blocking-project.ts`, `supabase/migrations/20261219160000_blocking_projects.sql`, `lib/dhamma-codex.ts` and `scripts/dhamma-codex-worker.mts` (blocking endpoint).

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
