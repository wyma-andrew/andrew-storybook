import { createPalaceLocation } from "@/experiments/visual-continuity/palace-environment";
import { resolvePalaceDirectorShots } from "@/experiments/visual-continuity/palace-director";
import { isDeepStrictEqual } from "node:util";
import { palaceCharacters } from "@/experiments/visual-continuity/palace-references";
import { palaceScene, palaceDialogueCoverage, palaceKeyObjects } from "@/experiments/visual-continuity/palace";
import { BLOCKING_SCRIPT_LIMIT, validCharacters, type BlockingBeat, type CharacterAsset, type FrameStrategy, type VisualType } from "./3d-blocking-planner";
import { buildPlan, TEST_SCRIPT } from "@/experiments/visual-continuity/planner";
import { FRAME_STRATEGIES, VISUAL_TYPES } from "@/experiments/visual-continuity/director";
import { ENVIRONMENT_MATERIAL_REFERENCE_FILENAME, LEGACY_APPEARANCE_REFERENCE_FILENAME, LEGACY_LOCATION_REFERENCE_FILENAME } from "@/experiments/visual-continuity/reference-filenames";

export type BlockingShotSettings = {
  frame: "start" | "end";
  camera: "front" | "side" | "rear";
  environmentReferenceAttached?: boolean;
  environmentReferenceFilename?: string;
  frameStrategyOverride?: FrameStrategy;
  visualTypeOverride?: VisualType;
  startReferenceAttached?: boolean;
};
export type PalaceDirectorBeat = {
  name: string;
  action: string;
  angle: "two-shot" | "king-ots" | "minister-ots";
  shotSize: "WIDE" | "FULL" | "MEDIUM" | "CLOSE_UP";
  kingPlacement: "throne";
  kingPose: "seated";
  kingFacing: "minister";
  ministerStart: "near" | "center" | "far";
  ministerEnd: "near" | "center" | "far";
  ministerPose: "standing";
  ministerFacing: "king";
  frameStrategy: FrameStrategy;
  visualType: VisualType;
  directorReason: string;
};
export type BlockingProjectState = {
  palaceDirectorPlan?: PalaceDirectorBeat[];
  locationSpec?: ReturnType<typeof createPalaceLocation>;
  palaceEnvironment?: "original" | "enhanced";
  palace?: typeof palaceScene & { coverage?: typeof palaceDialogueCoverage };
  script: string;
  extractedScript: string | null;
  characters: CharacterAsset[];
  beats: BlockingBeat[];
  provider: "mock" | "codex" | null;
  selected: number;
  preset: "front" | "side" | "rear";
  shotSettings?: Record<string, BlockingShotSettings>;
  environmentAppearanceApproved?: boolean;
  environmentMaterialApproved?: boolean;
  palaceKeyObjectApprovals?: Record<string, boolean>;
};
export type BlockingProjectSummary = { id: string; name: string; updated_at: string };
export type BlockingProject = BlockingProjectSummary & { revision: number; state: BlockingProjectState };
export const EMPTY_BLOCKING_STATE: BlockingProjectState = { script: TEST_SCRIPT, extractedScript: null, characters: [], beats: [], provider: null, selected: 0, preset: "front" };

export const PALACE_BLOCKING_STATE: BlockingProjectState = { ...EMPTY_BLOCKING_STATE, script: "The king sits on his throne and speaks with the standing minister.", palace: palaceScene, locationSpec: createPalaceLocation(), palaceEnvironment: "original" };

function validLocationSpec(spec: BlockingProjectState["locationSpec"]) {
  if (!spec || spec.version !== 1 || spec.id !== "palace-hall" || typeof spec.name !== "string") return false;
  const seed = createPalaceLocation();
  const vector = (value: unknown, positive = false) => Array.isArray(value) && value.length === 3 &&
    value.every((number) => typeof number === "number" && Number.isFinite(number) && (!positive || number > 0));
  const color = (value: unknown) => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 0xffffff;
  const approved = (asset: unknown, expected: { id: string; filename: string }) => Boolean(asset && typeof asset === "object" &&
    "id" in asset && asset.id === expected.id && "filename" in asset && asset.filename === expected.filename &&
    "approved" in asset && typeof asset.approved === "boolean");
  return vector(spec.roomDimensions, true) && color(spec.backgroundColor) &&
    isDeepStrictEqual(spec.lighting, seed.lighting) &&
    approved(spec.assets?.masterLocation, seed.assets.masterLocation) &&
    approved(spec.assets?.materialReference, seed.assets.materialReference) &&
    Array.isArray(spec.assets?.keyObjects) && spec.assets.keyObjects.length === seed.assets.keyObjects.length &&
    spec.assets.keyObjects.every((asset, index) => approved(asset, seed.assets.keyObjects[index]) &&
      asset.designSourceFilename === seed.assets.keyObjects[index].designSourceFilename) &&
    Array.isArray(spec.elements) && spec.elements.length === seed.elements.length &&
    spec.elements.every((element, index) => element && element.id === seed.elements[index].id &&
      element.name === seed.elements[index].name && element.visibilityId === seed.elements[index].visibilityId &&
      vector(element.position) && vector(element.rotation) && vector(element.dimensions, true) &&
      Array.isArray(element.parts) && element.parts.length > 0 && element.parts.length <= 500 &&
      element.parts.every((part) => part && part.geometry === "box" && vector(part.position) && vector(part.dimensions, true) &&
        part.rotation && vector([part.rotation.x, part.rotation.y, part.rotation.z]) &&
        part.material && color(part.material.color) && part.material.roughness === 1 && part.material.flatShading === true));
}

export function isApprovedPalaceLocation(spec: BlockingProjectState["locationSpec"]) {
  if (!validLocationSpec(spec) || !spec?.assets?.masterLocation?.approved) return false;
  return isDeepStrictEqual(spec, createPalaceLocation(spec.assets.materialReference?.approved,
    Object.fromEntries((spec.assets.keyObjects ?? []).map((asset) => [asset.id, asset.approved]))));
}

export function validBlockingState(value: unknown): value is BlockingProjectState {
  if (!value || typeof value !== "object") return false;
  const state = value as BlockingProjectState;
  if (state.palace !== undefined) {
    const expected = state.palace?.coverage === undefined
      ? PALACE_BLOCKING_STATE
      : { ...PALACE_BLOCKING_STATE, palace: { ...palaceScene, coverage: palaceDialogueCoverage } };
    const { characters, environmentMaterialApproved, palaceKeyObjectApprovals, locationSpec, palaceEnvironment, palaceDirectorPlan, ...rest } = state;
    if (palaceDirectorPlan !== undefined) {
      if (!isApprovedPalaceLocation(locationSpec) || !isDeepStrictEqual(characters, palaceCharacters)) return false;
      try { resolvePalaceDirectorShots(palaceDirectorPlan, locationSpec); } catch { return false; }
    }
    const { characters: _characters, locationSpec: _location, palaceEnvironment: _environment, ...expectedRest } = expected;
    return (locationSpec === undefined ? palaceEnvironment === undefined : validLocationSpec(locationSpec) &&
      (palaceEnvironment === "original" || palaceEnvironment === "enhanced") &&
      environmentMaterialApproved === undefined && palaceKeyObjectApprovals === undefined) &&
      (isDeepStrictEqual(characters, []) || isDeepStrictEqual(characters, palaceCharacters)) &&
      (environmentMaterialApproved === undefined || typeof environmentMaterialApproved === "boolean") &&
      (palaceKeyObjectApprovals === undefined || Boolean(palaceKeyObjectApprovals && typeof palaceKeyObjectApprovals === "object" &&
        !Array.isArray(palaceKeyObjectApprovals) && Object.entries(palaceKeyObjectApprovals).every(([id, approved]) =>
          palaceKeyObjects.some((object) => object.id === id) && typeof approved === "boolean"))) &&
      isDeepStrictEqual(rest, expectedRest);
  }
  if (state.palaceDirectorPlan !== undefined || state.locationSpec !== undefined || state.palaceEnvironment !== undefined || state.palaceKeyObjectApprovals !== undefined || typeof state.script !== "string" || state.script.length > BLOCKING_SCRIPT_LIMIT ||
    !(state.extractedScript === null || typeof state.extractedScript === "string" && state.extractedScript.length <= BLOCKING_SCRIPT_LIMIT) ||
    !validCharacters(state.characters) || !Array.isArray(state.beats) || state.beats.length > 4 ||
    !Number.isInteger(state.selected) || state.selected < 0 || state.selected >= Math.max(1, state.beats.length) ||
    !["front", "side", "rear"].includes(state.preset) ||
    (state.environmentAppearanceApproved !== undefined && typeof state.environmentAppearanceApproved !== "boolean") ||
    (state.environmentMaterialApproved !== undefined && typeof state.environmentMaterialApproved !== "boolean")) return false;
  if (state.shotSettings !== undefined && (!state.shotSettings || typeof state.shotSettings !== "object" || Array.isArray(state.shotSettings) ||
    Object.entries(state.shotSettings).some(([id, setting]) => !/^[1-4]$/.test(id) || Number(id) > state.beats.length || !setting ||
      !["start", "end"].includes(setting.frame) || !["front", "side", "rear"].includes(setting.camera) ||
      (setting.environmentReferenceAttached !== undefined && typeof setting.environmentReferenceAttached !== "boolean") ||
      (setting.environmentReferenceFilename !== undefined && ![ENVIRONMENT_MATERIAL_REFERENCE_FILENAME, LEGACY_APPEARANCE_REFERENCE_FILENAME, LEGACY_LOCATION_REFERENCE_FILENAME].includes(setting.environmentReferenceFilename)) ||
      (setting.frameStrategyOverride !== undefined && !FRAME_STRATEGIES.includes(setting.frameStrategyOverride)) ||
      (setting.visualTypeOverride !== undefined && !VISUAL_TYPES.includes(setting.visualTypeOverride)) ||
      (setting.startReferenceAttached !== undefined && typeof setting.startReferenceAttached !== "boolean")))) return false;
  if (!state.beats.length) return state.provider === null;
  if (!state.characters.length || state.script.trim() !== state.extractedScript || !["mock", "codex"].includes(state.provider ?? "") ||
    state.beats.some((beat) => !beat || typeof beat.action !== "string" || beat.action.length > 1000)) return false;
  try {
    buildPlan(state.script, state.beats, state.provider, state.characters);
    return true;
  } catch {
    return false;
  }
}
