import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { checks, explain, mustFix } from "./review-issues";

const read = (file: string) => fs.readFileSync(new URL(file, import.meta.url), "utf8");

/** Every message the staging, camera, continuity and location code can write, with its variable parts replaced. */
function written() {
  const messages: string[] = [];
  for (const file of ["staging.js", "cameras.js", "camera-intent.js", "continuity.js", "shot.js", "render.js", "space.js", "validate.js"]) {
    const source = read(`./${file}`);
    for (const line of source.split("\n")) {
      if (!/(?:warnings|unmet|conflicts)\.(?:push|unshift)\(|flag\(|actor\.name|label \+|name \+ '|`\$\{/.test(line)) continue;
      const text = line.replace(/(?:part|actor|item|record\.actor|head\.actor|insert\.actor|anchor|obstacle|seat|body|other)\.name \+ |(?:label|name|pose) \+ /g, "'X' + ")
        .replace(/ \+ (?:pose|\w+\.name) \+ /g, " + 'X' + ");
      const joined = text.replace(/' \+ '/g, "").replace(/' \+ \(/g, "").replace(/\$\{[^}]*\}/g, "X");
      messages.push(...[...joined.matchAll(/'([^']*)'|"([^"]*)"|`([^`]*)`/g)].map((match) => match[1] ?? match[2] ?? match[3]).filter((message) => /[a-z]{3,} [a-z]/i.test(message) && /[.]$/.test(message)));
    }
  }
  return messages.map((message) => message.startsWith(": ") ? `X${message}` : message);
}

describe("review issues", () => {
  it("knows every message the checks write", () => {
    const messages = written();
    expect(messages.length).toBeGreaterThan(70);
    expect(messages.filter((message) => explain(message).title === "Note")).toEqual([]);
  });

  it("knows the messages with two wordings", () => {
    for (const message of ["A: offered prop is out of reach.", "A: moved within reach to offer the prop.", "A: stands in vegetation; no clear position nearby.", "A: moved clear of vegetation.",
      "A: shifted slightly from the previous scene to fit this pose.", "A: previous position does not fit this pose; repositioned.", "A: held prop obstructed.", "A: resting prop obstructed.", "A is outside the frame.",
      'Focus prop "Jug" is not held in this scene; framing A instead.', "Architecture — roof omitted: no rafters.", "Architecture — omitted: side corridor.", "Skipped invalid part wall-2"]) expect(explain(message).title, message).not.toBe("Note");
  });

  it("names who or what hides a person", () => {
    const actual = (cause: string) => explain(`Porter: mostly hidden ${cause}, and no clearer camera was found.`).actual;
    expect(actual("by the scenery")).toBe("Mostly hidden by the scenery. No clearer automatic camera was found");
    expect(actual("behind Guard")).toBe("Mostly hidden behind Guard. No clearer automatic camera was found");
    expect(actual("behind Guard and the scenery")).toBe("Mostly hidden behind Guard and the scenery. No clearer automatic camera was found");
  });

  it("separates what was expected from what the frame shows", () => {
    expect(explain("Guard: the Oil lamp must be visible in this shot, but the 3D blocking frame does not show it. Change the camera or the staging.")).toEqual({
      title: "Guard · Oil lamp", expected: "Oil lamp is visible in this shot", actual: "Not visible in the 3D frame", fix: "Change the camera or the staging.",
    });
    expect(explain("Something new.")).toEqual({ title: "Note", actual: "Something new." });
  });

  it("gives each reason its own card, also when staging joined two", () => {
    const placed = "Guard: planned at Step, but the 3D blocking frame places them away from it. Choose another anchor or placement.";
    const rest = "Jug: no clear level surface near Guard to put it down. Choose another anchor or placement, or change the holding.";
    expect(mustFix({ failed: false, missing: ["Porter"], reasons: [`${placed} ${rest}`] }).map((issue) => issue.title)).toEqual(["Porter", "Guard", "Jug"]);
    expect(mustFix({ failed: false, missing: [], reasons: [] })).toEqual([]);
    expect(mustFix({ failed: true, missing: [], reasons: [] })[0].title).toBe("3D frame");
  });

  it("does not repeat a blocking reason as a note", () => {
    const blocking = mustFix({ failed: false, missing: ["Porter"], reasons: ["Guard: intersects Wall.", "Jug: this shot is about it, but nobody in the scene holds it. Change the holding or the focus."] });
    const notes = ["Porter: required in this shot but not visible. Change the camera.", "Guard: intersects Wall.", 'Focus prop "Jug" is not held in this scene; framing Guard instead.', "Guard: hands obstructed.", "Guard: hands obstructed."];
    expect(checks(notes, blocking).map((issue) => issue.actual)).toEqual(["The hands are hidden"]);
  });
});
