import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { compileSpace } from "./space.js";
import { buildPart, disposeGeometry } from "./geometry.js";
import { actorGaze, actorView, inspectVisibility, visibleObject } from "./visibility.js";
import { spatialRelationships } from "./spatial-relationships.js";
import { keyObjectPrompt, objectDesign, shotAttachments, shotPrompt } from "./prompts.js";
import { semanticColorLegend } from "./semantic-colors";

const space = compileSpace({
  bounds: [12, 6, 12], setting: "exterior",
  parts: [
    { id: "base", name: "Floor", kind: "ground", position: [0, -0.05, 0], dimensions: [12, 0.1, 12] },
    { id: "steps", name: "Left steps", kind: "platform", position: [-1, 0.15, 0], dimensions: [1, 0.3, 2] },
    { id: "deck", name: "Left deck", kind: "platform", position: [-2.5, 0.3, 0], dimensions: [2, 0.6, 4] },
    { id: "lamp", name: "Right lantern", kind: "prop", position: [-2.5, 1.1, 0], dimensions: [0.5, 1, 0.5] },
    { id: "box", name: "Crate", kind: "prop", position: [3, 0.5, 0], dimensions: [1, 1, 1] },
  ].map(part => ({ ...part, shape: "box", yawDeg: 0 })),
}, "yard", "Yard");

function camera(z) {
  const view = new THREE.PerspectiveCamera(45, 16 / 9, 0.05, 200);
  view.position.set(0, 2, z);
  view.lookAt(0, 0, 0);
  view.updateMatrixWorld();
  return view;
}

const objects = space.parts.map(part => ({
  id: part.id, screen: "centre", pixels: part.id === "box" ? 6 : 100, cropped: false,
  region: "screen-right", partial: part.id === "lamp", edges: part.id === "lamp" ? ["top"] : [],
  faces: { top: 20, side: part.id === "deck" ? 0 : 80 },
}));
const observation = { objects, actors: [], keyLight: "Daylight", spatialRelationships: [] };

describe("Flow camera and visibility integration", () => {
  it("distinguishes a rear three-quarter view from a hidden head and suppresses clipped slivers", () => {
    expect(actorView(-0.35, { pixels: 80 })).toBe("rear three-quarter view turned toward one side");
    expect(actorView(0.9, undefined)).toBe("head out of view");
    expect(visibleObject({ pixels: 12, cropped: true })).toBe(false);
    expect(visibleObject({ pixels: 30, cropped: true })).toBe(true);
  });

  it("says someone faces the camera only when they do, and where they look instead", () => {
    const head = { pixels: 80 }, cos = degrees => Math.cos(degrees * Math.PI / 180);
    expect(actorView(cos(10), head, "screen-left")).toBe("facing the camera");
    expect(actorView(cos(35), head, "screen-left")).toBe("three-quarter view turned toward screen-left");
    expect(actorView(cos(80), head, "screen-left")).toBe("in profile facing screen-left");
    const gaze = (degrees, target, own = head) => actorGaze({ facingDot: cos(degrees), side: "screen-left", head: own, target: { name: "Keeper", ...target } });
    expect(gaze(35, { inFrame: true, head })).toBe("looking at Keeper, not into the lens");
    expect(gaze(80, { inFrame: true, head })).toBe("looking at Keeper");
    expect(gaze(35, { inFrame: true })).toBe("looking at Keeper, whose face is out of view, not into the lens");
    expect(gaze(35, { inFrame: true, head, toward: "screen-right" })).toBe("looking at Keeper, toward screen-right, not into the lens");
    expect(gaze(35, { inFrame: false })).toBe("looking out of frame toward screen-left, not into the lens");
    expect(gaze(5, { inFrame: false })).toBe("looking just past the camera, not into the lens");
    expect(gaze(35, { inFrame: false })).not.toContain("Keeper");
    expect(gaze(150, { inFrame: true, head })).toBeNull();
    expect(gaze(35, { inFrame: true, head }, { pixels: 2 })).toBeNull();
  });

  it("describes characters in full, so a shortened clause cannot state another look", () => {
    const hairstyle = "IDENTITY LOCK: Crown of the head covered, like the sides and the back of the neck, in short tight dark curls, with an even hairline.";
    const clothing = "WARDROBE LOCK: long undyed cotton tunic reaching the ankles and tied at the waist with cord, grey shawl over the left shoulder. Barefoot; no jewelry";
    const image = { path: "a.jpg", direction: "" };
    const actor = { name: "Traveler", pose: "stand", view: "in profile", gaze: "looking at Keeper", screen: "centre", inFrame: true, bodyParts: [] };
    const frame = { ...observation, objects: [], actors: [actor] };
    const shot = { action: "Wait" };
    const attachments = shotAttachments({ version: { id: "v1", space, references: [] }, scene: { actors: [{ characterId: "c" }] }, shot, characters: [{ id: "c", name: "Traveler", age: "Adult", hairstyle, clothing }], characterImages: { c: image }, observation: frame, blockingFilename: "frame.png" });
    const prompt = shotPrompt({ shot, space, observation: frame, attachments });
    expect(prompt).toContain("(Adult; Crown of the head covered, like the sides and the back of the neck, in short tight dark curls, with an even hairline; long undyed cotton tunic reaching the ankles and tied at the waist with cord, grey shawl over the left shoulder. Barefoot; no jewelry)");
    expect(prompt.match(/looking at Keeper/g)).toHaveLength(1);
  });

  it("reverses the stair direction with the camera, preserving measured rises and support", () => {
    const actors = [{ name: "Visitor", pose: "kneel", position: [-2.5, 0.6, 1], rotationY: 0, anchorId: "base" }];
    const frame = { ...observation, actors: [{ inFrame: true, bodyParts: [{ name: "legs", pixels: 20 }] }] };
    const back = spatialRelationships(space, actors, frame, camera(-10)).join("\n");
    const front = spatialRelationships(space, actors, frame, camera(10)).join("\n");
    expect(back).toContain("Ascend toward screen-right");
    expect(front).toContain("Ascend toward screen-left");
    expect(back).toContain("deck (screen-right) is 0.60 m above Floor");
    expect(back).toContain("0.30 m above that floor");
    expect(back).toContain("Visitor kneels on deck");
    expect(back).toContain("lantern (screen-right) rests on deck");
    expect(back).not.toMatch(/Left|Right|Crate/);
    expect(spatialRelationships(space, actors, { ...frame, objects: objects.filter(item => item.id !== "deck") }, camera(-10)).join(" ")).not.toMatch(/deck|Ascend|kneels on/);
  });

  it("relates an actor to one visible landmark and its connected parts, as the camera sees them", () => {
    const place = compileSpace({ bounds: [20, 6, 20], setting: "exterior", parts: [
      { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [20, 0.1, 20] },
      { id: "mast", name: "Old mast", kind: "tree", shape: "cylinder", position: [0, 2, 0], dimensions: [1, 4, 1] },
      { id: "foot-a", name: "Mast foot left", kind: "tree", shape: "box", parentId: "mast", position: [1, 0.1, 0.3], dimensions: [1.2, 0.2, 0.2] },
      { id: "foot-b", name: "Hidden foot", kind: "tree", shape: "box", parentId: "mast", position: [1, 0.1, -0.3], dimensions: [1.2, 0.2, 0.2] },
      { id: "chest", name: "Chest", kind: "prop", shape: "box", position: [1.2, 0.3, 1.3], dimensions: [0.6, 0.6, 0.4] },
      { id: "stool", name: "Stool", kind: "seat", shape: "box", usable: "sit", frontDeg: 0, position: [-6, 0.25, 0], dimensions: [1, 0.5, 1] },
    ].map(part => ({ yawDeg: 0, ...part })) }, "place", "Place");
    const seen = place.parts.filter(part => part.id !== "foot-b").map(part => ({ id: part.id, screen: "centre", region: "centre", pixels: 100, cropped: false }));
    const body = { inFrame: true, bodyParts: [{ name: "torso", pixels: 50 }] };
    const relate = (actor, z = 10, objects = seen, observed = body) => {
      const before = JSON.stringify([place, actor]);
      const lines = spatialRelationships(place, [{ name: "Visitor", rotationY: 0, ...actor }], { objects, actors: [observed] }, camera(z)).filter(line => line.startsWith("Visitor"));
      expect(JSON.stringify([place, actor])).toBe(before);
      return lines;
    };
    const resting = { pose: "sit-floor", anchorId: "mast", position: [1.2, 0, 0.6] };
    expect(relate(resting)).toEqual(["Visitor sits beside Old mast (centre), to its screen-right and on the side nearer the camera. Visible Mast foot (centre) is next to Visitor and part of the same object. Keep the object in one connected piece."]);
    expect(relate(resting, -10)[0]).toContain("to its screen-left and on the side away from the camera");
    expect(relate(resting, 10, seen.filter(item => !["mast", "foot-a"].includes(item.id))).join()).not.toMatch(/mast|foot/i);
    expect(relate(resting, 10, seen, { inFrame: true, bodyParts: [{ name: "head", pixels: 50 }] })).toEqual([]);
    expect(relate({ ...resting, position: [5, 0, 5] })).toEqual([]);
    expect(relate({ ...resting, position: [0.6, 0, 1.2] })).toEqual([expect.stringMatching(/^Visitor sits beside Old mast \(centre\)[^.]*\.$/)]);
    expect(relate({ pose: "stand", anchorId: "ground", position: [1.2, 0, 2] })[0]).toContain("stands beside Chest");
    expect(relate({ pose: "walk", anchorId: "ground", position: [1.2, 0, 2] })).toEqual([]);
    expect(relate({ pose: "kneel", anchorId: "stool", position: [-6, 0, 1.3] })[0]).toContain("kneels in front of Stool");
    expect(relate({ pose: "sit-cross-legged", anchorId: "stool", position: [-6, 0.5, 0] }).join()).not.toMatch(/beside|in front of/);
  });

  it("describes a matched object by its location version and a shared image by its prop", () => {
    const image = { path: "crate.jpg", direction: "" }, master = { path: "m.jpg", direction: "Front" };
    const prop = { id: "p", name: "Store box", description: "Polished ebony chest." };
    const version = { id: "v1", space, references: [master], propAssociations: { p: ["lamp"] }, designGroups: [{ name: "Box", description: "Rough pine crate.", rootIds: ["lamp"] }], keyObjects: { p: { approved: true, image } } };
    const text = keyObjectPrompt(version, ["lamp"], prop);
    expect(text).toContain("reference of Store box. Rough pine crate. Use the attached approved Master Location");
    expect(text).not.toContain("ebony");
    const visual = (item, reference) => shotAttachments({ version: item, scene: { actors: [] }, shot: {}, characters: [], characterImages: {}, props: [{ ...prop, reference }], observation, blockingFilename: "f.png" }).find(entry => entry.role === "key-object");
    expect(visual(version)).toMatchObject({ label: "Store box", visual: "Rough pine crate" });
    expect(visual({ ...version, designGroups: [{ name: "Box", description: "Woven basket.", rootIds: ["lamp"] }] }).visual).toBe("Woven basket");
    expect(visual({ ...version, keyObjects: {} }, { approved: true, image: { path: "shared.jpg", direction: "" } }).visual).toBe("Polished ebony chest");
    const plain = { ...version, designGroups: [] };
    expect(objectDesign(plain, ["lamp"])).toBe("");
    expect(keyObjectPrompt(plain, ["lamp"], prop)).toContain("Polished ebony chest.");
    expect(visual(plain).visual).toBe("Polished ebony chest");
  });

  it("does not count a few stray pixels as a character in the frame", () => {
    const seen = count => {
      const root = new THREE.Group();
      root.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial()));
      root.children[0].name = "head";
      const renderer = {
        shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {},
        readRenderTargetPixels: (_target, _x, _y, width, _height, pixels) => { for (let x = 0; x < count; x++) pixels[(90 * width + 100 + x) * 4] = 1; },
      };
      return inspectVisibility(renderer, new THREE.Scene(), camera(-10), [], [root], new Map()).actors[0];
    };
    expect(seen(0)).toMatchObject({ visible: false, bodyParts: [] });
    expect(seen(9)).toMatchObject({ visible: false, pixels: 9 });
    expect(seen(10).visible).toBe(true);
  });

  it("reads surface IDs and edge crops from one depth pass and restores display materials", () => {
    const part = space.parts.find(item => item.id === "deck");
    const group = buildPart(part);
    const mesh = group.children[0];
    const original = mesh.material;
    const scene = new THREE.Scene();
    scene.add(group);
    const renderer = {
      shadowMap: { enabled: true }, getRenderTarget: () => null, setRenderTarget: () => {}, render: () => {},
      readRenderTargetPixels: (_target, _x, _y, width, height, pixels) => {
        for (let x = 0; x < 12; x++) pixels[((height - 1) * width + x) * 4] = 2;
        pixels[(height - 2) * width * 4] = 1;
      },
    };
    const frame = inspectVisibility(renderer, scene, camera(-10), [group], [], new Map([[part.id, part]]));
    expect(frame.objects[0]).toMatchObject({ edges: ["left", "top"], pixels: 13, faces: { top: 12, side: 1 } });
    expect(mesh.material).toBe(original);
    expect(renderer.shadowMap.enabled).toBe(true);
    disposeGeometry(scene);
  });

  it("keeps the prompt, color legend and ordered attachments synchronized for saved and legacy references", () => {
    const image = { path: "ref.jpg", direction: "Front" };
    const version = { id: "v1", space, references: [image], material: image,
      keyObjects: { lamp: { approved: true, image }, box: { approved: true, image } } };
    const shot = { id: "s", action: "Wait", type: "wide", focusId: "", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false };
    const scene = { id: "one", locationId: "yard", versionId: "v1", action: "", dialogue: "", lighting: "", actors: [], shots: [shot] };
    const input = { version, scene, shot, characters: [], characterImages: {}, observation, blockingFilename: "frame.png" };
    const saved = JSON.stringify(input);
    const attachments = shotAttachments(input);
    const colors = { actors: [], parts: Object.fromEntries(space.parts.map(part => [part.id, { id: part.id, label: part.name, colorName: "red", color: "#ff0000" }])) };
    const prompt = shotPrompt({ shot, space, observation, attachments, colorLegend: semanticColorLegend(colors, observation) });
    expect(attachments.map(item => item.role)).toEqual(["blocking", "material", "key-object"]);
    expect(attachments.map(item => item.filename)).toEqual(["frame.png", "Yard-materials.jpg", "Yard-Right-lantern.jpg"]);
    expect(prompt).toContain("lantern (screen-right, cut by the top edge, preserve only the visible portion)");
    expect(prompt).not.toMatch(/Crate|Master location/);
    for (const item of attachments) expect(prompt).toContain(`\n- ${item.filename}`);
    expect(prompt).not.toMatch(/\bImage \d/);
    expect(prompt).toContain("never by attachment order");
    const legacy = { ...input, version: { ...version, material: undefined }, shot: { ...shot, master: true } };
    expect(shotAttachments(legacy).map(item => item.role)).toEqual(["blocking", "key-object", "master"]);
    expect(JSON.stringify(input)).toBe(saved);
  });

  it("says each thing about a person once, with the way they walk and what the crop hides", () => {
    const yard = { ...space, parts: [...space.parts, { id: "lane", kind: "ground", name: "Lane", shape: "box", position: [0, -0.1, 0], dimensions: [9, 0.2, 9] }] };
    const actor = { name: "Traveler", pose: "walk", view: "in profile facing screen-right", region: "centre", edges: ["bottom"], cropped: true, inFrame: true, bodyParts: [{ name: "legs", pixels: 90 }] };
    const prompt = shotPrompt({ shot: { action: "Crosses" }, space: yard, attachments: [], observation: { objects: [], actors: [actor], keyLight: "", spatialRelationships: ["Traveler walks on Lane (centre).", "Traveler walks beside Well (centre)."] } });
    expect(prompt).toContain("- Traveler (walking, in profile facing screen-right) at centre, cut by the bottom edge. In mid-stride with the legs apart as in the frame, not standing. Only the legs are in the frame; do not show the head, neck, torso, arms, hands, waist or feet. Traveler walks beside Well (centre).\n");
    expect(prompt).not.toContain("on Lane");
  });

  it("maps a visible handheld prop to its approved reference and permits it in the prompt", () => {
    const image = { path: "pot.jpg", direction: "" };
    const props = [{ id: "pot", name: "Water Pot", description: "Clay pot" }];
    const shot = { id: "s", action: "Walk", type: "wide", focusId: "", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false };
    const scene = { id: "one", locationId: "yard", versionId: "v1", action: "", dialogue: "", lighting: "", actors: [{ characterId: "c" }], shots: [shot] };
    const version = { id: "v1", space, references: [], keyObjects: { pot: { approved: true, image } } };
    const held = { propId: "pot", shape: "vessel", grip: "two-hands", hold: "carry", region: "centre", screen: "centre", edges: [], cropped: false, pixels: 200 };
    const flow = (heldItem, keyObjects = version.keyObjects) => {
      const actor = { name: "Traveler", pose: "walk", view: "in profile", screen: "centre", inFrame: true, bodyParts: [], ...(heldItem ? { held: heldItem } : {}) };
      const frame = { ...observation, objects: [], actors: [actor] };
      const attachments = shotAttachments({ version: { ...version, keyObjects }, scene, shot, characters: [], characterImages: {}, props, observation: frame, blockingFilename: "frame.png" });
      return { attachments, prompt: shotPrompt({ shot, space, observation: frame, attachments, props }) };
    };
    const { attachments, prompt } = flow(held);
    expect(attachments.map(item => item.filename)).toEqual(["frame.png", "Yard-Water-Pot.jpg"]);
    expect(prompt).toContain("Traveler (walking, carrying the Water Pot in both hands, in profile)");
    expect(prompt).toContain("- Yard-Water-Pot.jpg (Clay pot) — object design only. Match the approved Water Pot design for the vessel placeholder in Traveler's hands (centre).");
    expect(prompt).toContain("Keep every handheld object listed above. Do not add any other people, objects");
    expect(prompt).not.toMatch(/with no additional objects|Do not add extra people, objects/);
    const pending = flow(held, { pot: { approved: false, image } });
    expect(pending.attachments).toHaveLength(1);
    expect(pending.prompt).toContain("Handheld object: the vessel placeholder in the hands is the Water Pot (centre).");
    const hidden = flow({ ...held, pixels: 4 });
    expect(hidden.attachments).toHaveLength(1);
    expect(hidden.prompt).toBe(flow(null).prompt);
    expect(hidden.prompt).toContain("Do not add extra people, objects, text, frames or watermarks.");
  });

  it("keeps filenames unique and the same in every shot, whatever is attached", () => {
    const image = { path: "x.jpg", direction: "" };
    const characters = [{ id: "a", name: "Ana", age: "Adult", hairstyle: "", clothing: "WARDROBE LOCK: blue coat, boots" }, { id: "b", name: "ana" }];
    const props = [{ id: "p", name: "Ana", description: "A clay jar. Old.", reference: { approved: true, image } }];
    const version = { id: "v1", space, references: [], material: image };
    const held = { propId: "p", shape: "vessel", grip: "two-hands", hold: "carry", region: "centre", screen: "centre", edges: [], cropped: false, pixels: 200 };
    const files = ids => shotAttachments({ version, scene: { actors: ids.map(characterId => ({ characterId })) }, shot: {}, characters, characterImages: { a: image, b: image }, props, blockingFilename: "f.png",
      observation: { objects: [], actors: ids.map(id => ({ name: id, pose: "stand", view: "in profile", screen: "centre", inFrame: true, bodyParts: [], ...(id === "b" ? { held } : {}) })) } });
    expect(files(["a", "b"]).map(item => item.filename)).toEqual(["f.png", "Ana.jpg", "ana-2.jpg", "Yard-materials.jpg", "Ana-3.jpg"]);
    expect(files(["b"]).map(item => item.filename)).toEqual(["f.png", "ana-2.jpg", "Yard-materials.jpg", "Ana-3.jpg"]);
    expect(files(["a", "b"]).map(item => item.visual).filter((_, index) => index % 2)).toEqual(["Adult; blue coat, boots", "grid of flat surface swatches"]);
  });

  it("gives a visible handheld prop its own semantic marker", () => {
    const marker = (id, colorName) => ({ id, label: id, colorName, color: "#000000" });
    const colors = { actors: [marker("Traveler", "red")], held: [marker("Water Pot", "blue")], parts: {} };
    const frame = pixels => ({ objects: [], actors: [{ inFrame: true, held: { pixels, cropped: false } }] });
    expect(semanticColorLegend(colors, frame(50))).toContain("blue (#000000): Water Pot");
    expect(semanticColorLegend(colors, frame(3))).not.toContain("Water Pot");
  });
});
