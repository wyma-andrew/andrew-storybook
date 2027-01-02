import { describe, expect, it } from "vitest";
import { compileSpace } from "./space.js";
import { shotAttachments, shotPrompt } from "./prompts.js";
import { semanticColorLegend, semanticColorsForShot } from "./semantic-colors";

const part = (id, kind, name, extra = {}) => ({ id, kind, name, shape: "box", position: [0, 0.5, 0], yawDeg: 0, dimensions: [1, 1, 1], ...extra });
const ground = part("ground", "ground", "Floor", { position: [0, -0.05, 0], dimensions: [12, 0.1, 12] });
const wild = [ground, part("tree", "tree", "Oak", { shape: "canopy-tree", dimensions: [3, 4, 3] }), part("bush", "tree", "Shrub", { shape: "mass" }), part("rock", "prop", "Boulder")];
const wall = part("wall", "wall", "Ruined wall"), cliff = part("cliff", "wall", "Cliff face");
const hall = [ground, part("pillar", "pillar", "Post"), part("beam", "beam", "Ridge beam"), part("roof", "roof", "Roof")];

function flow({ parts, setting = "exterior", visible = parts.map(item => item.id), actors = [] }) {
  const space = compileSpace({ bounds: [12, 6, 12], setting, parts }, "place", "Place");
  const objects = visible.map(id => ({ id, screen: "centre", region: "centre", pixels: 200, cropped: false, edges: [], partial: false, faces: { top: 50, side: 50 } }));
  const observation = { objects, actors, keyLight: "Daylight", spatialRelationships: [] };
  const version = { id: "v", space, references: [], material: { path: "m.jpg", direction: "" } };
  const scene = { actors: actors.map(({ name }) => ({ characterId: name })) };
  const attachments = shotAttachments({ version, scene, shot: {}, characters: [], characterImages: {}, observation, blockingFilename: "f.png" });
  const colors = semanticColorsForShot({ characters: [], props: [], locations: [{ id: "place", versions: [version] }] }, version, scene);
  const prompt = shotPrompt({ shot: { action: "Wait" }, space, observation, attachments, colorLegend: semanticColorLegend(colors, observation) });
  return { prompt, setting: prompt.match(/^Setting: (.*)$/m)[1], material: attachments.find(item => item.role === "material").instruction };
}

describe("context-aware Flow instructions", () => {
  it("describes a natural location without architectural instructions", () => {
    const { prompt, setting, material } = flow({ parts: wild });
    expect(setting).toBe("natural outdoor environment with trees, shrubs, rocks. This view contains no built structures; do not add any.");
    expect(material).toContain("natural surfaces");
    expect(prompt).not.toMatch(/architectur|stair|Main floor|platform heights/i);
    expect(prompt).toContain("Natural ground");
  });

  it("keeps a real structure in nature and ignores one outside the frame", () => {
    const parts = [...wild, wall];
    expect(flow({ parts }).setting).toContain("The only built structures in view are: Ruined wall (centre).");
    expect(flow({ parts }).material).toContain("and of the listed built structures");
    expect(flow({ parts, visible: ["ground", "tree"] }).setting).toContain("no built structures");
    expect(flow({ parts: [...wild, cliff] }).setting).toMatch(/hills\. This view contains no built structures/);
  });

  it("lists a building named after the hill it stands on", () => {
    expect(flow({ parts: [...wild, part("house", "wall", "Hillside villa")] }).setting).toContain("The only built structures in view are: Hillside villa (centre).");
  });

  it("uses architectural instructions for built places, by what the shot shows", () => {
    for (const setting of ["interior", "exterior"]) {
      const shot = flow({ parts: hall, setting });
      expect(shot.setting).toBe(`${setting} location; keep every visible structure (pillar, beam, roof) where the 3D blocking frame shows it and add no others.`);
      expect(shot.material).toContain("architectural surfaces:");
    }
    expect(flow({ parts: [...hall, ...wild.slice(1, 2)], visible: ["ground", "tree"] }).setting).toContain("natural outdoor environment with trees");
    expect(flow({ parts: hall, setting: "interior", visible: ["ground"] }).setting).toBe("interior location; keep the visible surfaces as the 3D blocking frame shows them and add no structures.");
  });

  it("assigns all character geometry to its person, also when heavily cropped", () => {
    const actor = (name, cropped) => ({ name, pose: "stand", view: "back to the camera", inFrame: true, cropped, region: "screen-right", screen: "right third", edges: cropped ? ["right"] : [], bodyParts: [{ name: "torso", pixels: 400 }] });
    const { prompt } = flow({ parts: wild, actors: [actor("Ana", true), actor("Ben", false)] });
    expect(prompt).toContain("every body, head and limb shape of Ana, Ben is only a stand-in for that human");
    expect(prompt).toMatch(/turn it into a pillar, pedestal, post, wall, tree, rock/);
    expect(prompt).toMatch(/Ana: visible torso at screen-right.*belong to this one human character\. Where the frame cuts the body/);
    expect(prompt).toMatch(/Ben: visible torso at screen-right belong to this one human character\.$/m);
    expect(flow({ parts: wild }).prompt).not.toContain("Character geometry");
  });
});
