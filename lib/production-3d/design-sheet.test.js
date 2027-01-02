import { describe, expect, it } from "vitest";
import { locationSheetPrompt, usesDesignSheet } from "./design-sheet.js";
import { missingCarryover } from "./prop-associations";
import { shotAttachments, shotPrompt } from "./prompts.js";
import { semanticColorLegend, semanticColorsForShot } from "./semantic-colors";
import { compileSpace } from "./space.js";

const part = (id, kind, name, materialIndex, extra = {}) => ({ id, kind, name, materialIndex, shape: "box", position: [0, 0.5, 0], yawDeg: 0, dimensions: [1, 1, 1], ...extra });
const ground = part("ground", "ground", "Yard floor", 0, { position: [0, -0.05, 0], dimensions: [12, 0.1, 12] });
const built = [ground, part("wall-a", "wall", "Left plank wall", 1), part("wall-b", "wall", "Right plank wall", 1),
  part("beam", "beam", "Front tie beam", 1), part("rafter-1", "beam", "Left rafter 1", 2), part("rafter-2", "beam", "Right rafter 2", 2), part("door", "door", "Gate", null)];
const wild = [ground, part("oak", "tree", "Oak", 1, { shape: "canopy-tree" }), part("bush", "tree", "Shrub", 2, { shape: "mass" })];
const place = parts => compileSpace({ setting: "exterior", bounds: [12, 6, 12], parts, surfaceMaterials: ["Raked gravel.", "Tarred pine planks", "Peeled willow poles"], appearanceSummary: "Plain yard." }, "place", "Place");

function flow(parts, material, visible = parts.map(item => item.id)) {
  const space = place(parts);
  const observation = { actors: [], keyLight: "Daylight", spatialRelationships: [], objects: visible.map(id => ({ id, screen: "centre", region: "centre", pixels: 200, cropped: false, edges: [], partial: false, faces: { top: 50, side: 50 } })) };
  const version = { id: "v", space, references: [{ path: "p.jpg", direction: "Front" }], ...(material ? { material } : {}) };
  const attachments = shotAttachments({ version, scene: { actors: [] }, shot: { master: true }, characters: [], characterImages: {}, observation, blockingFilename: "f.png" });
  const legend = semanticColorLegend(semanticColorsForShot({ characters: [], props: [], locations: [{ id: "place", versions: [version] }] }, version, { actors: [] }), observation);
  return { attachments, legend, prompt: shotPrompt({ shot: { action: "Wait" }, space, observation, attachments, colorLegend: legend }), sheet: attachments.find(item => item.role === "material") };
}

describe("design sheet of a built location", () => {
  it("asks for each kind of building element with its recorded material, without a scene", () => {
    const prompt = locationSheetPrompt({ space: place(built), references: [{ path: "p.jpg", direction: "Front" }] });
    expect(prompt).toContain("plank wall: Tarred pine planks");
    expect(prompt).toContain("tie beam: Tarred pine planks; rafter: Peeled willow poles");
    expect(prompt).toContain("Gate");
    expect(prompt).toContain("Place-Front.jpg");
    expect(prompt).toContain("4 separate");
    expect(prompt).toMatch(/No complete building, room, landscape/);
  });

  it("keeps the material swatches for a natural location", () => {
    expect(usesDesignSheet(place(built))).toBe(true);
    expect(usesDesignSheet(place(wild))).toBe(false);
    expect(locationSheetPrompt({ space: place(wild), references: [] })).toContain("close-up surface swatches");
  });
});

describe("real materials in the color legend", () => {
  it("names the recorded material of every visible building color", () => {
    const { legend } = flow(built);
    expect(legend).toContain("Walls\n");
    expect(legend).toContain("Beams and rafters\n");
    expect(legend).toContain("Main floor\n");
    expect(legend).toMatch(/Doors$/m);
    const real = legend.match(/^Real surfaces: (.*)\.$/m)[1].split("; ");
    expect(real).toContainEqual(expect.stringMatching(/^(?=.*plank wall)(?=.*tie beam).*: Tarred pine planks$/));
    expect(real).toEqual(expect.arrayContaining(["rafter: Peeled willow poles", "Yard floor: Raked gravel"]));
    expect(legend).toContain("A marker color never decides a real material or color.");
  });

  it("lists only materials in view and leaves natural locations unchanged", () => {
    expect(flow(built, undefined, ["ground", "wall-a", "beam"]).legend).not.toContain("willow");
    expect(flow(wild).legend).not.toMatch(/Real surface|never decides/);
  });
});

describe("saved sheets", () => {
  it("describes an uploaded design sheet and an older swatch sheet as what each one is", () => {
    const design = flow(built, { path: "m.jpg", direction: "", design: true });
    expect(design.sheet).toMatchObject({ label: "Design sheet", filename: "Place-design-sheet.jpg" });
    expect(design.prompt).toContain("Place-design-sheet.jpg (grid of isolated building elements)");
    expect(design.prompt).toContain("Follow the design sheet");
    const older = flow(built, { path: "m.jpg", direction: "" });
    expect(older.sheet).toMatchObject({ label: "Material sheet", filename: "Place-materials.jpg" });
    expect(older.prompt).toContain("grid of flat surface swatches");
  });

  it("names a lost design sheet", () => {
    const space = place(built), base = { space, references: [] };
    const location = { id: "place", versions: [{ ...base, id: "a", material: { path: "m.jpg", direction: "", design: true } }, { ...base, id: "b" }], activeVersionId: "b" };
    expect(missingCarryover({ props: [] }, location)[0]).toMatch(/^Design sheet:/);
  });
});
