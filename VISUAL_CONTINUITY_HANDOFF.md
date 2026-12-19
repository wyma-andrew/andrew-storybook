# Visual Continuity PoC — session handoff

Latest completed change: Codex-only planning and UI workflow (2026-12-19).

## Decisions to preserve

- Isolated Three.js PoC at `/tools/visual-continuity`. Fixed forest registry, character extraction, existing Codex CLI planner and Supabase `blocking_projects` JSON persistence.
- One existing planner call returns `frameStrategy` (`START_ONLY`, `END_ONLY`, `START_END`), `visualType` (`MICRO_MOTION`, `AI_VIDEO`) and `directorReason`. Prefer single frames, consider neighboring shots and avoid redundant action. Character movement alone does not justify both. `START_END` requires `AI_VIDEO`.
- Recommended default preview is End for `END_ONLY`, Start otherwise. Both manual frame selection and strategy/type overrides are supported and saved separately. Legacy projects without recommendations default to `START_ONLY` / `AI_VIDEO`; regenerate a plan to receive new AI recommendations.
- Still prompts describe only the selected keyframe. Full narrative action remains in the plan for future motion prompts. Blocking PNG is the composition authority; approved character reference preserves identity, optional environment reference preserves appearance. For `START_END`, the approved realistic Start image (`Shot-NN-Realistic-Start.png`) can optionally guide the End image, whose own 3D blocking determines composition and geometry.
- React's committed shot/frame/camera selection drives the renderer, measured visibility, prompt, copy and PNG filename. Avoid imperative pre-commit rendering that caused stale Shot 1 prompts. Do not manually hide landmarks. Bulk prompt/JSON exports contain only required production frames and restore the selected preview afterward.

- Character extraction and shot planning run through Codex CLI only. Previously stored mock projects remain readable and editable, with original provenance.

## Key implementation files

- `lib/3d-blocking-planner.ts` — structured schema and existing Codex planner prompt.
- `app/api/3d-blocking/plan/route.ts` — validate planner output.
- `lib/3d-blocking-project.ts` — backward-compatible saved settings.
- `experiments/visual-continuity/director.js` — recommendation/default/override logic.
- `experiments/visual-continuity/planner.js` — deterministic shot construction.
- `experiments/visual-continuity/Preview.jsx` — shot selection, Director UI, preview and export.
- `experiments/visual-continuity/prompt.js`, `reference-filenames.js` — Flow prompts and attachment order/names.
- `history/3d-continuity-poc.md` — authoritative feature decisions; read before changing the feature.

## Verification and scope

Targeted ESLint, TypeScript and diff checks passed. One mocked browser smoke workflow verified automatic Start/End selection, START_END override and AI_VIDEO enforcement, optional continuity attachment, required-frame JSON export and restored preview. No real AI planning or image/video generation was requested or performed for this change. The working tree contains unrelated in-progress changes; preserve them.

Keep future changes targeted. No additional AI calls, broad audits, full test suite, image/video generation or extensive testing unless requested. Read the relevant history entry and only the files needed for the next task.
