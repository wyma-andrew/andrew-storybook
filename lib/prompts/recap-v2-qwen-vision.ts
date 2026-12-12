// Validated on 29 labelled intervals (history/qwen3-vl.md). The wording is
// frozen: the boundary rule in lib/recap-v2-qwen-scenes.ts was calibrated
// against this exact output shape.
export function recapV2QwenVisionPrompt(frameCount: number) {
  const word = ["zero", "one", "two", "three", "four", "five", "six"][frameCount] ?? String(frameCount);
  const entry = (frame: number) =>
    frame === 1
      ? `{"frame":1,"setting":"place, 3-6 words","newScene":true,"description":"one concise sentence"}`
      : `{"frame":${frame},"setting":"...","newScene":false,"description":"..."}`;
  const frames = Array.from({ length: frameCount }, (_, i) => `Frame ${i + 1}`).join(", ");
  return `You see ${word} ordered still frames from a film (${frames}), sampled a few seconds apart. Go through the frames in order and decide, for each one, whether it starts a new narrative scene or continues the previous frame's scene.

CONTINUES (newScene false): same physical place and one continuous event. Camera angle, shot size (close-up vs wide), a different speaker, facial expression, a person moving, a new person walking into the same place, or a later action in that place do NOT start a new scene.
NEW SCENE (newScene true): a different place (another room, indoors vs outdoors, another street or building) or a clearly different time or event. Judge by the background and setting (walls, windows, furniture, light, weather), not by who is in the frame. A close-up continues the previous frame only if the visible background and lighting match it. A dark or blurred frame that fades into another setting starts the new scene. When two frames are genuinely unclear, choose false.

Return ONLY JSON, no markdown, with exactly ${word} entries in order:
{"frames":[${Array.from({ length: frameCount }, (_, i) => entry(i + 1)).join(",")}]}
Frame 1 is always newScene true. The description covers only what is visible in that frame: people, setting, action. Refer to the same visible person the same way; do not invent names, relationships, motives, dialogue or objects; do not treat subtitles as visible action.`;
}
