import { describe, expect, it, vi } from "vitest";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { MovieRecapProject } from "./api/types";

const mocks = vi.hoisted(() => ({ objects: new Map<string, string>(), analyze: vi.fn() }));
vi.mock("node:child_process", () => ({ execFile: mocks.analyze }));
vi.mock("./r2", () => ({
  movieRecapAssetPrefix: (id: string) => `project/${id}/analysis/`,
  getObjectText: async (key: string) => mocks.objects.get(key) ?? null,
  putObject: async (key: string, content: Buffer) => { mocks.objects.set(key, content.toString()); return key; },
}));
vi.mock("./movie-recap-ffmpeg", () => ({ FFMPEG: "ffmpeg", run: vi.fn(async () => undefined) }));
vi.mock("./movie-recap-narration", () => ({ probeVideoFrameCount: async (file: string) => file.endsWith("advance-concat.mp4") ? 240 : 120 }));

import { applyAdvanceContinuity, freezeChoiceForView } from "./movie-recap-freeze";

describe("Advance freeze", () => {
  it("limits a detected long view to a three-second hold inside one shot", () => {
    const choice = freezeChoiceForView({ start: 0, end: 240 }, [{ shot: 1, start: 0, end: 120 }, { shot: 2, start: 120, end: 240 }], 3);
    expect(choice).toBeDefined();
    expect(choice!.end - choice!.start).toBe(90);
    expect(choice!.end).toBe(240);
    expect(freezeChoiceForView({ start: 20, end: 70 }, [{ shot: 1, start: 0, end: 120 }], 3)).toBeUndefined();
  });

  it("reuses baseline analysis on rerender, but scans again when framing changes", async () => {
    mocks.objects.clear();
    mocks.analyze.mockReset().mockImplementation((_command, _args, _options, callback) => callback(null, { stdout: JSON.stringify({ segments: [{ start_ms: 0, end_ms: 8000, duration_ms: 8000 }] }) }));
    const workDir = await mkdtemp(path.join(tmpdir(), "advance-test-"));
    try {
      const params = {
        project: { id: "project", sourceObjectKey: "source.mp4", aspectRatio: "16:9" } as MovieRecapProject,
        baseline: path.join(workDir, "baseline.mp4"), paths: [path.join(workDir, "shot1.mp4"), path.join(workDir, "shot2.mp4")],
        signatures: [[0, 3, 120], [4, 3, 120]], filter: "scale=1920:1080", expectedFrames: 240,
        workDir, threshold: 4.5, signal: new AbortController().signal, progress: vi.fn(async () => undefined),
      };
      await applyAdvanceContinuity(params);
      await applyAdvanceContinuity(params);
      expect(mocks.analyze).toHaveBeenCalledTimes(1);
      expect(params.progress).toHaveBeenCalledWith("reusing_continuity");
      await applyAdvanceContinuity({ ...params, filter: "crop=1920:1080" });
      expect(mocks.analyze).toHaveBeenCalledTimes(2);
    } finally { await rm(workDir, { recursive: true, force: true }); }
  });
});
