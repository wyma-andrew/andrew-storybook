import { describe, expect, it } from "vitest";
import { buildSentenceUnits, chosenWindows, mergeSceneUnits, midpointWindows } from "./recap-v3-sentences";

const words = (list: [string, number, number][]) => list.map(([word, start, end]) => ({ word, start, end }));

describe("buildSentenceUnits", () => {
  it("cuts at sentence ends and keeps measured start and end", () => {
    const units = buildSentenceUnits(
      [{ start: 0, end: 4, text: "He opens the door. Nobody is there." }],
      words([[" He", 0.2, 0.4], [" opens", 0.4, 0.8], [" the", 0.8, 0.9], [" door.", 0.9, 1.3],
        [" Nobody", 1.6, 2], [" is", 2, 2.2], [" there.", 2.2, 2.7]])
    );
    expect(units).toEqual([
      { id: 1, start: 0.2, end: 1.3, text: "He opens the door." },
      { id: 2, start: 1.6, end: 2.7, text: "Nobody is there." },
    ]);
  });

  it("ends a line at a long pause even without punctuation", () => {
    const units = buildSentenceUnits(
      [{ start: 0, end: 6, text: "wait here then go" }],
      words([["wait", 0, 0.5], ["here", 0.5, 1], ["then", 3, 3.4], ["go", 3.4, 3.8]])
    );
    expect(units.map((unit) => unit.text)).toEqual(["wait here", "then go"]);
  });

  it("does not end a sentence on an abbreviation or an initial", () => {
    const units = buildSentenceUnits(
      [{ start: 0, end: 3, text: "Mr. N. Ben left." }],
      words([["Mr.", 0, 0.3], ["N.", 0.3, 0.5], ["Ben", 0.5, 0.9], ["left.", 0.9, 1.3]])
    );
    expect(units.map((unit) => unit.text)).toEqual(["Mr. N. Ben left."]);
  });

  it("drops words outside every kept segment", () => {
    const units = buildSentenceUnits(
      [{ start: 0, end: 1, text: "Hello." }],
      words([["Hello.", 0.1, 0.6], ["music", 5, 6]])
    );
    expect(units.map((unit) => unit.text)).toEqual(["Hello."]);
  });

  it("spreads segment words when the worker sent none, joining CJK without spaces", () => {
    const units = buildSentenceUnits([{ start: 0, end: 2, text: "你好。再见。" }]);
    expect(units.map((unit) => unit.text)).toEqual(["你好。", "再见。"]);
    expect(units[0].start).toBe(0);
    expect(units[1].end).toBe(2);
  });
});

describe("midpointWindows", () => {
  it("tiles the source from 0 to its end, splitting gaps at the midpoint", () => {
    expect(midpointWindows([{ start: 1, end: 3 }, { start: 5, end: 8 }, { start: 8, end: 9 }], 12)).toEqual([
      { startS: 0, endS: 4 },
      { startS: 4, endS: 8 },
      { startS: 8, endS: 12 },
    ]);
  });

  it("uses the later stamp when two units overlap", () => {
    expect(midpointWindows([{ start: 0, end: 4 }, { start: 3, end: 6 }], 10)[0].endS).toBe(4);
  });
});

describe("mergeSceneUnits", () => {
  it("orders scenes and sentences by start, scene first on a tie, and drops empty scenes", () => {
    const merged = mergeSceneUnits(
      [{ id: 1, start: 2, end: 3, text: "Hi." }, { id: 2, start: 10, end: 12, text: "Bye." }],
      [{ start: 2, end: 8, visual: "A man waves." }, { start: 8, end: 20, visual: "" }]
    );
    expect(merged).toEqual([
      { id: 1, start: 2, end: 8, text: "[Scene] A man waves.", kind: "scene" },
      { id: 2, start: 2, end: 3, text: "Hi." },
      { id: 3, start: 10, end: 12, text: "Bye." },
    ]);
  });
});

describe("chosenWindows", () => {
  it("runs each chosen unit to the next one's start and the last to the source end", () => {
    expect(chosenWindows([{ start: 5 }, { start: 40 }], 60)).toEqual([
      { startS: 5, endS: 40 },
      { startS: 40, endS: 60 },
    ]);
  });
});
