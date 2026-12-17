# Qwen3 VL worker

Covers: `workers/qwen3-vl/**`.

## 2026-12-17 — Removed

**Decision, by the user:** `workers/qwen3-vl/` and `lib/qwen-vision-worker.ts`
are deleted. Recap V2, their only caller, was removed the same day. The Modal
deployment is stopped separately. The entries below describe removed code.

## 2026-12-11 — Separate Modal vision worker

The user requested a deployment of `Qwen/Qwen3-VL-4B-Instruct` on the existing
Modal account as a first step. It runs independently of Recap V2's OpenAI
vision pass: deploying a model does not establish its scene-description quality
or change the provider used by the product. It accepts ordered base64 images
and a prompt behind a worker token, caches weights in a Modal volume, and
scales to zero. L4 or A10G provides BF16 and room for the 4B model.

The response is unconstrained model text, not a guarantee of strict JSON or
parity with the existing structured OpenAI request. Evaluate multi-frame
accuracy, cost and throughput before choosing how to integrate it.

Deployment was smoke-tested with one red image and then ordered red/blue
images; the endpoint returned the expected colours and rejected an unsigned
request with 401. This checks model startup and image ordering, not the quality
of scene descriptions. The first startup downloads model weights.

## 2026-12-12 — Quality validation, then integration into Recap V2 Auto read

**Decision, by the user:** Qwen3-VL becomes a selectable scene-description
provider for Recap V2 Auto read; OpenAI stays the default and the alternative.
Whisper/FunASR, the timestamp-matching prompt and parser, and the scene-aware
clip planner are untouched.

**Config that was validated** (L4, BF16, 512px long edge, batch 2, three frames
per interval): per-frame `setting` / `newScene` / `description` JSON (prompt v2,
`lib/prompts/recap-v2-qwen-vision.ts`). Scenes are derived in code, not asked
of the model: a first prompt that asked the model to list scenes dropped the
first scene whenever frame 1 belonged to a previous one (10/20 correct).
Per-frame entries fixed that (16/20), and the 14:44 interval now yields two
scenes.

**Hybrid boundary rule** (`boundaryScore`, threshold 2.5): the model's
`newScene` flag is one input, because it often labels two places differently
and still answers false. Place-word overlap (lighting, shot and person words
removed), an indoor/outdoor flip and a leading "same" label make up the rest.
On the 20 tuning intervals: 18/20, 9/11 changes found, 0 false splits (flag
alone: 16/20, 7/11). On 9 held-out intervals: 8/9 both ways, but they held no
clear scene change, so the rule's benefit is **not** validated out of sample.
Rejected: plain string inequality (splits on every reworded label); threshold
2.0 (splits a street close-up from its street).

**Consequences a later reader might "fix":**
- Misses remain. Two of eleven genuine changes between two indoor places stay
  merged, and a close-up with a blurred background can still split (held-out
  idx 28). Both were accepted rather than tuned further.
- Frame timestamps: the first scene of an interval keeps the interval's start;
  a later scene starts at its first frame's sampled time. That is what moves a
  description off the cut onto the moment it appears (the 14:44 mismatch).
- The Qwen path has no cast labels, no dialogue context and no empty
  "nothing new" descriptions, which the OpenAI pass has. Lines that only say
  nothing changed are dropped from continuation frames.
- Frames are shrunk to a 512px long edge before sending; the worker's own
  resize is 1024 and would leave portrait frames at ~910px, which was not what
  was validated.
- One request per interval, sequential. Estimated ~4s/interval, ~21 min and
  ~$0.29 for 300 intervals (not measured on a full film). More than 20% of
  intervals returning unreadable JSON fails the run; fewer leave those
  intervals undescribed.
- Provider is chosen per run (`visionProvider` in the read request, default
  `RECAP_V2_VISION_PROVIDER`, else OpenAI). Nothing is stored on the project,
  so existing projects and their saved transcripts are unaffected.
