import { describe, expect, it } from "vitest";
import * as THREE from "three";
import { buildActor } from "./geometry.js";
import { assetSchema, mergeScenes, planContext, productionFrom, sceneSchema } from "./model";
import { EMPTY_BLOCKING_STATE } from "../3d-blocking-project";
import { normalizeHandheld } from "./pose-contacts.js";
import { mergePropAssets } from "./prop-associations";
import { shotAttachments, shotPrompt } from "./prompts.js";
import { resolveShot } from "./shot.js";
import { compileSpace, containsXZ, partTop } from "./space.js";

describe("cross-legged seating and handheld props", () => {
  const ground = { id: "ground", name: "Ground", kind: "ground", shape: "box", position: [0, -0.05, 0], dimensions: [30, 0.1, 30], yawDeg: 0 };
  const slab = { id: "slab", name: "Stone slab", kind: "seat", shape: "box", usable: "sit", position: [0, 0.4, 0], dimensions: [1.8, 0.2, 0.95], yawDeg: 20, frontDeg: 20 };
  const compile = (parts) => compileSpace({ setting: "exterior", bounds: [30, 8, 30], parts }, "yard", "Yard");
  const characters = [{ id: "a", name: "Teacher" }, { id: "b", name: "Helper" }, { id: "c", name: "Merchant" }];
  const teacher = { characterId: "a", partId: "slab", pose: "sit-cross-legged", placement: "on", facingId: "" };
  const props = [
    { id: "pot", name: "Pot", description: "", handheld: { shape: "vessel", size: 0.28, grip: "two-hands", color: "#a4583a" } },
    { id: "book", name: "Ledger", description: "", handheld: { shape: "flat", size: 0.35, grip: "two-hands", color: "#334466" } },
    { id: "staff", name: "Walking staff", description: "", handheld: { shape: "rod", size: 1.6, grip: "one-hand", color: "#6b4a2b" } },
    { id: "apple", name: "Apple", description: "", handheld: { shape: "small", size: 0.08, grip: "one-hand", color: "#bb2222" } },
    { id: "wagon", name: "Wagon", description: "" },
  ];
  const pot = { propId: "pot", hold: "carry" };
  const helper = { characterId: "b", partId: "ground", pose: "walk", placement: "on", facingId: "", held: pot };
  const shot = { type: "medium", focusId: "a", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0 };
  const stage = (parts, actors, options = shot) => resolveShot(compile(parts), { actors }, options, characters, props);
  const vertices = (actor, names) => {
    const root = buildActor(actor);
    root.updateMatrixWorld(true);
    const points = [];
    root.traverse(mesh => {
      if (!mesh.isMesh || !names.includes(mesh.name)) return;
      const position = mesh.geometry.attributes.position;
      for (let index = 0; index < position.count; index++) points.push(new THREE.Vector3().fromBufferAttribute(position, index).applyMatrix4(mesh.matrixWorld));
    });
    return points;
  };

  it.each([0, 20, 65])("rests the pelvis and folded legs on the slab without crossing it when facing %i degrees", facing => {
    const space = compile([ground, slab]);
    const seat = space.parts.find(part => part.id === "slab");
    const angle = facing * Math.PI / 180;
    const target = { id: "target", name: "Target", kind: "prop", shape: "box", usable: "blocked", position: [Math.sin(angle) * 8, 0.5, Math.cos(angle) * 8], dimensions: [0.5, 1, 0.5], yawDeg: 0 };
    const [actor] = stage([ground, slab, target], [{ ...teacher, facingId: "target" }]).actors;
    expect(actor.pose).toBe("sit-cross-legged");
    for (const name of ["hips", "legs", "feet"]) {
      const points = vertices(actor, [name]);
      expect(Math.min(...points.map(point => point.y))).toBeCloseTo(partTop(seat), 2);
      expect(points.every(point => point.y >= partTop(seat) - 0.001 && containsXZ(seat, point.toArray()))).toBe(true);
    }
    const local = { ...actor, position: [0, 0, 0], rotationY: 0 };
    for (const side of [-1, 1]) {
      const knee = vertices(local, ["legs"]).filter(point => point.x * side > 0.3);
      expect(Math.min(...knee.map(point => point.y))).toBeLessThan(0.03);
    }
  });

  it("keeps a backrest clear and falls back when the seat is too small", () => {
    const back = { id: "back", name: "Back", kind: "seat", shape: "box", usable: "blocked", position: [0, 1, -0.55], dimensions: [1.8, 1, 0.2], yawDeg: 0, parentId: "slab" };
    const deep = { ...slab, yawDeg: 0, frontDeg: 0, dimensions: [1.8, 0.2, 1.1] };
    const [actor] = stage([ground, deep, back], [teacher]).actors;
    expect(actor.pose).toBe("sit-cross-legged");
    expect(Math.min(...vertices(actor, ["hips", "torso", "legs"]).map(point => point.z))).toBeGreaterThan(-0.45);
    const small = stage([ground, { ...slab, dimensions: [0.6, 0.2, 0.5] }], [teacher]);
    expect(small.actors[0].pose).toBe("sit-seat");
    expect(small.warnings).toContain("Teacher: seat cannot support folded legs; using sit-seat.");
  });

  it("uses the level floor when the actor is not placed on the seat", () => {
    const { actors: [actor], warnings } = stage([ground, slab], [{ ...teacher, placement: "in-front" }]);
    expect(actor.pose).toBe("sit-cross-legged");
    expect(actor.position[1]).toBeCloseTo(0);
    expect(warnings.some(warning => warning.includes("folded legs"))).toBe(false);
  });

  it("folds the legs of any character on any large level surface", () => {
    const crate = { id: "crate", name: "Crate", kind: "prop", shape: "cylinder", usable: "sit", position: [3, 0.25, 2], dimensions: [1.3, 0.5, 1.3], yawDeg: 0 };
    const deck = { id: "deck", name: "Deck", kind: "platform", shape: "box", position: [-4, 0.3, 0], dimensions: [3, 0.6, 3], yawDeg: 30 };
    for (const [partId, top] of [["crate", 0.5], ["deck", 0.6]]) {
      const [actor] = stage([ground, crate, deck], [{ characterId: "c", partId, pose: "sit-cross-legged", placement: "on", facingId: "" }], { ...shot, focusId: "c" }).actors;
      expect(actor.pose).toBe("sit-cross-legged");
      for (const name of ["hips", "legs", "feet"]) expect(Math.min(...vertices(actor, [name]).map(point => point.y))).toBeCloseTo(top, 2);
    }
  });

  const poses = ["stand", "walk", "kneel", "sit-seat", "sit-floor", "sit-cross-legged"];
  const cases = ["pot", "book", "staff", "apple"].flatMap(propId => ["one-hand", "two-hands"].flatMap(grip => ["carry", "offer"].map(hold => [propId, grip, hold])));
  it.each(cases)("holds the %s (%s, %s) against the hands and clear of the legs in every pose", (propId, grip, hold) => {
    const source = props.find(prop => prop.id === propId);
    const sizes = poses.map(pose => {
      const seated = pose === "sit-seat" || pose === "sit-cross-legged";
      const space = compile([ground, slab]);
      const actors = [{ characterId: "c", partId: seated ? "slab" : "ground", pose, placement: "on", facingId: "", held: { propId, hold } }];
      const [actor] = resolveShot(space, { actors }, { ...shot, focusId: "c" }, characters, [{ ...source, handheld: { ...source.handheld, grip } }]).actors;
      expect(actor.pose).toBe(pose);
      const root = buildActor({ ...actor, position: [0, 0, 0], rotationY: 0 });
      root.updateMatrixWorld(true);
      const prop = root.getObjectByName("held");
      expect(prop.userData.propId).toBe(propId);
      prop.geometry.computeBoundingBox();
      const box = prop.geometry.boundingBox;
      const distance = point => box.distanceToPoint(prop.worldToLocal(point.clone()));
      const gaps = root.children.filter(mesh => mesh.name === "hands").map(hand => distance(hand.position));
      expect(gaps.filter(gap => gap < 0.056)).toHaveLength(grip === "one-hand" ? 1 : 2);
      const legs = vertices({ ...actor, position: [0, 0, 0], rotationY: 0 }, ["legs", "feet", "hips"]);
      expect(legs.filter(point => distance(point) === 0)).toHaveLength(0);
      const torso = vertices({ ...actor, position: [0, 0, 0], rotationY: 0 }, ["torso", "head"]);
      expect(torso.filter(point => distance(point) === 0)).toHaveLength(0);
      return JSON.stringify(box.getSize(new THREE.Vector3()).toArray());
    });
    expect(new Set(sizes).size).toBe(1);
  });

  it("rejects duplicate holders and props without handheld metadata", () => {
    const duplicate = stage([ground, slab], [{ ...teacher, held: pot }, helper]);
    expect(duplicate.actors.map(actor => Boolean(actor.held))).toEqual([true, false]);
    expect(duplicate.warnings).toContain("Helper: prop is already held by another actor; prop omitted.");
    const wagon = stage([ground], [{ ...helper, held: { propId: "wagon", hold: "carry" } }]);
    expect(wagon.actors[0]).not.toHaveProperty("held");
    expect(wagon.warnings).toContain("Helper: prop has no handheld description; prop omitted.");
    expect(stage([ground], [{ ...helper, held: undefined }]).actors[0]).toEqual(wagon.actors[0]);
  });

  it("fills handheld values from extraction without replacing the operator's", () => {
    const guess = size => ({ shape: "rod", size, grip: "one-hand", color: "#6b4a2b" });
    const extract = (previous, size, inUse) => mergePropAssets(previous, [{ existingId: "cane", name: "Cane", description: "", handheld: size ? guess(size) : { shape: "none" } }], inUse)[0];
    const prop = { id: "cane", name: "Cane", description: "" };
    const first = extract([prop], 0.9);
    expect(first).toMatchObject({ handheld: guess(0.9), handheldSource: "ai" });
    expect(extract([first], 1.1)).toMatchObject({ handheld: guess(1.1), handheldSource: "ai" });
    expect(extract([first], 0).handheld).toEqual(guess(0.9));
    expect(extract([first], 1.1, new Set(["cane"])).handheld).toEqual(guess(0.9));
    expect(extract([{ ...prop, handheld: guess(0.5) }], 1.1)).toMatchObject({ handheld: guess(0.5), handheldSource: "manual" });
    const removed = extract([{ ...prop, handheldSource: "manual" }], 1.1);
    expect(removed.handheldSource).toBe("manual");
    expect(removed).not.toHaveProperty("handheld");
  });

  it("carries prop metadata and director choices from extraction to a planned scene", () => {
    const raw = { existingId: "", name: "Walking staff", description: "Oak", handheld: { shape: "rod", size: 9, grip: "one-hand", color: "brown" } };
    const [staff, wagon] = mergePropAssets([], [raw, { existingId: "", name: "Wagon", description: "Cart", handheld: { shape: "none", size: 0, grip: "one-hand", color: "" } }]);
    expect(staff.handheld).toEqual({ shape: "rod", size: 2.4, grip: "one-hand", color: "#9a8f80" });
    expect(wagon).not.toHaveProperty("handheld");
    expect(mergePropAssets([staff], [{ existingId: staff.id, name: "Staff", description: "Oak" }])[0]).toMatchObject({ id: staff.id, handheld: staff.handheld });
    expect(normalizeHandheld({ shape: "constructor" })).toBeUndefined();

    const production = productionFrom(EMPTY_BLOCKING_STATE);
    production.characters = characters;
    production.props = [staff, wagon];
    production.locations = [{ id: "yard", name: "Yard", description: "", references: [], versions: [{ id: "v1", space: compile([ground]), references: [] }] }];
    expect(planContext(production).props[0]).toMatchObject({ id: staff.id, handheld: staff.handheld });
    const actor = { characterId: "c", partId: "ground", pose: "walk", facingId: "", placement: "on" };
    const plan = held => mergeScenes({ scenes: [{ locationId: "yard", action: "", dialogue: "", lighting: "", actors: [{ ...actor, held }], shots: [{ action: "Walk", type: "wide", focusId: "c", shoulderId: "" }] }] }, production)[0].actors[0];
    expect(plan({ propId: staff.id, hold: "carry" })).toEqual({ ...actor, travel: {}, held: { propId: staff.id, hold: "carry" } });
    for (const held of [{ propId: "", hold: "carry" }, undefined]) expect(plan(held)).toEqual({ ...actor, travel: {} });
    for (const held of [{ propId: wagon.id, hold: "carry" }, { propId: "missing", hold: "offer" }]) expect(plan(held)).toEqual({ ...actor, travel: {}, held });
    expect(JSON.stringify(sceneSchema)).toContain("sit-cross-legged");
    for (const schema of [sceneSchema, assetSchema({ type: "string" })]) {
      const strict = node => {
        if (node.type === "object") expect(node.required).toEqual(Object.keys(node.properties));
        Object.values(node.properties ?? {}).forEach(strict);
        if (node.items) strict(node.items);
      };
      strict(schema);
    }
  });

  it("describes a one-handed prop by its own form and grip", () => {
    const space = compile([ground]);
    const held = { propId: "staff", hold: "offer", ...props[2].handheld, region: "centre", screen: "centre", edges: [], cropped: false, pixels: 90 };
    const observation = { objects: [], actors: [{ name: "Merchant", pose: "stand", view: "in profile", screen: "centre", inFrame: true, bodyParts: [], held }], keyLight: "", spatialRelationships: [] };
    const version = { id: "v1", space, references: [], keyObjects: { staff: { approved: true, image: { path: "staff.jpg", direction: "" } } } };
    const attachments = shotAttachments({ version, scene: { actors: [{ characterId: "c" }] }, shot, characters, characterImages: {}, props, observation, blockingFilename: "frame.png" });
    const prompt = shotPrompt({ shot: { ...shot, action: "Offers the staff" }, space, observation, attachments, props });
    expect(attachments[1].label).toBe("Walking staff");
    expect(prompt).toContain("Merchant (standing, holding out the Walking staff in the right hand, in profile, one side of the face toward the camera)");
    expect(prompt).toContain("rod placeholder in Merchant's right hand");
    expect(prompt).not.toMatch(/vessel|both hands/);
  });
});
