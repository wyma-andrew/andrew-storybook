# AI director validation on `ba34fd5`

One run on 2026-12-25 with Claude Code 2.1.358, `claude-opus-5-6`, effort medium. No retry and no edits to the plan. It used an isolated copy of the pilot with the same narrative and approved assets as the previous run, including the Water Pot marked as a vessel. No Google Flow generation.

Files: `plan.json` is the raw output, `compiled-project.json` the merged copy with stand-in storage paths, `prompts/` the Flow prompts, `frames/` the Original and Semantic Color frames, `metrics.json` the warnings and cameras. In `comparison.png` the previous run is on the left and this run is on the right.

## Result

| Check | Previous run (`aa565a0`) | This run (`ba34fd5`) |
| --- | --- | --- |
| Scenes and shots | 9 and 22 | 9 and 21 |
| Time, input and output tokens | 43 s, 12,082, 6,293 | 48 s, 12,478, 7,026 |
| Unsupported actions declared | Not possible | 7 shots, 13 entries |
| Dialogue | English | Burmese, word for word from the narrative |
| Visual actions and Flow prompts | English | English |
| Arrival at the hall | Young man inside, hiding the Buddha | At the front step, both visible |
| Departure | Right place, false warnings | Right place, no false warnings |
| Old man in scene 2 | Visible in the wide shot | Hidden in the wide and over-shoulder shots |
| Water Pot holder | Young man throughout | Young man throughout |
| Cameras crossing geometry | 0 | 0 |
| Shots with compile warnings | 7 | 8 |

## Passed

- **Declarations.** Reading every action against its frame found no missing entry. Drinking, pouring, receiving, bowing, joined palms, a raised hand, a lowered gaze and a slumped posture were all declared. Expressions and speech were left out, as instructed.
- **Agreement.** In all 21 shots each entry appears in both the review warning and the Flow prompt. Shots with an empty list have neither.
- **Language.** Both dialogue lines are exact parts of the narrative. No Burmese text appears in actions, declarations, lighting or prompts. The narrative reports speech indirectly, so the dialogue does too, and it names no speaker.
- **Hall staging.** The arrival, approach and departure positions follow the plan. The kneeling position stays the same through scenes 5 to 8.
- **Offer.** The young man is now planned as moving to the old man. He is still shifted within reach, by about 0.5 m from the planned landmark.

## Problems

1. **The old man is hidden in S2.1 and S2.3.** The director put the young man on the middle of the trail, about 6 m away, and foliage blocks the view. S2.3 is an over-shoulder shot of the old man in which he cannot be seen. The compiler warns that his head, body and hands are obstructed. The prompt still says he is sitting there, but leaves him out of the composition and attaches no reference for him. Compiling the same plan with `aa565a0` gives the same frames, so the corrections did not cause this.
2. **Joined palms conflict with the held pot in S5.2 and S8.1.** The hand warning appears, and so does the declaration, but the prompt still asks for joined palms while both hands hold the pot. S5.1 also carries the hand warning, although its action does not need free hands.
3. **Repeated frames.** S5.2 and S8.1 are identical, and so are S6.2 and S7.3.
4. **Arrival wide shot.** The pot is hidden behind the walker's back and the Buddha is very small. Both are reported.
5. **S2.2** crosses the dialogue axis. This is reported.

## Limits

This is one run per version, so differences in the plan can be chance. The declarations were judged by one reader. Nothing in the app detects a missing declaration.
