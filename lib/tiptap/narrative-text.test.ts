import { getSchema } from "@tiptap/core";
import { describe, expect, it } from "vitest";
import { docToNarrative, narrativeExtensions, narrativeToDoc } from "./narrative-text";

const schema = getSchema(narrativeExtensions);

describe("narrative text", () => {
  it.each([
    ["empty", ""],
    ["prose with blank lines", "ရှေးအခါ ရွာငယ်လေးတစ်ရွာ\n\nသုမန\n  ဆီမီးတစ်ခွက် ဝယ်ယူခဲ့သည်။\n"],
    ["formatting", "## The **lamp**\nA *small* and ***bright*** flame.**Bold***italic*"],
    ["loose symbols", "2 * 3\n* item\n***\n# One\n##Two\n- three"],
  ])("reopens %s unchanged", (_, narrative) => {
    expect(docToNarrative(schema.nodeFromJSON(narrativeToDoc(narrative)).toJSON())).toBe(narrative);
  });

  it("opens Markdown as formatting", () => {
    expect(narrativeToDoc("## ***Lamp***").content).toEqual([
      { type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: "Lamp", marks: [{ type: "bold" }, { type: "italic" }] }] },
    ]);
  });
});
