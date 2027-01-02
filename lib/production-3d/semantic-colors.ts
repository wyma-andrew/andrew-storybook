import type { Production, Scene, Version } from "./model";
import { drawnParts } from "./backdrop.js";
import { partMaterial, partSurface, surfaceText } from "./design-sheet.js";
import { isNaturalLocation } from "./environment.js";
import { naturalCategory, naturalRole, naturalSurface } from "./natural-geometry.js";
import { withoutPlace } from "./part-names.js";
import { containsXZ, partTop } from "./space.js";
import { keyObjectParts } from "./prompts.js";
import { objectDesignGroups } from "./prop-associations";
import { cameraLabel, visibleObject } from "./visibility.js";

export type SemanticMarker = { id: string; label: string; color: string; colorName: string; shadeElevation?: boolean; member?: string; surface?: { name: string; material: string } };
export type SemanticColors = { actors: SemanticMarker[]; parts: Record<string, SemanticMarker>; wood?: SemanticMarker; held?: (SemanticMarker | undefined)[] };

const PALETTE = [
  ["red", "#ef4545"], ["blue", "#335cff"], ["purple", "#b34df0"],
  ["cyan", "#22d3ee"], ["orange", "#ff8a24"], ["yellow", "#f4dc35"],
  ["pink", "#ff78b9"], ["teal", "#079f95"], ["lime", "#a5da36"],
  ["indigo", "#5044a8"], ["coral", "#ff8470"], ["light blue", "#81b9ff"],
] as const;
const ARCHITECTURE_MARKERS = {
  ground: { label: "Main floor", color: "#e0d5bf", colorName: "warm ivory", shadeElevation: true },
  platform: { label: "Raised platforms", color: "#7996aa", colorName: "slate blue-grey", shadeElevation: true },
  stairs: { label: "Stairs and steps", color: "#9d7246", colorName: "brown", shadeElevation: true },
  corridor: { label: "Corridors and galleries", color: "#86ac9c", colorName: "sage green-grey", shadeElevation: true },
  path: { label: "Paths, roads and separate ground areas", color: "#c79a63", colorName: "tan", shadeElevation: true },
  barrier: { label: "Water or ground that people cannot walk on", color: "#1f3f66", colorName: "navy" },
  wall: { label: "Walls", color: "#bcbcbc", colorName: "light grey" },
  pillar: { label: "Pillars and bases", color: "#525d69", colorName: "charcoal blue-grey" },
  railing: { label: "Railings", color: "#ba8e9b", colorName: "dusty rose" },
  roof: { label: "Roof", color: "#b5563c", colorName: "terracotta" },
  awning: { label: "Awnings of cloth", color: "#cfae4a", colorName: "straw yellow" },
  ceiling: { label: "Ceiling", color: "#c3bc8b", colorName: "muted khaki" },
  beam: { label: "Beams and rafters", color: "#756b60", colorName: "taupe" },
  door: { label: "Doors", color: "#63765d", colorName: "olive grey" },
} satisfies Record<string, Omit<SemanticMarker, "id">>;

type Part = Version["space"]["parts"][number];

const WOOD = { id: "nature:wood", label: "Tree wood", color: "#7a4526", colorName: "chestnut brown" };
const FOLIAGE = { id: "nature:foliage", label: "Foliage", color: "#268343", colorName: "green" };
const STONE = { id: "nature:stone", label: "Natural stone and terrain", color: "#b9a9d6", colorName: "pale lilac" };
const OTHER = { id: "other", label: "Other elements", color: "#7d7a2a", colorName: "dark olive" };
const NATURE: Record<string, SemanticMarker> = {
  trunk: { ...WOOD, member: "trunks" }, flare: { ...WOOD, member: "trunks" }, limb: { ...WOOD, member: "branches" },
  root: { ...WOOD, member: "roots" }, buttress: { ...WOOD, member: "roots" }, "aerial-roots": { ...WOOD, member: "hanging roots" },
  canopy: { ...FOLIAGE, member: "tree crowns" }, "canopy-tree": { ...FOLIAGE, member: "tree crowns" },
  bush: { ...FOLIAGE, member: "shrubs and thickets" }, grass: { ...FOLIAGE, member: "grasses and low plants" },
  rock: { ...STONE, member: "rocks" }, terrain: { ...STONE, member: "hills" },
};
const STEPS = /\b(stairs?|stairways?|staircases?|steps?)\b/i;
const CORRIDOR = /\b(corridors?|galler(?:y|ies)|aisles?|walkways?|passages?)\b/i;
const PATH = /\b((?:foot)?paths?|pathways?|trails?|tracks?|roads?|roadways?|lanes?|streets?|alleys?|causeways?|bridges?)\b/i;

function naturalMarker(part: Part, parts: Part[]): SemanticMarker | null {
  if (part.kind === "wall") return ["rock", "terrain"].includes(naturalSurface(part) ?? "") ? { ...STONE, member: "cliffs and rock faces" } : null;
  const role = naturalRole(part, parts);
  if (role === "bush" && naturalCategory(part.name) === "terrain") return { ...FOLIAGE, member: "overgrown hills" };
  return role ? NATURE[role] : part.kind === "tree" ? { ...FOLIAGE, member: "other vegetation" } : null;
}

/** The widest ground slab is the floor. A smaller one lying on it is a surface of its own, whatever its name says. */
function baseGround(parts: Part[]) {
  return parts.filter(part => part.kind === "ground" && part.usable === "stand")
    .sort((a, b) => b.dimensions[0] * b.dimensions[2] - a.dimensions[0] * a.dimensions[2])[0];
}

function surfaceCategory(part: Part, base: Part | undefined) {
  if (part.kind === "ground" && part.usable !== "stand") return "barrier";
  if (part === base) return "ground";
  if (STEPS.test(`${part.id} ${part.name}`)) return "stairs";
  if (CORRIDOR.test(`${part.id} ${part.name} ${part.note}`)) return "corridor";
  if (PATH.test(withoutPlace(part.name))) return "path";
  if (part.kind === "ground" && base && containsXZ(base, part.position) && partTop(part) >= partTop(base)) return "path";
  return part.kind;
}

const AWNING = /\b(?:awnings?|sunshades?|tarpaulins?|tarps?)\b/i;
const CLOTH = /\b(?:cloth|canvas|textiles?|fabric|cotton|linen)\b/i;

const isLedge = (part: Part) => ["rock", "terrain"].includes(naturalSurface(part) ?? "");

function sceneryMarker(part: Part, space: Version["space"], natural: boolean, base: Part | undefined): SemanticMarker {
  const category = part.kind === "ground" || part.kind === "platform" ? surfaceCategory(part, base)
    : part.kind === "roof" && (AWNING.test(withoutPlace(part.name)) || CLOTH.test(partMaterial(space, part))) ? "awning" : part.kind;
  const marker = ARCHITECTURE_MARKERS[category as keyof typeof ARCHITECTURE_MARKERS];
  // An unlisted type is named, never guessed, and shares its color with nothing else.
  if (!marker) return { ...OTHER, member: withoutPlace(part.name) };
  const surface = natural ? undefined : partSurface(space, part);
  const ledges = category === "platform" && space.parts.some(item => item.kind === "platform" && isLedge(item)) ? { member: isLedge(part) ? "natural rock ledges" : "built platforms" } : {};
  return { id: `architecture:${category}`, ...marker, ...ledges, ...(natural && category === "ground" ? { label: "Natural ground" } : {}), ...(surface?.material ? { surface } : {}) };
}

const HUES = ["red", "orange", "yellow", "lime", "green", "mint", "cyan", "sky blue", "blue", "violet", "magenta", "rose"];

/** Past the named palette a color still needs a name and a hex value that an image model can read. */
function overflowColor(index: number): [string, string] {
  const hue = Math.round(index * 137.508) % 360, light = index % 2 ? 0.38 : 0.72, reach = 0.75 * Math.min(light, 1 - light);
  const channel = (n: number) => { const k = (n + hue / 30) % 12; return Math.round(255 * (light - reach * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0"); };
  return [`${index % 2 ? "dark" : "pale"} ${HUES[Math.round(hue / 30) % 12]}`, `#${channel(0)}${channel(8)}${channel(4)}`];
}

function marker(id: string, label: string, index: number): SemanticMarker {
  const [colorName, color] = PALETTE[index] ?? overflowColor(index);
  return { id, label, color, colorName };
}

export function semanticColorsForShot(production: Production, version: Version, scene: Scene): SemanticColors {
  const identities = new Map<string, string>();
  for (const character of [...production.characters].sort((a, b) => a.id.localeCompare(b.id))) {
    identities.set(`character:${character.id}`, character.name);
  }
  for (const prop of [...production.props].sort((a, b) => (a.id ?? "").localeCompare(b.id ?? ""))) {
    if (prop.id) identities.set(`prop:${prop.id}`, prop.name);
  }
  const partIdentities = new Map<Version, Record<string, string>>();
  for (const location of [...production.locations].sort((a, b) => a.id.localeCompare(b.id))) {
    for (const item of location.versions) {
      const ids: Record<string, string> = {};
      for (const [propId, roots] of Object.entries(item.propAssociations ?? {})) {
        const id = `prop:${propId}`;
        if (!identities.has(id)) identities.set(id, item.space.parts.find(part => part.id === roots[0])?.name ?? "Object");
        for (const root of roots) for (const part of keyObjectParts(item.space, root)) ids[part.id] = id;
      }
      for (const group of objectDesignGroups(item)) {
        const roots = group.rootIds.filter(root => !ids[root]).sort();
        if (!roots.length) continue;
        const members = roots.flatMap(root => keyObjectParts(item.space, root)).filter(part => !naturalMarker(part as Part, item.space.parts));
        if (!members.length) continue;
        const id = `object:${location.id}:${roots.join("|")}`;
        if (!identities.has(id)) identities.set(id, members.some(part => roots.includes(part.id)) ? group.name : members[0].name);
        for (const part of members) ids[part.id] ??= id;
      }
      partIdentities.set(item, ids);
    }
  }
  const markers = new Map(Array.from(identities, ([id, label], index) => [id, marker(id, label, index)]));
  const ids = partIdentities.get(version) ?? {};
  const natural = isNaturalLocation(version.space);
  const base = baseGround(version.space.parts);
  return {
    ...(scene.actors.some(actor => actor.held) ? { held: scene.actors.map(actor => actor.held && markers.get(`prop:${actor.held.propId}`)) } : {}),
    actors: scene.actors.map(actor => markers.get(`character:${actor.characterId}`) ?? marker(`character:${actor.characterId}`, actor.characterId, markers.size)),
    parts: Object.fromEntries(drawnParts(version.space).map((part: Part) => [part.id, markers.get(ids[part.id]) ?? naturalMarker(part, version.space.parts) ?? sceneryMarker(part, version.space, natural, base)])),
    wood: NATURE.trunk,
  };
}

export function semanticColorLegend(colors: SemanticColors, observation: { actors: { inFrame: boolean; held?: { pixels: number; cropped: boolean } }[]; objects: { id: string; pixels: number; wood?: number }[] }, rendered: Record<string, string> = {}) {
  const visible = new Map<string, SemanticMarker>();
  const members = new Map<string, Set<string>>();
  const surfaces = new Map<string, NonNullable<SemanticMarker["surface"]>[]>();
  const show = (marker: SemanticMarker) => {
    visible.set(marker.id, visible.get(marker.id) ?? { ...marker, label: cameraLabel(marker.label) });
    if (marker.member) members.set(marker.id, (members.get(marker.id) ?? new Set()).add(marker.member));
    if (marker.surface) surfaces.set(marker.id, [...surfaces.get(marker.id) ?? [], marker.surface]);
  };
  for (const [index, actor] of observation.actors.entries()) {
    const marker = colors.actors[index];
    if (actor.inFrame && marker) visible.set(marker.id, marker);
    const held = colors.held?.[index];
    if (held && actor.held && visibleObject(actor.held)) visible.set(held.id, held);
  }
  for (const object of observation.objects) {
    const marker = colors.parts[object.id];
    // One tree part can draw both stems and leaves, so each is listed only when its own pixels show.
    const wood = marker?.id === FOLIAGE.id ? object.wood ?? 0 : 0;
    if (marker && visibleObject({ ...object, pixels: object.pixels - wood })) show(marker);
    if (colors.wood && wood && visibleObject({ ...object, pixels: wood })) show(colors.wood);
  }
  if (!visible.size) return "";
  const levels = ["platform", "stairs", "corridor"].some(category => visible.has(`architecture:${category}`));
  return `Semantic color legend (3D blocking frame):\n${[...visible.values()].map(marker => `- ${marker.colorName} (${rendered[marker.id] ?? marker.color}): ${marker.label}${members.has(marker.id) ? `: ${[...members.get(marker.id)!].join(", ")}` : ""}${surfaces.has(marker.id) ? `. Real surface: ${surfaceText(surfaces.get(marker.id)!)}` : ""}`).join("\n")}\nSemantic colors are identification guides only for characters, objects and scenery.${levels ? " Lighter horizontal tops and darker vertical faces on floor and elevation markers help distinguish existing levels. Preserve the visible floor levels, platform heights, stair boundaries and adjacent structures exactly as composed in the 3D blocking frame." : ""} Use approved reference images for actual object designs, materials and colors, replacing marker hues and shading with photorealistic surfaces.${surfaces.size ? " A marker color never decides a real material or color. Build every listed part from its real surface, with its texture, joints and wear visible." : ""}`;
}
