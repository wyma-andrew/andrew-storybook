import type { BlockingProjectState } from "../3d-blocking-project.ts";
import type { CharacterAsset } from "../3d-blocking-planner.ts";
import { AUTO, CAMERA_HEIGHTS, CAMERA_RULES, CAMERA_SIDES, cameraIntent, FRAMINGS, SHOT_TYPES } from "./camera-rules.js";
import { compileSpace, locationLighting } from "./space.js";
import { activeVersion, associateProps } from "./prop-associations.ts";
import { GRIPS, HELD_SHAPES, HOLDS } from "./pose-contacts.js";
import { cleanUnshown, continueStaging, sameWording, validLighting } from "./continuity.js";
import { objectDesign } from "./prompts.js";

export type Space = ReturnType<typeof compileSpace>;
export type ImageRef = { path: string; direction: string };
/** `approved` means the image is in use. The name is kept for saved projects. */
export type KeyObjectReference = { image: ImageRef; approved: boolean };
export type PropAsset = { id?: string; name: string; description: string; source?: "location"; associationWarning?: string; handheld?: Handheld; handheldSource?: "ai" | "manual"; reference?: KeyObjectReference };
export type DesignGroup = { name: string; description: string; rootIds: string[]; aliases?: string[] };
export type Version = { id: string; space: Space; references: ImageRef[]; material?: ImageRef; keyObjects?: Record<string, KeyObjectReference>; designGroups?: DesignGroup[]; propAssociations?: Record<string, string[]>; associationWarnings?: string[] };
export type Location = { id: string; name: string; description: string; references: ImageRef[]; versions: Version[]; activeVersionId?: string; candidate?: Version };
export type Handheld = { shape: "vessel" | "flat" | "rod" | "small"; size: number; grip: "two-hands" | "one-hand"; color: string };
/** `spot` is where a resting prop lies: x, z, yaw in radians, and the height when another storey is above it. */
export type HeldProp = { propId: string; hold: string; spot?: [number, number, number, number?] };
/** `planned` on an actor or a scene is what the director asked for where the scene uses something else. */
export type Actor = { characterId: string; partId: string; pose: string; facingId: string; placement: string; held?: HeldProp; freeHands?: string; mark?: [number, number]; travel?: { from?: [number, number] }; edited?: string[]; planned?: Pick<Actor, "partId" | "placement"> };
/** Problems a person accepted. `basis` tells whether the shot is still the one they looked at. */
export type AcceptedShot = { basis: string; issues: string[] };
/** Where a character stands in one shot only, instead of where the scene puts them. */
export type ShotStaging = Record<string, Pick<Actor, "partId" | "placement" | "pose">>;
/** How the director wants the shot to look. A part left out is up to the code. */
export type CameraIntent = { side?: string; height?: string; framing?: string; foregroundId?: string; concealedIds?: string[] };
/** `requiredIds` are the characters who must be seen, whatever the type and focus. Without it the shot's structure decides. */
export type Shot = { id: string; action: string; unshown?: string[]; type: string; focusId: string; shoulderId: string; requiredIds?: string[]; camera?: CameraIntent; yaw: number; height: number; distance: number; fov: number; master: boolean; result?: ImageRef; view?: string; edited?: string[]; cameraRules?: number; staging?: ShotStaging; accepted?: AcceptedShot };
export type Scene = { id: string; locationId: string; versionId: string; action: string; dialogue: string; lighting: string; actors: Actor[]; shots: Shot[]; planned?: { actors?: Actor[]; lighting?: string } };
export const PRODUCTION_STEPS = ["Script", "Assets", "Locations", "Storyboard"] as const;
export type ProductionStep = typeof PRODUCTION_STEPS[number];
export type ProductionWorkspace = { step: ProductionStep; shotId?: string; previewTab?: "blocking" | "final" };
export type Production = { version: 2; workspace?: ProductionWorkspace; script: string; characters: CharacterAsset[]; characterImages: Record<string, ImageRef>; locations: Location[]; props: PropAsset[]; scenes: Scene[]; extractedScript: string };

export function productionFrom(state: BlockingProjectState): Production {
  return associateProps(state.production ?? {
    version: 2, script: state.script, characters: state.characters, characterImages: {},
    locations: (state.studio?.locations ?? []).map(({ id, name, description }) => ({ id, name, description, references: [], versions: [] })),
    props: (state.studio?.keyObjects ?? []).map(({ id, name, description }) => ({ id, name, description })),
    scenes: [], extractedScript: "",
  });
}

export function workspaceFrom(production: Production): ProductionWorkspace {
  return production.workspace ?? { step: production.scenes.length ? "Storyboard" : production.locations.some((location) => location.candidate || location.versions.length) ? "Locations" : production.locations.length || production.characters.length ? "Assets" : "Script" };
}

export { SHOT_TYPES };
export const POSES = ["stand", "sit-seat", "sit-floor", "kneel", "walk", "lie", "sit-cross-legged"];
export const textSchema = { type: "string" };
const englishSchema = { type: "string", description: "Written in English, whatever language the narrative uses." };
export const PACING_RULE = "Plan the entire narrative in chronological order. First read all of it and judge what the story turns on: its decisive actions, choices, emotional changes and words, and which parts only lead from one to the next. Let that judgement guide both the scenes and the shots. A scene is one continuous stretch in one place and time with one staging. It may hold several actions, lines and reactions while everyone's position, pose, facing and holding can stay the same. Start a new scene when the place or time changes, or when the story needs a change of position, pose, facing or holding to be seen; never merge such a change away. A new action, line or reaction alone is not a reason. When a scene has several lines, keep them all in dialogue, in order, one per line. Give each scene the shots its moments need, and always at least one. Every shot must add something its neighbors do not: an action, a reaction, an emotion, a relationship, a place, information, or a deliberate pause. The same moment from another angle or distance is not enough by itself. The same shot type and focus in the same staging gives the same picture, so return to it only on purpose. Give decisive moments the room to land, such as what leads to them, the act itself and what it changes in someone. Keep routine actions and passages brief but clear: the viewer must still follow who goes where and what changes. There is no target number of scenes or shots and no fixed pattern of shot types. Never leave out an event or a line of the narrative.";
export const LANGUAGE_RULE = "Write scene actions, shot actions, unshown and lighting in English. Write dialogue in the original language and script of the narrative; never translate it.";
export const UNSHOWN_RULE = "The blocking frame shows only each character's pose, position and facing, and a prop that is carried, offered or at rest. For each shot, list in unshown every physical part of its action that this cannot show, such as a gesture, bowing, drinking, contact between people, receiving or putting down an object, or an object tilting or changing. Name the character and describe one part per entry. Ignore facial expression, speech and mood. Use an empty list only when the frame shows the whole action. Keep the action itself as the narrative needs it.";
export const REQUIRED_RULE = "For each shot, list in requiredIds the exact ID of every character the viewer must see for the shot to say what it is there for. Decide it from the moment itself, not from the shot type or focusId: focusId is whom or what the shot is mainly about, and requiredIds is everyone who has to be visible in it. When the meaning lies between people, such as an exchange, an act one does to another, or a response that must be seen together with its cause, list each of them. Speaking, being present or being named in the action is not enough by itself. Leave out anyone who may stay out of the frame, and anyone who is only heard or deliberately unseen. List only actors of the scene. The character in focusId is not included by itself, so list them too unless the shot means to keep them unseen. Use an empty list when nobody has to be seen, such as in a shot of a place or an object. When a moment needs someone who is not among the scene's actors, add that actor to the scene.";
export const CAMERA_RULE = "For each shot, camera is yours to say how the picture should look. Every part of it is a free choice: use auto, or an empty value, for whatever you do not mind, and the code then chooses a clear ordinary view. side is where the camera stands in relation to the person in focusId: front, three-quarter, profile or behind. height is low (looking up), eye-level, high (looking down) or overhead. framing is how much of the subject in focusId fills the picture, whatever the shot type: in-place (small in the place), whole, knees-up, waist-up, chest-up, face, hands or feet; it may cut off the rest on purpose. For a prop held or at rest, whole fills the picture with the prop alone, and the other values show its holder with it. For a part of the location, only in-place and whole apply. With a framing, the subject has that size and everyone else in requiredIds only has to be visible, so they can stand smaller or larger behind or in front. foregroundId is a character or part, such as a tree, a doorway or a shoulder, to have in front of the subject at the edge of the picture. concealedIds lists characters you want partly hidden or cut off; nobody tries to clear the view of them. The code finds a camera that does this in the 3D place, and a wish it cannot meet is shown to a person instead of being dropped. Do not repeat camera wishes in action or unshown.";
const object = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
const array = (items: object) => ({ type: "array", items });
const filled = (items: object) => ({ ...array(items), minItems: 1 });

export function assetSchema(characters: object) {
  return object({ characters, locations: array(object({ existingId: textSchema, name: textSchema, description: textSchema })), props: array(object({ existingId: textSchema, name: textSchema, description: textSchema,
    handheld: object({ shape: { type: "string", enum: ["none", ...Object.keys(HELD_SHAPES)] }, size: { type: "number" }, grip: { type: "string", enum: GRIPS }, color: textSchema }) })) });
}

export const sceneSchema = object({ scenes: filled(object({
  locationId: textSchema, action: englishSchema, dialogue: { type: "string", description: "In the original language and script of the narrative, never translated. Empty when absent." }, lighting: englishSchema, lightingChanges: { type: "boolean" },
  actors: array(object({ characterId: textSchema, partId: textSchema, pose: { type: "string", enum: POSES }, facingId: textSchema, placement: { type: "string", enum: ["on", "in-front", "left", "right", "behind"] },
    movement: { type: "string", enum: ["stay", "move"] }, freeHands: { type: "string", enum: ["none", "one", "both"] },
    held: object({ propId: textSchema, hold: { type: "string", enum: HOLDS } }) })),
  shots: filled(object({ action: englishSchema, type: { type: "string", enum: SHOT_TYPES }, focusId: textSchema, shoulderId: textSchema, requiredIds: array(textSchema), unshown: array(englishSchema),
    camera: object({ side: { type: "string", enum: [AUTO, ...CAMERA_SIDES] }, height: { type: "string", enum: [AUTO, ...CAMERA_HEIGHTS] }, framing: { type: "string", enum: [AUTO, ...FRAMINGS] }, foregroundId: textSchema, concealedIds: array(textSchema) }) })),
})) });

export const LOCATION_RULE = "For each location, appearance, objects, lighting and parts come from its approved 3D version and decide how the place and its objects look. scriptDescription is earlier wording from the script: use it only for purpose and story context. Where the two differ in structure, openness, materials or object design, follow the approved version, and do not repeat the script's version of it in any action.";
export const HANDS_RULE = "Plan each action together with the prop the actor holds. While the prop is held, perform the narrative's action in a way its grip allows, unless the narrative itself names a gesture that needs those hands. When the narrative puts the prop down or leaves it behind, set hold to rest from that moment. Do the same just before an action that needs more free hands than the grip leaves, when the narrative does not say the prop stays in hand and setting it down beside the actor is natural there. A prop at rest occupies no hand, stays visible where it was put down and does not follow the actor. The frame shows only the result, so word putting the prop down as already done: it rests beside the actor and the hands have left it. Never describe lowering, placing or releasing it. Keep held with rest on that actor in every later scene there until someone picks it up, then return to carry or offer, worded as already in hand. When the narrative hands the prop over, end held for the giver from that moment. Start a new scene when hold changes within one. Otherwise keep it; never drop, duplicate or pass on a prop to make an action fit. Set freeHands to the number of empty hands the actor's actions in this scene need (none, one or both), even when that still conflicts with the held prop, and list that gesture in unshown for every shot that shows it.";

export function planContext(production: Production) {
  const inUse = new Set(production.locations.flatMap((location) => Object.keys(activeVersion(location)?.propAssociations ?? {})));
  return {
    characters: production.characters.map(({ id, name }) => ({ id, name })),
    locations: production.locations.map((location) => {
      const version = activeVersion(location), space = version?.space;
      return { id: location.id, name: location.name, scriptDescription: location.description, appearance: space?.appearanceSummary ?? "", lighting: space ? locationLighting(space) : "",
        objects: Object.entries(version?.propAssociations ?? {}).map(([propId, rootIds]) => ({ propId, partIds: rootIds, design: objectDesign(version!, rootIds) })),
        parts: space?.parts.map(({ id, name, kind, usable }) => ({ id, name, kind, usable })) ?? [] };
    }),
    // Objects found only in an earlier version's image no longer describe the place.
    props: production.props.filter((prop) => prop.source !== "location" || inUse.has(prop.id!)).map(({ id, name, description, handheld, source }) => ({ id, name,
      ...(!inUse.has(id!) ? { description } : source === "location" ? {} : { scriptDescription: description }), ...(handheld ? { handheld } : {}) })),
  };
}

type PlannedActor = Actor & { movement?: string };
type PlannedScene = Omit<Scene, "actors"> & { lightingChanges?: boolean; actors: PlannedActor[] };

function requireWholePlan(scenes: PlannedScene[] | undefined, production: Production): asserts scenes is PlannedScene[] {
  if (!Array.isArray(scenes) || !scenes.length) throw Error("The AI plan is incomplete: it has no scenes.");
  const incomplete = (lacks: (scene: PlannedScene) => boolean, what: string) => {
    const numbers = scenes.flatMap((scene, index) => lacks(scene) ? [index + 1] : []);
    if (!numbers.length) return;
    const list = numbers.length === 1 ? `scene ${numbers[0]}` : `scenes ${numbers.slice(0, -1).join(", ")} and ${numbers.at(-1)}`;
    throw Error(`The AI plan is incomplete: ${list} of ${scenes.length} ${numbers.length === 1 ? "has" : "have"} no ${what}.`);
  };
  incomplete((scene) => !Array.isArray(scene?.shots) || !scene.shots.length, "shots");
  incomplete((scene) => !Array.isArray(scene.actors), "list of characters");
  scenes.forEach((scene, index) => {
    const location = production.locations.find((item) => item.id === scene.locationId);
    if (!location) throw Error(`Scene ${index + 1} of the AI plan uses a location that is not in this project.`);
    if (!activeVersion(location)) throw Error(`Scene ${index + 1} takes place in ${location.name}, which has no 3D version yet.`);
  });
}

export function mergeScenes(raw: unknown, production: Production): Scene[] {
  const scenes = (raw as { scenes?: PlannedScene[] })?.scenes;
  requireWholePlan(scenes, production);
  const established = new Map<string, string>();
  let placed: Parameters<typeof continueStaging>[3] = new Map();
  let previousLocation = "";
  const done: Scene[] = [];
  for (const scene of scenes) {
    const location = production.locations.find((item) => item.id === scene.locationId)!, version = activeVersion(location)!;
    if (location.id !== previousLocation) placed = new Map();
    previousLocation = location.id;
    const known = (actor: Actor) => production.characters.some((character) => character.id === actor.characterId);
    const planned = scene.actors.filter(known), strangers = scene.actors.filter((actor) => !known(actor));
    const actorFrom = ({ characterId, partId, pose, facingId, placement, held, freeHands }: Actor): Actor => ({ characterId, partId, pose, facingId, placement,
      ...(held?.propId ? { held: { propId: held.propId, hold: String(held.hold) } } : {}),
      ...(freeHands === "one" || freeHands === "both" ? { freeHands } : {}) });
    const settled = established.get(location.id);
    const lighting = validLighting(scene.lighting) && (scene.lightingChanges !== false || settled === undefined) ? String(scene.lighting) : settled ?? "";
    established.set(location.id, lighting);
    const kept = { ...(strangers.length ? { actors: strangers.map(actorFrom) } : {}), ...(validLighting(scene.lighting) && !sameWording(scene.lighting, lighting) ? { lighting: scene.lighting } : {}) };
    const merged: Scene = { id: crypto.randomUUID(), locationId: location.id, versionId: version.id,
      action: String(scene.action), dialogue: String(scene.dialogue ?? ""), lighting,
      ...(Object.keys(kept).length ? { planned: kept } : {}),
      actors: planned.map(actorFrom),
      shots: scene.shots.map((shot) => ({ id: crypto.randomUUID(), action: String(shot.action), ...(Array.isArray(shot.unshown) ? { unshown: cleanUnshown(shot.unshown) } : {}), type: String(shot.type), focusId: shot.focusId, shoulderId: shot.shoulderId, ...(Array.isArray(shot.requiredIds) ? { requiredIds: [...new Set(shot.requiredIds.map(String))] } : {}), ...(cameraIntent(shot.camera) ? { camera: cameraIntent(shot.camera) } : {}), yaw: 0, height: 0, distance: 1, fov: 0, master: false, cameraRules: CAMERA_RULES })) };
    const movement = Object.fromEntries(planned.map((actor) => [actor.characterId, actor.movement]));
    merged.actors = continueStaging(version.space, merged, movement, placed, production.characters, production.props, done);
    done.push(merged);
  }
  return done;
}

export type FlowAttachment = {
  role: "blocking" | "character" | "material" | "key-object" | "master";
  label: string;
  filename: string;
  description: string;
  /** What the image looks like, from saved data only. */
  visual: string;
  instruction: string;
  image?: ImageRef;
};
