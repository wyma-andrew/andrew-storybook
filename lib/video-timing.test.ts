import { describe, expect, it } from "vitest";
import { formatCueTime, formatTimecode, frameIndex, frameTime, nearestFrameRate, parseCueTime, timelineTickStep } from "./video-timing";

describe("cue time format", () => {
  it("round-trips minutes and hours", () => {
    expect(formatCueTime(92.02)).toBe("1:32.02");
    expect(formatCueTime(3723.5)).toBe("1:02:03.50");
    expect(parseCueTime("1:32.02")).toBeCloseTo(92.02);
    expect(parseCueTime("1:02:03.5")).toBeCloseTo(3723.5);
  });

  it("accepts plain seconds and rejects junk", () => {
    expect(parseCueTime("92.5")).toBe(92.5);
    expect(parseCueTime("1:3x")).toBeNaN();
    expect(parseCueTime("1.5:30")).toBeNaN();
  });
});

describe("timeline frames", () => {
  it("snaps measured rates to common frame rates", () => {
    expect(nearestFrameRate(29.6)).toBe(29.97);
    expect(nearestFrameRate(24.3)).toBe(24);
    expect(nearestFrameRate(49.6)).toBe(50);
  });

  it("round-trips frame index and seek time", () => {
    for (const fps of [23.976, 25, 29.97, 60]) {
      for (const frame of [0, 1, 57_070, 90_000]) expect(frameIndex(frameTime(frame, fps), fps)).toBe(frame);
    }
  });

  it("formats timecode with frames", () => {
    expect(formatTimecode(0, 30)).toBe("0:00:00");
    expect(formatTimecode(1901.7, 30)).toBe("31:41:21");
    expect(formatTimecode(3725.5, 25)).toBe("1:02:05:12");
  });

  it("picks a tick step wide enough to label", () => {
    expect(timelineTickStep(1, 30)).toBe(120);
    expect(timelineTickStep(300, 30)).toBeCloseTo(10 / 30);
    expect(timelineTickStep(3000, 30)).toBeCloseTo(1 / 30);
  });
});
