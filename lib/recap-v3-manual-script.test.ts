import { describe, expect, it } from "vitest";
import { parseStory } from "./recap-v3-manual-script";

const units = [
  { id: 1, start: 1, end: 3, text: "He opens the door." },
  { id: 2, start: 5, end: 8, text: "Nobody is there." },
  { id: 3, start: 9, end: 12, text: "He leaves." },
];

describe("parseStory", () => {
  it("fills ranges from the units and windows from the midpoints", () => {
    const { blocks, problems } = parseStory("#1 တံခါးဖွင့်တယ်\n\n#2 ဘယ်သူမှမရှိဘူး\n#3 ထွက်သွားတယ်", units, 20);
    expect(problems).toEqual([]);
    expect(blocks.map((block) => [block.id, block.startS, block.endS, block.speechStartS, block.speechEndS])).toEqual([
      [1, 0, 4, 1, 3],
      [2, 4, 8.5, 5, 8],
      [3, 8.5, 20, 9, 12],
    ]);
    expect(blocks[1].text).toBe("ဘယ်သူမှမရှိဘူး");
  });

  it("ignores a time the AI echoed after the id", () => {
    const { blocks } = parseStory("#1 00:01.0-00:03.0 က\n#2 [00:05 --> 00:08] ခ\n#3 ဂ", units, 20);
    expect(blocks.map((block) => block.text)).toEqual(["က", "ခ", "ဂ"]);
  });

  it("reports every id problem and builds nothing", () => {
    const { blocks, problems } = parseStory("start-only 00:01 line\n#3 ဂ\n#1 က\n#3 ဂ\n#9 x\n#2", units, 20);
    expect(blocks).toEqual([]);
    expect(problems).toEqual([
      { kind: "no_id", line: 1, text: "start-only 00:01 line" },
      { kind: "out_of_order", line: 3, id: 1 },
      { kind: "duplicate", line: 4, id: 3 },
      { kind: "unknown", line: 5, id: 9 },
      { kind: "empty", line: 6, id: 2 },
    ]);
  });

  it("lists a unit with no line as missing", () => {
    expect(parseStory("#1 က\n#3 ဂ", units, 20).problems).toEqual([{ kind: "missing", id: 2 }]);
  });
});

describe("parseStory, raw film mode", () => {
  const film = [
    { id: 1, start: 0, end: 4, text: "[Scene] A village at dawn.", kind: "scene" as const },
    { id: 2, start: 2, end: 3, text: "Wake up." },
    { id: 3, start: 30, end: 40, text: "[Scene] He finds a bottle.", kind: "scene" as const },
    { id: 4, start: 35, end: 37, text: "What is this?" },
    { id: 5, start: 90, end: 95, text: "[Scene] He drinks.", kind: "scene" as const },
  ];

  it("allows skipped ids and runs each picture to the next chosen start", () => {
    const { blocks, problems, warnings } = parseStory("#1 ရွာ\n#3 ပုလင်း\n#5 သောက်", film, 120, { raw: true });
    expect(problems).toEqual([]);
    expect(warnings).toEqual([]);
    expect(blocks.map((block) => [block.id, block.startS, block.endS])).toEqual([
      [1, 0, 30],
      [3, 30, 90],
      [5, 90, 120],
    ]);
  });

  it("still blocks unknown, repeated and out-of-order ids", () => {
    const { blocks, problems } = parseStory("#3 က\n#1 ခ\n#3 ဂ\n#9 ဃ", film, 120, { raw: true });
    expect(blocks).toEqual([]);
    expect(problems.map((problem) => problem.kind)).toEqual(["out_of_order", "duplicate", "unknown"]);
  });

  it("warns when a chosen picture starts too soon after the previous one", () => {
    const { blocks, warnings } = parseStory("#3 ပုလင်း\n#4 ဘာလဲ", film, 120, { raw: true });
    expect(blocks).toHaveLength(2);
    expect(warnings).toEqual([{ kind: "close", id: 4, previousId: 3, gapS: 5 }]);
  });
});
