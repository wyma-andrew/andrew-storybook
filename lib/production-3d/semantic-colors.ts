import type { Production, Scene, Version } from "./model";
import { isNaturalLocation } from "./environment.js";
import { keyObjectParts } from "./prompts.js";
import { objectDesignGroups } from "./prop-associations";
import { cameraLabel, visibleObject } from "./visibility.js";

export type SemanticMarker = { id: string; label: string; color: string; colorName: string; shadeElevation?: boolean };
export type SemanticColors = { actors: SemanticMarker[]; parts: Record<string, SemanticMarker>; held?: (SemanticMarker | undefined)[] };

const PALETTE = [
  ["red", "#ef4545"], ["blue", "#335cff"], ["purple", "#b34df0"],
  ["cyan", "#22d3ee"], ["orange", "#ff8a24"], ["yellow", "#f4dc35"],
  ["pink", "#ff78b9"], ["teal", "#079f95"], ["lime", "#a5da36"],
  ["indigo", "#5044a8"], ["coral", "#ff8470"], ["light blue", "#81b9ff"],
] as const;
const ARCHITECTURE = { id: "architecture", label: "Structural architecture", color: "#a0a0a0", colorName: "grey" };
const SCENERY = { ...ARCHITECTURE, id: "scenery", label: "Scenery and objects named above" };
const ARCHITECTURE_MARKERS = {
  ground: { label: "Main floor", color: "#e0d5bf", colorName: "warm ivory", shadeElevation: true },
  platform: { label: "Raised platforms", color: "#7996aa", colorName: "slate blue-grey", shadeElevation: true },
  stairs: { label: "Stairs and steps", color: "#9d7246", colorName: "brown", shadeElevation: true },
  corridor: { label: "Corridors and galleries", color: "#86ac9c", colorName: "sage green-grey", shadeElevation: true },
  wall: { label: "Walls", color: "#bcbcbc", colorName: "light grey" },
  pillar: { label: "Pillars and bases", color: "#525d69", colorName: "charcoal blue-grey" },
  railing: { label: "Railings", color: "#ba8e9b", colorName: "dusty rose" },
  roof: { label: "Roof", color: "#725c84", colorName: "muted plum" },
  ceiling: { label: "Ceiling", color: "#c3bc8b", colorName: "muted khaki" },
  beam: { label: "Beams and rafters", color: "#756b60", colorName: "taupe" },
  door: { label: "Doors", color: "#63765d", colorName: "olive grey" },
} satisfies Record<string, Omit<SemanticMarker, "id">>;

function sceneryMarker(part: Version["space"]["parts"][number], natural: boolean): SemanticMarker {
  if (part.kind === "prop" || part.kind === "seat") return SCENERY;
  const surface = part.kind === "ground" || part.kind === "platform";
  const name = `${part.id} ${part.name}`;
  const metadata = `${name} ${part.note}`;
  const category = surface && /\b(stairs?|stairways?|staircases?|steps?)\b/i.test(name) ? "stairs"
    : surface && /\b(corridors?|galler(?:y|ies)|aisles?|walkways?|passages?)\b/i.test(metadata) ? "corridor"
    : part.kind;
  const marker = ARCHITECTURE_MARKERS[category as keyof typeof ARCHITECTURE_MARKERS];
  if (!marker) return ARCHITECTURE;
  return { id: `architecture:${category}`, ...marker, ...(natural && category === "ground" ? { label: "Natural ground" } : {}) };
}

const VEGETATION = { id: "vegetation", label: "Vegetation", color: "#268343", colorName: "green" };

function marker(id: string, label: string, index: number): SemanticMarker {
  const [colorName, color] = PALETTE[index] ?? [
    `marker ${index + 1}`, `hsl(${Math.round(index * 137.508) % 360}, 75%, ${index % 2 ? 38 : 72}%)`,
  ];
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
        const id = `object:${location.id}:${roots.join("|")}`;
        if (!identities.has(id)) identities.set(id, group.name);
        for (const root of roots) for (const part of keyObjectParts(item.space, root)) ids[part.id] ??= id;
      }
      partIdentities.set(item, ids);
    }
  }
  const markers = new Map(Array.from(identities, ([id, label], index) => [id, marker(id, label, index)]));
  const ids = partIdentities.get(version) ?? {};
  const natural = isNaturalLocation(version.space);
  return {
    ...(scene.actors.some(actor => actor.held) ? { held: scene.actors.map(actor => actor.held && markers.get(`prop:${actor.held.propId}`)) } : {}),
    actors: scene.actors.map(actor => markers.get(`character:${actor.characterId}`) ?? marker(`character:${actor.characterId}`, actor.characterId, markers.size)),
    parts: Object.fromEntries(version.space.parts.map(part => [part.id, markers.get(ids[part.id]) ?? (part.kind === "tree" ? VEGETATION : sceneryMarker(part, natural))])),
  };
}

export function semanticColorLegend(colors: SemanticColors, observation: { actors: { inFrame: boolean; held?: { pixels: number; cropped: boolean } }[]; objects: { id: string; pixels: number }[] }) {
  const visible = new Map<string, SemanticMarker>();
  for (const [index, actor] of observation.actors.entries()) {
    const marker = colors.actors[index];
    if (actor.inFrame && marker) visible.set(marker.id, marker);
    const held = colors.held?.[index];
    if (held && actor.held && visibleObject(actor.held)) visible.set(held.id, held);
  }
  for (const object of observation.objects) {
    const marker = colors.parts[object.id];
    if (visibleObject(object) && marker) visible.set(marker.id, { ...marker, label: cameraLabel(marker.label) });
  }
  if (!visible.size) return "";
  const levels = ["platform", "stairs", "corridor"].some(category => visible.has(`architecture:${category}`));
  return `Semantic color legend (3D blocking frame):\n${[...visible.values()].map(marker => `- ${marker.colorName} (${marker.color}): ${marker.label}`).join("\n")}\nSemantic colors are identification guides only for characters, objects and scenery.${levels ? " Lighter horizontal tops and darker vertical faces on floor and elevation markers help distinguish existing levels. Preserve the visible floor levels, platform heights, stair boundaries and adjacent structures exactly as composed in the 3D blocking frame." : ""} Use approved reference images for actual object designs, materials and colors, replacing marker hues and shading with photorealistic surfaces.`;
}
