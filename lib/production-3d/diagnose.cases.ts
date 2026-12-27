import type { Production, Scene } from "./model";
import { compileSpace } from "./space.js";

/**
 * Cases written, with their expected cause, before the diagnosis rules. Places, people and objects are new.
 * `bug` names a defect the test adds to the pipeline.
 */
export type Expected = { cause: "planning" | "legacy" | "unsupported" | "code" | "unknown"; route: "ai-repair" | "fill-data" | "report" | "defect-report"; code?: string };
export type Case = { name: string; production: Production; bug?: "raised" | "shifted" | "pose"; expected: Expected[] };

type PartSpec = [id: string, kind: string, position: number[], dimensions: number[], extra?: object];
const place = (id: string, setting: string, parts: PartSpec[]) => compileSpace({ setting, bounds: [24, 8, 24], parts: parts.map(([part, kind, position, dimensions, extra]) => ({ id: part, name: part, kind, shape: "box", position, dimensions, yawDeg: 0, ...extra })) }, id, id);

const workshop = place("workshop", "interior", [["floor", "ground", [0, -0.05, 0], [24, 0.1, 24]], ["rear-wall", "wall", [0, 2, -11], [24, 4, 0.3]],
  ["loading-platform", "platform", [4, 0.15, 0], [2, 0.3, 1]], ["sacks", "prop", [4, 0.8, 0], [1.9, 1, 0.9]], ["kiln", "prop", [-6, 1.5, -2], [6, 3, 6]], ["kiln-step", "platform", [-6, 0.1, -2], [0.8, 0.2, 0.8]],
  ["ramp", "platform", [0, 0.6, 5], [2, 0.2, 4], { pitchDeg: 18 }], ["low-board", "platform", [8, 0.05, 6], [2, 0.1, 1.5]]]);
const inn = place("inn", "interior", [["floor", "ground", [0, -0.05, 0], [24, 0.1, 24]], ["loft", "platform", [6, 3.1, 0], [10, 0.2, 14]], ["loft-post", "pillar", [4, 1.5, 3], [0.3, 3, 0.3]],
  ["counter", "prop", [-5, 0.55, 0], [3, 1.1, 0.7]], ["door-stone", "platform", [-2, 0.08, 8], [0.6, 0.16, 0.6]]]);
const pier = place("pier", "exterior", [["bank", "ground", [0, -0.05, 0], [24, 0.1, 24]], ["jetty", "platform", [0, 0.23, 6], [3, 0.46, 5]], ["stool", "seat", [-5, 0.2, 0], [0.4, 0.4, 0.4], { usable: "sit", frontDeg: 0 }],
  ["net-step", "platform", [5, 0.1, 0], [1.4, 0.2, 0.8]], ["nets", "prop", [5, 0.6, 0], [1.3, 0.8, 0.7]], ["mooring", "prop", [-4, 0.4, 7], [0.5, 0.8, 0.5]]]);

const people = [{ id: "p", name: "Porter" }, { id: "w", name: "Weaver" }];
const props = [{ id: "basket", name: "Basket", description: "", handheld: { shape: "vessel", size: 0.35, grip: "two-hands", color: "" } }];
const actor = (partId: string, placement: string, extra: object = {}) => ({ characterId: "p", partId, placement, pose: "stand", facingId: "", ...extra });
const shot = (id: string, extra: object = {}) => ({ id, action: "Waits.", unshown: [] as string[] | undefined, type: "wide", focusId: "p", shoulderId: "", yaw: 0, height: 0, distance: 1, fov: 0, master: false, ...extra });
const scene = (space: { id: string }, actors: object[], shots: object[] = [shot("1"), shot("2", { type: "medium" })]) => ({ id: "s", locationId: space.id, versionId: "v", action: "Waits.", dialogue: "", lighting: "", actors, shots }) as unknown as Scene;
const project = (space: { id: string }, item: Scene, versions: object[] = []) => ({ version: 2, script: "", extractedScript: "", characters: people, characterImages: {}, props,
  locations: [{ id: space.id, name: space.id, description: "", references: [], versions: [{ id: "v", references: [], space }, ...versions] }], scenes: [item] }) as unknown as Production;
const basket = { held: { propId: "basket", hold: "carry" }, freeHands: "both" };
const later = structuredClone(inn);
later.parts.push({ ...later.parts.find((part: { id: string }) => part.id === "counter"), id: "hearth", name: "hearth", position: [-8, 0.5, -6] });

const AI: Expected = { cause: "planning", route: "ai-repair" }, NONE: Expected = { cause: "unknown", route: "report" }, NO: Expected = { cause: "unsupported", route: "report" }, BUG: Expected = { cause: "code", route: "defect-report" };

export const CASES: Case[] = [
  { name: "sitting on a seat where there is only a wall", production: project(workshop, scene(workshop, [actor("rear-wall", "in-front", { pose: "sit-seat" })])), expected: [AI] },
  { name: "sitting on a board 10 cm high", production: project(workshop, scene(workshop, [actor("low-board", "on", { pose: "sit-seat" })])), expected: [AI] },
  { name: "standing on a platform full of sacks", production: project(workshop, scene(workshop, [actor("loading-platform", "on")])), expected: [AI] },
  { name: "folded legs on a stool", production: project(pier, scene(pier, [actor("stool", "on", { pose: "sit-cross-legged" })])), expected: [AI] },
  { name: "two people on a stone for one", production: project(inn, scene(inn, [actor("door-stone", "on"), actor("door-stone", "on", { characterId: "w" })])), expected: [AI] },
  { name: "a full platform chosen by a person", production: project(workshop, scene(workshop, [actor("loading-platform", "on", { edited: ["partId", "placement"] })])), expected: [{ cause: "planning", route: "report" }] },
  { name: "one character planned twice", production: project(inn, scene(inn, [actor("counter", "in-front"), actor("floor", "on")])), expected: [{ cause: "planning", route: "report", code: "repeated-character" }] },

  { name: "a walk past a taken step without its travel record", production: project(pier, scene(pier, [actor("net-step", "on", { pose: "walk" })])), expected: [{ cause: "legacy", route: "fill-data" }] },
  { name: "a project saved before unshown actions existed", production: project(workshop, scene(workshop, [actor("floor", "on", basket)], [shot("1", { unshown: undefined }), shot("2", { unshown: undefined })])), expected: [{ cause: "legacy", route: "report" }] },
  { name: "a part that only another version of the place has", production: project(inn, scene(inn, [actor("hearth", "in-front")]), [{ id: "v2", references: [], space: later }]), expected: [{ cause: "legacy", route: "report", code: "missing-part" }] },

  { name: "sitting on the edge of a jetty", production: project(pier, scene(pier, [actor("jetty", "on", { pose: "sit-seat" })])), expected: [NO] },
  { name: "standing on a ramp", production: project(workshop, scene(workshop, [actor("ramp", "on")])), expected: [NO] },
  { name: "a pose without a figure", production: project(inn, scene(inn, [actor("counter", "in-front", { pose: "climb" })])), expected: [NO] },

  { name: "a walk to a step inside a kiln, without a travel record", production: project(workshop, scene(workshop, [actor("kiln-step", "on", { pose: "walk" })])), expected: [NONE] },
  { name: "a saved position away from the planned part", production: project(pier, scene(pier, [actor("mooring", "left", { mark: [8, -8] })])), expected: [NONE] },
  { name: "one reworded action", production: project(workshop, scene(workshop, [actor("floor", "on", basket)], [shot("1"), shot("2", { type: "medium", unshown: undefined })])), expected: [{ ...NONE, code: "hands-unchecked" }] },
  { name: "a gesture with full hands", production: project(workshop, scene(workshop, [actor("floor", "on", basket)], [shot("1", { unshown: ["Porter waves"] })])), expected: [{ ...NONE, code: "hands-busy" }] },
  { name: "a part no version has", production: project(inn, scene(inn, [actor("cellar", "on")])), expected: [{ ...NONE, code: "missing-part" }] },

  { name: "a pipeline that lifts someone to the loft without a message", production: project(inn, scene(inn, [actor("loft-post", "left")])), bug: "raised", expected: [BUG] },
  { name: "a pipeline that leaves a free, supported place", production: project(pier, scene(pier, [actor("mooring", "left")])), bug: "shifted", expected: [BUG] },
  { name: "a pipeline that draws another pose without a message", production: project(inn, scene(inn, [actor("counter", "in-front", { pose: "kneel" })])), bug: "pose", expected: [BUG] },
  { name: "a planning error next to a pipeline defect", production: project(workshop, scene(workshop, [actor("rear-wall", "in-front", { pose: "sit-seat" }), actor("low-board", "in-front", { characterId: "w", pose: "kneel" })])), bug: "pose", expected: [BUG, { cause: "planning", route: "report" }] },

  { name: "a clean scene under a loft", production: project(inn, scene(inn, [actor("loft-post", "left"), actor("counter", "in-front", { characterId: "w", facingId: "p" })])), expected: [] },
  { name: "a clean scene on a jetty", production: project(pier, scene(pier, [actor("jetty", "on"), actor("stool", "on", { characterId: "w", pose: "sit-seat" })])), expected: [] },
];
