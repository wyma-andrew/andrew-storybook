import { describe, expect, it, vi } from "vitest";
import { keyframeFractions } from "./recap-v2-scenes";
import {
  QWEN_BOUNDARY_THRESHOLD,
  boundaryScore,
  describeScenesWithQwen,
  parseQwenFrames,
  qwenSceneEntries,
  sceneStartFrames,
  type QwenFrame,
} from "./recap-v2-qwen-scenes";
import { recapV2QwenVisionPrompt } from "./prompts/recap-v2-qwen-vision";
import { resolveVisionProvider } from "./recap-v2-transcript";

const frame = (n: number, setting: string, newScene: boolean, description = `d${n}`): QwenFrame => ({ frame: n, setting, newScene, description });
const json = (frames: QwenFrame[]) => JSON.stringify({ frames });

describe("scene boundary rule", () => {
  it("misses a change between two indoor places when the model answers newScene false (known limit, history/qwen3-vl.md)", () => {
    const frames = [frame(1, "dimly lit hallway with peeling paint", true), frame(2, "dining room with wooden table and benches", false), frame(3, "same dining room with wooden table and benches", false)];
    expect(sceneStartFrames(frames)).toEqual([1]);
  });

  it("splits indoors to outdoors without the model's flag", () => {
    expect(sceneStartFrames([frame(1, "indoor, dimly lit room", true), frame(2, "outdoor, sunlit courtyard", false), frame(3, "same outdoor, sunlit courtyard", false)])).toEqual([1, 2]);
  });

  it("does not split a close-up, a lighting change or a 'same' label", () => {
    expect(sceneStartFrames([frame(1, "indoor, close-up of woman", true), frame(2, "indoor, cafeteria with tables", false), frame(3, "indoor, cafeteria with tables", false)])).toEqual([1]);
    expect(sceneStartFrames([frame(1, "dining room with red decorations", true), frame(2, "same dining room with red decorations", false), frame(3, "dining room, dimly lit", false)])).toEqual([1]);
  });

  it("splits when the flag and a clearly different place agree", () => {
    expect(sceneStartFrames([frame(1, "indoor, dimly lit room", true), frame(2, "indoor, dimly lit room", false), frame(3, "outdoor, muddy village road", true)])).toEqual([1, 3]);
  });

  it("treats a label with no place words as unknown, not different", () => {
    expect(boundaryScore(frame(1, "indoors, close-up, child", true), frame(2, "indoors, close-up, child", false))).toBeLessThan(QWEN_BOUNDARY_THRESHOLD);
  });

  it("always starts a scene at frame 1", () => {
    expect(sceneStartFrames([frame(1, "x", false)])).toEqual([1]);
  });
});

describe("parseQwenFrames", () => {
  const good = [frame(1, "a room", true), frame(2, "a room", false), frame(3, "a room", false)];

  it("reads plain JSON and JSON wrapped in fences or prose", () => {
    expect(parseQwenFrames(json(good), 3)).toHaveLength(3);
    expect(parseQwenFrames("```json\n" + json(good) + "\n```", 3)).toHaveLength(3);
    expect(parseQwenFrames("Here you go: " + json(good), 3)).toHaveLength(3);
  });

  it("rejects the wrong number of entries, bad numbering and non-JSON", () => {
    expect(() => parseQwenFrames(json(good.slice(0, 2)), 3)).toThrow();
    expect(() => parseQwenFrames(json([good[0], good[2], good[1]]), 3)).toThrow();
    expect(() => parseQwenFrames("not json", 3)).toThrow();
    expect(() => parseQwenFrames('{"frames":[{"frame":1},{"frame":2},{"frame":3}]}', 3)).toThrow();
  });

  it("defaults a missing flag or setting instead of failing", () => {
    const parsed = parseQwenFrames('{"frames":[{"frame":1,"description":"a"},{"frame":2,"description":"b"}]}', 2);
    expect(parsed.map((entry) => [entry.setting, entry.newScene])).toEqual([["", false], ["", false]]);
  });
});

describe("qwenSceneEntries timestamps", () => {
  const interval = { start: 884.16, end: 890.4 };
  const fractions = keyframeFractions(3);

  it("keeps the interval start for the first scene and the sampled frame time for later ones", () => {
    const frames = [frame(1, "indoor room with window", true, "An older woman looks up."), frame(2, "dimly lit bedroom with window and lamp", true, "A girl sits on a bed."), frame(3, "same bedroom", false, "A boy enters with a bowl.")];
    const entries = qwenSceneEntries(interval, fractions, frames);
    expect(entries).toHaveLength(2);
    expect(entries[0]).toEqual({ start: 884.16, visual: "An older woman looks up." });
    expect(entries[1].start).toBeCloseTo(887.28, 2);
    expect(entries[1].visual).toBe("A girl sits on a bed. A boy enters with a bowl.");
  });

  it("drops 'nothing changed' padding but keeps the first frame's description", () => {
    const frames = [frame(1, "a room", true, "A man speaks."), frame(2, "same room", false, "The same man continues, expression unchanged."), frame(3, "same room", false, "A man speaks.")];
    expect(qwenSceneEntries(interval, fractions, frames)).toEqual([{ start: 884.16, visual: "A man speaks." }]);
  });
});

describe("describeScenesWithQwen", () => {
  const scenes = (count: number) => Array.from({ length: count }, (_, i) => ({ start: i * 10, end: i * 10 + 6, files: ["a", "b", "c"], fractions: keyframeFractions(3) }));
  const loadFrame = async () => Buffer.from("x");
  const ok = json([frame(1, "a room", true, "One."), frame(2, "a room", false, "Two."), frame(3, "a room", false, "Three.")]);

  it("sends the validated prompt with the frames in order and returns entries per scene", async () => {
    const analyze = vi.fn(async (_input: { prompt: string; images: string[] }) => ok);
    const out = await describeScenesWithQwen(scenes(2), { signal: new AbortController().signal, analyze, loadFrame });
    expect(analyze).toHaveBeenCalledTimes(2);
    expect(analyze.mock.calls[0][0]).toMatchObject({ prompt: recapV2QwenVisionPrompt(3), images: ["eA==", "eA==", "eA=="] });
    expect(out.map((entries) => entries[0].start)).toEqual([0, 10]);
  });

  it("leaves one unreadable scene empty and keeps going", async () => {
    let call = 0;
    const analyze = vi.fn(async () => (++call === 2 ? "garbage" : ok));
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const out = await describeScenesWithQwen(scenes(10), { signal: new AbortController().signal, analyze, loadFrame });
    warn.mockRestore();
    expect(out[1]).toEqual([]);
    expect(out.filter((entries) => entries.length).length).toBe(9);
  });

  it("fails the run when too many scenes are unreadable", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    await expect(describeScenesWithQwen(scenes(10), { signal: new AbortController().signal, analyze: async () => "garbage", loadFrame })).rejects.toThrow(/unreadable/);
    warn.mockRestore();
  });

  it("propagates a worker failure instead of swallowing it", async () => {
    await expect(
      describeScenesWithQwen(scenes(2), { signal: new AbortController().signal, analyze: async () => { throw new Error("Qwen vision worker failed (401): bad token"); }, loadFrame })
    ).rejects.toThrow(/401/);
  });
});

describe("vision provider selection", () => {
  it("defaults to OpenAI so existing behaviour is unchanged", () => {
    vi.stubEnv("RECAP_V2_VISION_PROVIDER", "");
    expect(resolveVisionProvider(undefined)).toBe("openai");
    expect(resolveVisionProvider("nonsense")).toBe("openai");
    expect(resolveVisionProvider("qwen")).toBe("qwen");
    vi.stubEnv("RECAP_V2_VISION_PROVIDER", "qwen");
    expect(resolveVisionProvider(undefined)).toBe("qwen");
    expect(resolveVisionProvider("openai")).toBe("openai");
    vi.unstubAllEnvs();
  });
});

describe("prompt", () => {
  it("names the frame count and the output shape", () => {
    const prompt = recapV2QwenVisionPrompt(3);
    expect(prompt).toContain("three ordered still frames");
    expect(prompt).toContain('"frame":3');
    expect(prompt).toContain("exactly three entries");
  });
});
