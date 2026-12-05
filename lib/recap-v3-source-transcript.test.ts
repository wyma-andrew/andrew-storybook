import { describe, expect, it } from "vitest";
import { buildUnitTranscript, dropUnreliableSegments, formatUnitStamp } from "./recap-v3-source-transcript";

describe("formatUnitStamp", () => {
  it("uses MM:SS.s under an hour and H:MM:SS.s past it", () => {
    expect(formatUnitStamp(62.44)).toBe("01:02.4");
    expect(formatUnitStamp(4510.06)).toBe("1:15:10.1");
    expect(formatUnitStamp(59.96)).toBe("01:00.0");
  });
});

describe("buildUnitTranscript", () => {
  it("writes one #id start-end line per unit", () => {
    expect(buildUnitTranscript([
      { id: 1, start: 0.5, end: 3.25, text: "He opens the door." },
      { id: 2, start: 4, end: 6.1, text: "Nobody is there." },
    ])).toBe("#1 00:00.5-00:03.3 He opens the door.\n#2 00:04.0-00:06.1 Nobody is there.");
  });
});

describe("dropUnreliableSegments", () => {
  it("drops a repetition loop and a low-confidence no-speech stretch", () => {
    expect(dropUnreliableSegments([
      { start: 0, end: 1, text: "kept" },
      { start: 1, end: 2, text: "loop", compression_ratio: 3 },
      { start: 2, end: 3, text: "music", no_speech_prob: 0.9, avg_logprob: -1.5 },
    ]).map((segment) => segment.text)).toEqual(["kept"]);
  });
});
