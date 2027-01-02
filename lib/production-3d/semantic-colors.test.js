import { describe, expect, it } from "vitest";
import { semanticColorLegend, semanticColorsForShot } from "./semantic-colors";

const part = (id, kind, name, dimensions, position, extra = {}) => ({ id, kind, name, dimensions, position, shape: "box", parentId: null, usable: "stand", yawDeg: 0, pitchDeg: 0, rollDeg: 0, note: "", ...extra });
const ground = part("ground", "ground", "Open ground", [60, 0.2, 60], [0, -0.1, 0]);
const solid = { usable: "blocked" };

function colorsFor(parts, { version = {}, production = {}, actors = [] } = {}) {
  const item = { id: "v", references: [], space: { setting: "exterior", parts }, ...version };
  return semanticColorsForShot({ characters: [], props: [], locations: [{ id: "place", versions: [item] }], ...production }, item, { actors });
}
const idsOf = colors => Object.fromEntries(Object.entries(colors.parts).map(([id, marker]) => [id, marker.id]));
const seen = objects => ({ actors: [], objects: objects.map(object => ({ pixels: 200, cropped: false, ...object })) });

describe("semantic color classification", () => {
  it("separates walkable surfaces by function, with or without an English name", () => {
    expect(idsOf(colorsFor([
      ground,
      part("road", "ground", "Cart road beside houses", [3, 0.1, 40], [5, -0.04, 0]),
      part("unnamed", "ground", "မြေလမ်း", [1.5, 0.1, 20], [-5, -0.04, 0]),
      part("river", "ground", "River", [8, 0.1, 40], [20, -0.04, 0], solid),
      part("deck", "platform", "Deck", [4, 0.5, 4], [-10, 0.25, 9]),
      part("tread", "platform", "Deck steps", [1, 0.25, 0.5], [-10, 0.12, 11.3]),
      part("side", "platform", "Side gallery", [2, 0.5, 9], [-20, 0.25, 0]),
    ]))).toEqual({
      ground: "architecture:ground", road: "architecture:path", unnamed: "architecture:path", river: "architecture:barrier",
      deck: "architecture:platform", tread: "architecture:stairs", side: "architecture:corridor",
    });
  });

  it("classifies nature by meaning, not by the recorded kind, and keeps a tree in one wood color", () => {
    const trunk = part("trunk", "tree", "Old trunk", [1, 4, 1], [0, 2, 0], { ...solid, shape: "cylinder" });
    expect(idsOf(colorsFor([
      ground, trunk,
      part("root", "tree", "Surface root", [0.2, 2, 0.2], [1.2, 0.1, 0], { ...solid, shape: "cylinder", parentId: "trunk", rollDeg: 90 }),
      part("crown", "tree", "Crown", [5, 3, 5], [0, 5, 0], { ...solid, shape: "mass", parentId: "trunk" }),
      part("wood-prop", "prop", "Distant forest", [20, 5, 4], [0, 2.5, -25], { ...solid, shape: "mass" }),
      part("wood-tree", "tree", "Distant forest", [20, 5, 4], [0, 2.5, 25], { ...solid, shape: "mass" }),
      part("rock", "prop", "Boulder", [1, 0.8, 1], [3, 0.4, 3], solid),
      part("cliff", "wall", "Rock cliff", [20, 8, 2], [0, 4, -28], solid),
    ]))).toEqual({
      ground: "architecture:ground", trunk: "nature:wood", root: "nature:wood", crown: "nature:foliage",
      "wood-prop": "nature:foliage", "wood-tree": "nature:foliage", rock: "nature:stone", cliff: "nature:stone",
    });
  });

  it("marks a house named after its hill as a wall with its real surface", () => {
    const house = part("house", "wall", "Upper hillside granary", [5, 6, 5], [0, 3, -20], { ...solid, materialIndex: 0 });
    const space = { setting: "exterior", parts: [ground, house, part("cliff", "wall", "Cliff face", [20, 8, 2], [0, 4, -28], solid)], surfaceMaterials: ["Ochre mud plaster"] };
    const colors = colorsFor(space.parts, { version: { space } });
    expect(idsOf(colors)).toMatchObject({ house: "architecture:wall", cliff: "nature:stone" });
    expect(semanticColorLegend(colors, seen([{ id: "house" }]))).toContain("Walls. Real surface: Upper hillside granary: Ochre mud plaster");
  });

  it("keeps saved object identities and gives every character a color of its own", () => {
    const rock = part("rock", "prop", "Boulder", [1, 0.8, 1], [3, 0.4, 3], solid);
    const characters = Array.from({ length: 14 }, (_, index) => ({ id: `c${String(index).padStart(2, "0")}`, name: `Person ${index}` }));
    const colors = colorsFor([ground, rock], {
      version: { propAssociations: { stone: ["rock"] } }, production: { characters, props: [{ id: "stone", name: "Stone" }] },
      actors: characters.map(({ id }) => ({ characterId: id })),
    });
    expect(colors.parts.rock).toMatchObject({ id: "prop:stone", label: "Stone" });
    const used = [...colors.actors, ...Object.values(colors.parts)];
    expect(new Set(used.map(marker => marker.color)).size).toBe(used.length);
    for (const marker of used) expect(marker.color).toMatch(/^#[0-9a-f]{6}$/);
  });

  it("names an unknown type instead of calling it a structure", () => {
    const colors = colorsFor([ground, part("cart", "vehicle", "Ox cart near gate", [2, 1.5, 3], [6, 0.75, 8], solid)]);
    expect(semanticColorLegend(colors, seen([{ id: "cart" }]))).toContain("dark olive (#7d7a2a): Other elements: Ox cart");
  });

  it("lists only what the frame shows, in the color it shows", () => {
    const colors = colorsFor([ground, part("tree", "tree", "Oak", [4, 5, 4], [0, 2.5, 0], { ...solid, shape: "canopy-tree" })]);
    const leaves = semanticColorLegend(colors, seen([{ id: "tree", wood: 3 }]), { "nature:foliage": "#00390f" });
    expect(leaves).toContain("green (#00390f): Foliage: tree crowns");
    expect(leaves).not.toMatch(/Tree wood|ground/);
    const stem = semanticColorLegend(colors, seen([{ id: "tree", wood: 200 }]));
    expect(stem).toContain("Tree wood: trunks");
    expect(stem).not.toContain("Foliage");
  });

  it("keeps cloth awnings apart from roofs", () => {
    const space = { setting: "exterior", surfaceMaterials: ["Clay tiles", "Striped cotton cloth"], parts: [ground,
      part("roof", "roof", "House roof", [5, 0.2, 5], [0, 4, 0], { ...solid, materialIndex: 0 }),
      part("awning", "roof", "Shop awning", [2, 0.05, 2], [4, 2.5, 0], solid),
      part("cover", "roof", "Stall cover", [2, 0.05, 2], [8, 2.5, 0], { ...solid, materialIndex: 1 })] };
    expect(idsOf(colorsFor(space.parts, { version: { space } }))).toMatchObject({ roof: "architecture:roof", awning: "architecture:awning", cover: "architecture:awning" });
  });
});
