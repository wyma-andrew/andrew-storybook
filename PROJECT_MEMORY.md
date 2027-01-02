# Project memory — current decisions

Read this first, then the parts of `ARCHITECTURE.md` and the `history/` file that
match the task. Permanent rules (root cause first, phased workflow, AI Director
creative authority) are in `AGENTS.md`. Reasoning, rejected options, validation
results and checkpoints are in `history/`; for Buddha Stories that is
`history/3d-continuity-poc.md`. It is large: search it for the heading you need.
The longer version of this file is `git show c042cd2:PROJECT_MEMORY.md`.

## Status of Buddha Stories 3D work

| Work | Status |
|---|---|
| Director-controlled cinematography V1 | Accepted for production pilot (2026-12-28) |
| AI Director skills V1 | Production pilot, development closed; no further prompt tuning planned |
| Medium Semantic Geometry V1 | Completed, baseline `c6630f1`. Reopened 2027-01-02 for whole buildings, fortified walls, carts, market goods and a catalogue of common objects and animals (`object-shapes.js`, `period-shapes.js`); the prompt describes what stays a bare block; no Flow result yet |
| Spatial continuity | Paused. Stays at `a140436` and `5298b34`. Wide Scene Context Frame and scene anchor are not in production; depth and contact cues on hold |
| Diagnosis and AI repair V1 | Experiment; real AI behavior not verified |
| Location authority and hand conflicts | In use; director rules not yet run with AI |
| Semantic colors, order-independent references | In production |
| P3 audit items | Not started |

Effect on Google Flow is untested for geometry, semantic color classification,
camera wishes and skills.

## Production workflow

- Script → Assets → 3D Locations → Storyboard → manual Flow rendering and result upload. Generic locations only; Palace/Forest and King/Minister renderers are legacy.
- Automatic by default: uploaded object images and complete 3D locations are active at once; review is for unresolved problems only.
- A location is built in 3D from the script by default (`design`), complete on every side and in its true size: a piece of a larger place is never closed into a small ring, and a `backdrop` of repeated houses, trees or other things continues it. Its Front and Back 3D frames become location photos, and the sheet comes from those; photos never change the 3D. Building from 1–4 master images (`analyze`) stays as a choice. A complete result becomes the active immutable version; an incomplete one is held as Needs review and the previous stays active. Scenes pin their version until restaged. Build all runs two at a time, each from its current source.
- Keep visible major architecture and real openings; omit fine decoration. No geometry is mandatory when absent from the image. Parts have stable IDs, and missing base geometry is marked guessed. Only eligible interior eave-to-pitched-roof gaps get inferred gables, with warnings. Scale and structural problems are reported, never silently corrected or blocked.
- Data is version 2 under `visual_continuity_projects.state.production`. Legacy projects migrate in memory and persist only on save. Private owner-scoped JPEGs use Supabase Storage with RLS.
- Every solution is generic, metadata-driven and story-independent. No rule names a story, place, character or project.

## Director plan

- AI picks semantic part IDs, poses, shot types and optional camera wishes. Code computes coordinates, contact and framing. No free orbit; yaw, height, distance and FOV stay user-adjustable. Keep dialogue-axis continuity.
- Poses: stand, sit-seat, sit-floor, sit-cross-legged, kneel, walk, lie. Shot types: wide, medium, close-up, over-shoulder.
- The pipeline keeps what the director planned and reports what the frame cannot follow. `planned` on an actor or scene holds what was asked for. Only the story settles such a conflict, so no AI repair is offered.
- Every scene needs at least one shot (schema and `mergeScenes`). This is structure, not a shot count. Pacing follows narrative importance (`PACING_RULE`), without counts.
- `Shot.requiredIds`, filled by the director, alone decides who must be seen, plus the foreground of an over-shoulder shot. Without the field, the shot's structure decides. Never words in the action.
- `Shot.camera` may ask for side, height, framing, foreground and concealment. Each is optional. An unmet wish is a "Must fix" card that a person can accept, with no AI repair. Camera wishes never go in `unshown`, because that reports false hand conflicts.
- With several people, a wished side is measured from the person in `focusId`, and the Flow prompt names the side of each person.
- The director decides when the light changes. Dialogue is in the narrative language; prompt text is in English.
- Skills in `lib/production-3d/director-skills/`: `Craft` is optional advice, `Here` states what the system does. They add about 2,000 input tokens per request.
- `Actor.mark` keeps staging continuity, `Actor.travel` covers arrivals and departures, and `unshown` declares action parts the frame cannot show.

## Camera

- A camera set by a person or an approved repair wins; an operator camera is only flagged. Reset brings the wishes back. Changing the shot type removes the wished framing.
- Required people and props must be visible. `Shot.cameraRules` is set for new plans, or by Reset on a shot without a final image. Value 3 also compares how clearly each camera shows the subject, and keeps a clear usual frame. Without a clearer camera the shot gets a "Check" note. Saved shots keep their old camera.
- New shots judge views by the drawn shapes. Staging and the usual camera choice keep the primitives in `buildPart`.
- Objects are classified by meaning (`part-names.js`), not by the analyzer's primitive or exact name. The last noun decides: a "hillside house" is a building. A wall box thick enough for rooms is drawn with doors, windows and a roof, and the prompt names it.
- Other people count as hiding the subject, as scenery does, except a planned foreground or `concealedIds`.
- Figures have dark eye marks that show the front. They never affect a measurement, and the prompt says whether a face is toward the camera.

## Staging, props and hands

- The active location version decides how a place and its objects look. The script description is context only.
- A spot beside a landmark that does not fit moves up to 1 m, never to another surface first. An `on` placement moves to the nearest clear spot on the same surface. If none fits, the shot is Needs review. On surfaces of 6 m or more, people without an exact spot start near the others when the centre is over 10 m away.
- A wide shot about a place or a landmark over 15 m away starts from the location image's view if everyone required is readable there; otherwise the usual camera, and a lost landmark gets a card.
- No automatic move passes a wall, railing or closed door; a doorway is a way through. Saved positions are flagged, not moved. Only a walk, or stepping up to offer a prop, may end beside a surface planned `on`.
- The planned landmark decides the storey. A character drawn 1.8 m or more from the planned level is Needs review. The side of a landmark is measured where its front faces.
- Handheld props: assets hold form, size, grip and color; actors hold a prop ID and carry, offer or rest. Operator values always win. One approved reference is shared by all locations.
- A prop at `rest` lies beside its owner, uses no hand, keeps its saved `spot`, and shows only in scenes with its owner. Shots show the moment after putting down, never the movement.
- A declared gesture while the hands are full is Needs review, and its prompt says not to generate. Rewording the action does not clear it; a change of holding or a new plan does.

## Review, diagnosis and repair

- Cards show Expected, Actual and Fix in two levels: "Must fix" blocks the shot until fixed or accepted as is; "Check" does not. No High, Medium or Low. An accepted shot says "Accepted by user", never ready, and the acceptance ends when the shot or its problems change. A frame that cannot be drawn cannot be accepted.
- A new or reworded message needs a rule in `review-issues.ts`; a test fails without it.
- A shot is ready only when its frame was drawn and checked. Needs review also covers repeated characters, substituted poses, subjects too small to recognize, missing required props and broken staging. Framing notes do not block.
- A person starts each step. "Find the cause" uses no AI. Only proven AI planning errors can go to AI; code bugs, missing data, unsupported actions and unknown causes are reported, and a valid plan is never changed to hide them.
- A repair may change a shot's named view and an actor's part, placement or pose, never camera numbers or anything the story needs. At most two requests per scene. The user approves shot by shot; approved shots can carry their own positions in `shot.staging`, and kept shots do not change.
- Diagnosis results and proposals stay in the browser per scene until that scene, or one it depends on, is edited.

## References and Flow prompt

- The blocking frame is listed first. References are identified by exact filename, look and role, never by position or number. Filenames are unique and number-free and keep Unicode names.
- Inspector and prompt share one ordered attachment list with only available references (for prop designs: approved and visible), each once.
- Each location has one appearance sheet, attached when uploaded, independently of Master Location. Built locations use a design sheet of isolated building elements (form and material); natural ones use the 3×2 material swatches. Neither controls layout. `ImageRef.design` tells them apart. Master Location is off by default, selectable per shot, appearance only.
- `period-guide.js` is general knowledge for what references, story and 3D leave open; they always win. Prompts get at most three facts, for what is in view, never about referenced people.
- `period-places.js` holds knowledge per city, site and country. Only places the story names reach the designer and scene planner, as background.
- `Location.situation` tells image prompts what a place is in the story, without people. Characters have no role field on purpose.
- `Scene.life` is prose by the scene planner, editable, never 3D figures. Background people never copy, cover or replace a character. Without it a prompt allows no extra people.
- Approved geometry is authoritative for placement and composition. Approved images decide real appearance; marker colors are identification only. Semantic Color is the default preview.
- For built locations the legend also names the recorded real material of each visible building color.
- Colors follow saved metadata: identities first, then nature, walkable surfaces, structure, and a named color for unknown types. The legend lists only what the frame shows, in the color measured there.
- Prompts include only visible, unambiguous spatial relationships, state the real view angle and who a character looks at, give full character descriptions, and name one visible landmark beside an actor. Character geometry is always replaced by its one person and never becomes scenery.
- Prop designs map to one or more geometry root IDs. The analyzer supplies design groups in its existing response; ambiguity gives warnings, with no extra AI call.

## Studio UI

- Three-pane Storyboard. The workflow tab is saved in the project; selected shot and preview tab are in localStorage. Assets, 3D Locations and Storyboard actions sit in the header with short names, without a toolbar row.
- Confirmed Re-analyze All replaces drafts and keeps earlier versions, which can be made active again.
- The Script tab is a minimal text editor (bold, italic, heading), saved as plain text with Markdown marks.
- Thumbnails follow the Original / Semantic choice and are not saved between visits. Downloads use displayed names plus shot numbers; the bulk ZIP holds Original 3D frames and uploaded final images.
- The Tools sidebar entry and `/tools` are for admins only; each tool page keeps its own feature gate.

## Known limits — do not "fix" in passing

- Flow can still move a character relative to the scenery between shots.
- A detail of hands shows one person's hands only. Interaction framing of several people is limited, and a medium or close-up cannot require two people without `requiredIds`.
- Not used in a live plan yet: low, high and overhead cameras, `behind`, foreground, concealment.
- Not solved: a very small required prop in a long hall, and an over-shoulder person against a back wall.
- A clearer view can show a person smaller, unless the plan asks for a framing.
- A wrong height under 1.8 m is not flagged. Legs can pass through surface roots. Stairs stay single slabs on purpose.
- Legacy Pilot shots S2.1, S2.2, S4.1 and S4.2 lack the water pot and cannot be flagged.
- A Flow image that was not uploaded is unknown to the app, so Reset can change its shot's camera. Staging edited by hand before repair V1 is not marked.
- Some large scenes take over a minute to diagnose.
- Open defect: `lightingForScene` reads any "soft" in the lighting text as overcast light.
- Open against creative authority: the put-down instruction in 3D, and the older Storyboard and ASMR prompts.

## 3D bug agents (2027-01-01)

- 3D bugs are reported in the Claude Code chat and handled with the `3d-bug` skill, by size. Small (names, colors, prompt text): the main session fixes, no agent. Medium (camera, staging, shapes, with a proven cause): the main session fixes, `3d-checker` checks. Large (cause not proven): `3d-fixer` fixes, `3d-checker` checks. One correction at most, then the user decides. Reasoning: `history/3d-bug-agents.md`.

## Terminal CLI and working agreements

- `npm run dev` starts the local Terminal CLI worker with Next.js. Standalone: `npm run terminal:worker`, `npm run terminal:worker:claude`. Restart it to send a changed schema or prompt.
- One worker uses Codex or Claude Code. Provider, model and effort are shared by all admins in `terminal_cli_settings`; the saved choice overrides `TERMINAL_CLI_PROVIDER`. Blank or malformed IDs and default effort use CLI defaults. Claude needs its own CLI login; `/image` is Codex-only.
- Ask before any AI or worker job and any git change. One AI request at a time. Never kill the user's `next dev`.
- The working tree can contain uncommitted Studio work; preserve it. Do not commit, reset or regenerate project data without approval.
- Validation images stay outside git; see `experiments/visual-continuity/validation/README.md`.

## Change log (latest decisions; older ones are in `history/` and git)

- 2027-01-02: Scenes have a `life` text (other people, animals, mood). Supersedes "no extra people" in every prompt. See `history/period-guide.md`.
- 2027-01-02: A period guide gives background knowledge, never orders.
- 2027-01-02: Places keep their true size; the AI names what continues past the parts and code lays it out (`backdrop`). Cameras see 600 m.
- 2027-01-02: 3D locations are built from the script first and photos are made from the 3D. Supersedes the photo as the source of the layout; that way stays as a choice. Not yet tried in Flow.
- 2027-01-02: Buildings, carts, goods and a catalogue of common objects get a recognizable shape. Roofs are terracotta and awnings straw yellow instead of plum.
- 2027-01-02: The last noun decides what is a building, figures have a visible front, and people count as hiding the subject.
- 2027-01-02: Design sheet and real materials in the legend for built locations. Supersedes the swatch-only sheet there; natural locations keep it. The app's own wording is not yet tested in Flow.
- 2027-01-01: This file and `ARCHITECTURE.md` were condensed. See `history/project-documentation.md`.
- 2027-01-02: 3D bugs take one of three routes by size. Supersedes two agents for every bug.
- 2027-01-01: Two 3D bug agents started from the chat replace the unmerged agent loop.
