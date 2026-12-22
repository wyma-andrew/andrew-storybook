import { CHARACTER_SCHEMA, characterExtractionInstructions, mergeExtractedCharacters, type CharacterAsset } from "./3d-blocking-planner.ts";
import type { BlockingProjectState, PalaceDirectorBeat } from "./3d-blocking-project";

export type StudioLocationSupport = "audience-chamber" | "unsupported";
export type StudioLocation = {
  id: string;
  name: string;
  description: string;
  scene: string;
  support: StudioLocationSupport;
  supportReason: string;
  seatedCharacterId: string;
  standingCharacterId: string;
  locationSpec?: NonNullable<BlockingProjectState["locationSpec"]>;
  directorPlan?: PalaceDirectorBeat[];
};
export type StudioKeyObject = { id: string; name: string; description: string; locationId: string };
export type StudioState = { version: 1; locations: StudioLocation[]; keyObjects: StudioKeyObject[] };

export const STUDIO_LOCATION_LIMIT = 12;
export const STUDIO_KEY_OBJECT_LIMIT = 20;
export const STUDIO_TEXT_LIMIT = 1000;

const text = { type: "string" };
export const SCRIPT_ASSET_SCHEMA = {
  type: "object", additionalProperties: false, required: ["characters", "locations", "keyObjects"],
  properties: {
    characters: CHARACTER_SCHEMA.properties.characters,
    locations: { type: "array", maxItems: STUDIO_LOCATION_LIMIT, items: {
      type: "object", additionalProperties: false,
      required: ["existingId", "name", "description", "scene", "support", "supportReason", "seatedCharacterName", "standingCharacterName"],
      properties: {
        existingId: text, name: text, description: text, scene: text,
        support: { type: "string", enum: ["audience-chamber", "unsupported"] },
        supportReason: text, seatedCharacterName: text, standingCharacterName: text
      }
    } },
    keyObjects: { type: "array", maxItems: STUDIO_KEY_OBJECT_LIMIT, items: {
      type: "object", additionalProperties: false,
      required: ["existingId", "name", "description", "locationName"],
      properties: { existingId: text, name: text, description: text, locationName: text }
    } }
  }
};

export function scriptAssetInstructions(script: string, characters: CharacterAsset[], studio: Pick<StudioState, "locations" | "keyObjects">) {
  const locations = studio.locations.map(({ id, name, description, support }) => ({ id, name, description, support }));
  const keyObjects = studio.keyObjects.map(({ id, name, description }) => ({ id, name, description }));
  return `${characterExtractionInstructions(script, characters)}

Also extract every distinct physical location where the narrative takes place, and the story-significant key objects. Do not invent locations or objects that the script does not describe or clearly imply.
For each location: keep the script's name; description covers architecture, surfaces and period setting only, without characters; scene is a concise summary (at most 600 characters) of what happens there, using the exact character names.
Classify support. Use "audience-chamber" only for an indoor royal audience chamber or throne hall where exactly one character sits on a single throne on a raised dais while one other character stands on the open floor in conversation. Every other location is "unsupported": forests, monasteries, streets, rivers, houses, open courtyards, scenes with more than two active characters, or a throne hall without that seated/standing dialogue. Never classify a location as supported because it resembles a supported one. supportReason explains the classification in one sentence.
For "audience-chamber" set seatedCharacterName and standingCharacterName to exact extracted character names; otherwise return empty strings.
For each key object, describe its physical design and materials and give the exact locationName where it appears, or an empty string.
When a location or object matches a prior entry, return its exact existingId; otherwise return an empty existingId.
Prior locations: ${JSON.stringify(locations)}
Prior key objects: ${JSON.stringify(keyObjects)}`;
}

const clean = (value: unknown, limit = STUDIO_TEXT_LIMIT) => typeof value === "string" && value.trim() && value.length <= limit ? value.trim() : null;
const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

type RawLocation = { existingId?: unknown; name?: unknown; description?: unknown; scene?: unknown; support?: unknown; supportReason?: unknown; seatedCharacterName?: unknown; standingCharacterName?: unknown };
type RawKeyObject = { existingId?: unknown; name?: unknown; description?: unknown; locationName?: unknown };

export function mergeScriptAssets(output: unknown, previousCharacters: CharacterAsset[], previous: StudioState | undefined) {
  const result = output && typeof output === "object" ? output as { characters?: unknown; locations?: unknown; keyObjects?: unknown } : null;
  if (!result || !Array.isArray(result.locations) || result.locations.length > STUDIO_LOCATION_LIMIT ||
    !Array.isArray(result.keyObjects) || result.keyObjects.length > STUDIO_KEY_OBJECT_LIMIT) throw Error("Invalid script asset extraction.");
  const characters = mergeExtractedCharacters({ characters: result.characters }, previousCharacters);
  const characterId = (name: unknown) => typeof name === "string" && name.trim() ? characters.find((item) => sameName(item.name, name))?.id ?? "" : "";
  const known = (id: string) => characters.some((item) => item.id === id);
  const prior = previous?.locations ?? [];
  const used = new Set<string>();
  const locations: StudioLocation[] = (result.locations as RawLocation[]).map((item) => {
    const name = clean(item?.name, 120), description = clean(item?.description), scene = clean(item?.scene), supportReason = clean(item?.supportReason, 400);
    if (!name || !description || !scene || !supportReason || (item.support !== "audience-chamber" && item.support !== "unsupported")) throw Error("Invalid extracted location.");
    const existing = prior.find((location) => location.id === item.existingId) ?? prior.find((location) => sameName(location.name, name));
    if (existing && used.has(existing.id)) throw Error("Duplicate extracted location.");
    let seatedCharacterId = item.support === "audience-chamber" ? characterId(item.seatedCharacterName) : "";
    let standingCharacterId = item.support === "audience-chamber" ? characterId(item.standingCharacterName) : "";
    if (seatedCharacterId && seatedCharacterId === standingCharacterId) standingCharacterId = "";
    const location: StudioLocation = { id: existing?.id ?? crypto.randomUUID(), name, description, scene, support: item.support, supportReason, seatedCharacterId, standingCharacterId };
    if (existing?.locationSpec) {
      location.support = "audience-chamber";
      location.locationSpec = existing.locationSpec;
      if (existing.directorPlan && known(existing.seatedCharacterId) && known(existing.standingCharacterId)) {
        location.directorPlan = existing.directorPlan;
        seatedCharacterId = existing.seatedCharacterId;
        standingCharacterId = existing.standingCharacterId;
      }
      location.seatedCharacterId = seatedCharacterId || (known(existing.seatedCharacterId) ? existing.seatedCharacterId : "");
      location.standingCharacterId = standingCharacterId || (known(existing.standingCharacterId) && existing.standingCharacterId !== location.seatedCharacterId ? existing.standingCharacterId : "");
    }
    used.add(location.id);
    return location;
  });
  for (const location of prior) {
    if (!location.locationSpec || used.has(location.id)) continue;
    const roles = known(location.seatedCharacterId) && known(location.standingCharacterId);
    const { directorPlan, ...rest } = location;
    locations.push({ ...rest, seatedCharacterId: known(location.seatedCharacterId) ? location.seatedCharacterId : "",
      standingCharacterId: known(location.standingCharacterId) ? location.standingCharacterId : "",
      ...(roles && directorPlan ? { directorPlan } : {}) });
  }
  const priorObjects = previous?.keyObjects ?? [];
  const usedObjects = new Set<string>();
  const keyObjects: StudioKeyObject[] = (result.keyObjects as RawKeyObject[]).map((item) => {
    const name = clean(item?.name, 120), description = clean(item?.description);
    if (!name || !description || typeof item.locationName !== "string") throw Error("Invalid extracted key object.");
    const existing = priorObjects.find((object) => object.id === item.existingId) ?? priorObjects.find((object) => sameName(object.name, name));
    const id = existing && !usedObjects.has(existing.id) ? existing.id : crypto.randomUUID();
    usedObjects.add(id);
    const locationName = item.locationName;
    return { id, name, description, locationId: locationName.trim() ? locations.find((location) => sameName(location.name, locationName))?.id ?? "" : "" };
  });
  return { characters, studio: { version: 1 as const, locations, keyObjects } };
}
