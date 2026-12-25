# Audit: manual approvals and manual asset setup

Status: approved and implemented in `da18186` and `2a8f72a`. An analysis with no usable part is rejected rather than held.

Date: 2026-12-25. Code: `e400005`. Scope: the production editor of Buddha Story Studio. Read-only audit with in-memory checks. No code change, project write or AI request.

## Summary

- Two approval gates can go: **object images** and **3D locations**. Character images, master images, material sheets and final shots are already active on upload.
- Handheld form, size, grip and color are **already filled by AI during asset extraction**. The remaining gaps are older projects, and the lack of any record of who set a value.
- Removing the location gate alone would be unsafe. An empty analysis currently compiles without an error, a new version starts without its material sheet and object images, and there is no way back to an earlier version. The proposal covers all three.

## Every gate today

| # | Gate | Where | What it blocks | Verdict |
|---|---|---|---|---|
| 1 | Approve object image | `approve-key-object`, `route.ts:153`; filter in `prompts.js:122` | An unapproved image is left out of the Flow attachments. A replacement also starts unapproved, so the object loses its reference until approved. | **Remove** |
| 2 | Approve 3D location | `approve`, `route.ts:141` | No scenes without an approved version | **Automate**, with a quality check |
| 3 | Pending draft blocks scenes | `ProductionEditor.tsx:502` | A draft on any location disables Generate, even when an approved version exists. The server does not require this. | **Remove** when an active version exists |
| 4 | Changed master image not analyzed yet | `ProductionEditor.tsx:385`, `:502` | Scene generation | **Keep**. The 3D location is out of date. |
| 5 | Location without a 3D version | `route.ts:181` | Scene generation | **Keep**. A required asset is missing. |
| 6 | Narrative changed since extraction | `route.ts:180` | Scene generation | **Keep** |
| 7 | Re-analyze All confirmation | `ProductionEditor.tsx:424` | Nothing. It announces the AI cost. | **Keep**, with new wording |
| 8 | Geometry edit goes to a draft | `edit-location-part`, `route.ts:122` | The edit is not used until approved | **Keep as Apply changes**. It groups several edits into one version. |
| 9 | Restage using latest location | `route.ts:187` | Existing scenes stay on their version | **Keep**. This is the continuity protection. |
| 10 | Needs review, REVIEW REQUIRED, all warnings | `cameras.js`, `prompts.js` | Flags unresolved shots | **Keep** |

The older Lab, Palace and Studio editors have their own approval switches. They use separate saved data and should stay as they are.

## Manual configuration today

| Setting | Today | Proposal |
|---|---|---|
| Handheld form, size, grip, color | AI fills them during extraction. Out-of-range sizes are clamped, and missing sizes use a default for the form. | Keep. Label them as AI estimates, editable. |
| The same, in projects extracted before this existed (the pilot's Water Pot) | Empty, so nobody can hold the prop | Re-extracting fills them. Checked in memory with a sample AI answer. It costs one AI request. |
| Who holds what | AI fills it during scene generation, but only for props with handheld data | Keep |
| Prop to 3D object match | Automatic. An ambiguous match shows a warning. | Keep the warning. See Not included. |
| Master image direction | Manual, default Front | Keep as an optional setting |
| Camera, staging, lighting, Master photo | Automatic, with optional edits | Keep |

## What must be handled with the location gate

1. **An empty analysis would become active.** With no usable parts, the compiler adds a guessed ground, and a guessed wall for interiors, then returns normally. Today only the operator's approval stops it.
2. **A new version loses its assets.** With identical geometry, version 2 starts with no material sheet and no object images. This already happens today, but automatic activation would make it common and quiet.
3. **There is no way back.** The newest version is always the active one. A successful but worse analysis would replace a good location for new scenes and restaging.

## What already protects continuity

- Each scene stores its location version. A new version does not change existing scenes. An existing route test covers this.
- Each action saves once, at the end. A failed analysis, extraction, scene plan or upload changes nothing, and a file uploaded by a failed action is deleted.
- A stale browser tab is rejected by the revision check.

## Proposal

### Step 1: object images and handheld values

1. An uploaded or replaced object image is active at once. The saved `approved` field stays and now means "in use", so no migration is needed.
2. Replace Approve and Revoke with one optional switch: **Use image / Don't use**.
3. Record whether handheld values came from AI or from the operator.
   - Operator values are never overwritten, including "Not handheld". Today a re-extraction would add handheld data back after the operator removed it.
   - AI values may be refreshed by a later extraction, unless a scene already uses the prop. That keeps saved frames unchanged.
   - Existing saved values count as operator values.

### Step 2: 3D locations

1. A successful analysis becomes the active version at once.
2. If the compiler had to invent the ground or the back wall, or found no usable part, the result is held as **Needs review** with the reason. The previous version stays active, and scene generation is blocked only if there is none. The operator can re-analyze or choose **Use anyway**, which reuses the `approve` action.
3. Other location warnings stay visible and do not block, as now.
4. A new version keeps the material sheet when its master images are unchanged, and keeps the object images of props it still matches. Otherwise the card shows the asset as missing.
5. Add **Use this version** for earlier versions. One optional field stores the choice. Without it, the newest version is active, as today.
6. A held draft no longer blocks scene generation when an active version exists.

Files: `route.ts`, `model.ts`, `space.js`, `prop-associations.ts`, `ProductionEditor.tsx`, and their tests. No database, AI schema, camera or staging change. Two separate commits.

## Existing projects

- Images saved as not approved stay unused. The data cannot tell a waiting image from a deliberately revoked one. One click turns them on.
- Existing location drafts stay drafts and are not activated on load.
- Approved versions, scenes, prompts and frames stay the same.

## Risks

| Risk | Handling |
|---|---|
| A wrong image is used in Flow at once | It is the operator's own upload, visible in the attachment list. Replace it or turn it off. |
| A plausible but inaccurate 3D location becomes active | Warnings stay visible, existing scenes keep their version, and the earlier version can be selected again. The master and 3D comparison stays. This is the main risk that remains. |
| A wrong AI size changes how a held prop looks | The value is limited to a range per form, labelled as an estimate and editable. |
| Restaging onto a new version where the AI renamed a part | Existing behaviour. In an in-memory check, the character moved to other ground and the shot showed "missing anchor". Restage stays manual, per scene. |

Handheld inference has mocked tests. The validation runs on record only generated scenes, so its quality on a real narrative is unproven.

## Recorded decisions this would replace

These are in `history/3d-continuity-poc.md` and need the user's approval before implementation:

- 2026-12-23, Generic semantic mapping: objects are approved independently, a replacement resets approval, and new geometry needs new object approval.
- 2026-12-24, Automatic prop-to-object association: independent approval, and a replacement resets approval.
- 2026-12-25, Handheld prop references: replacing the image resets approval, and re-extraction always keeps existing handheld values.
- 2026-12-22, Location approval comparison and Optional advanced geometry: location approval stays prominent. The comparison itself stays.
- 2026-12-23, Re-analyze All: every new draft needs approval.

The uncommitted Burmese prop messages in `ProductionEditor.tsx` mention approving the location. They would need new wording.

## Checks for the implementation

- An upload and a replacement are attached at once. A failed upload keeps the old image.
- An empty analysis is held, and the previous version stays active.
- A new version keeps its material sheet and object images only when the rules above allow it.
- Operator handheld values survive re-extraction, including "Not handheld".
- The saved Palace, pilot and 21-shot frames and prompts stay identical.

## Not included

- **Props without a match.** A prop that is not handheld and has no matching 3D object cannot receive an image, and an ambiguous match cannot be resolved in the editor. The warning currently leads nowhere.
- **Regenerating scenes** replaces all scenes, including camera edits and uploaded final images, without a confirmation. A confirmation would protect real work.
- Analyzing automatically after a master image upload. It would spend an AI request per upload.
