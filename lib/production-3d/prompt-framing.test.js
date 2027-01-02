import { describe, expect, it } from "vitest";
import { shotPrompt } from "./prompts.js";
import { lensView } from "./visibility.js";

const part = (id, kind, name, dimensions, shape = "box") => ({ id, kind, name, shape, dimensions, position: [0, 0, 0], parentId: null, yawDeg: 0 });
const space = {
  name: "Glade", setting: "exterior", lighting: {},
  parts: [part("floor", "ground", "Meadow", [90, 1, 90]), part("lane-1", "ground", "Dirt path", [2, 0.1, 9]), part("lane-2", "ground", "Dirt path", [2, 0.1, 9]),
    part("creek", "ground", "Shallow creek", [3, 0.1, 40]), part("canes", "tree", "Bamboo thicket", [4, 9, 4], "stalk-cluster"), part("bank", "platform", "Rocky ledge", [9, 1, 9])],
};
const body = (name, pixels, edges = [], height = 0.1) => ({ name, pixels, edges, cropped: edges.length > 0, height, region: "centre", screen: "centre" });
const person = (values) => ({ name: "Ama", pose: "sit-floor", view: "back to the camera", inFrame: true, region: "centre", screen: "centre", edges: [], cropped: false, bodyParts: [], ...values });
const write = ({ actors = [], objects = [], lens, place = space }) => shotPrompt({ shot: { action: "Waits" }, space: place, attachments: [], observation: { actors, keyLight: "", spatialRelationships: [], ...(lens ? { lens } : {}),
  objects: objects.map(([id, region]) => ({ id, region, screen: region, pixels: 300, cropped: false, edges: [] })) } });

describe("what the prompt says about the framing", () => {
  const near = person({ edges: ["bottom"], cropped: true, bodyParts: [body("torso", 2000, ["bottom"]), body("head", 4000, [], 0.46), body("neck", 700), body("hands", 20, ["bottom"])] });

  it("names the parts of a cut body that are in the frame, and the size of a large head", () => {
    const prompt = write({ actors: [near] });
    expect(prompt).toContain("Only the head, neck and upper torso are in the frame; do not show the arms, hands, waist, legs or feet.");
    expect(prompt).toContain("Very close to the camera: the head alone is about 45% of the frame height.");
  });

  it("leaves out a sitting pose that only legs outside the frame could show", () => {
    expect(write({ actors: [near] })).toContain("- Ama (back to the camera, face not visible) at centre");
    expect(write({ actors: [person({ ...near, bodyParts: [...near.bodyParts, body("legs", 900, ["bottom"])] })] })).toContain("- Ama (sitting cross-legged, back to the camera");
    expect(write({ actors: [person({ bodyParts: near.bodyParts.map((item) => ({ ...item, edges: [], cropped: false })) })] })).toContain("- Ama (sitting cross-legged, back to the camera");
  });

  it("keeps small hands that are whole in the frame", () => {
    const hands = (edges) => person({ ...near, bodyParts: [...near.bodyParts.slice(0, 3), body("hands", 20, edges)] });
    expect(write({ actors: [hands([])] })).toContain("Only the head, neck, upper torso and hands are in the frame");
    expect(write({ actors: [hands(["bottom"])] })).toContain("Only the head, neck and upper torso are in the frame");
  });

  it("adds nothing for a small, whole person", () => {
    expect(write({ actors: [person({ bodyParts: [body("head", 30, [], 0.05), body("legs", 50)] })] })).not.toMatch(/in the frame; do not show|frame height/);
  });

  it("says how the camera is tilted and how high it is", () => {
    const heads = [{ name: "Ama", y: 1, distance: 2 }, { name: "Ben", y: 9, distance: 12 }];
    const lens = (position, target) => lensView({ position, target, fov: 40 }, heads);
    expect(write({ lens: lens([0, 3, 0], [0, 0, -10]) })).toContain("\nCamera angle, measured: it looks down from above Ama's head; the horizon is near the top edge of the frame.");
    expect(write({ lens: lens([0, 9, 0], [0, 0, -10]) })).toContain("the horizon is above the frame, so the ground reaches up to its top edge and no sky is seen.");
    expect(write({ lens: lens([0, 1, 0], [0, 1, -10]) })).toContain("\nCamera angle, measured: it is level, at the height of Ama's head.");
    expect(write({ lens: lens([0, 0.3, 0], [0, 4, -10]) })).toContain("it looks up from below Ama's head");
    expect(write({ lens: lens([0, 3, 0], [0, 0, -10]), place: { ...space, setting: "interior" } })).not.toContain("horizon");
    expect(write({ lens: lensView({ position: [0, 3, 0], target: [0, 3, -10], fov: 40 }, []) })).toContain("\nCamera angle, measured: it is level.");
  });

  it("names plants, natural ledges, paths and water, but not the ground everywhere", () => {
    const prompt = write({ objects: [["floor", "across the frame"], ["lane-1", "screen-left"], ["lane-2", "screen-left"], ["creek", "screen-left"], ["canes", "screen-right"], ["bank", "centre"]] });
    expect(prompt).toContain("\nNature and ground, only where the frame shows them — screen-left: Dirt path, Shallow creek; screen-right: Bamboo thicket; centre: Rocky ledge.");
    expect(prompt).not.toContain("Meadow");
  });
});
