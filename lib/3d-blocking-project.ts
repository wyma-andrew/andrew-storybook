import { createPalaceLocation } from "@/experiments/visual-continuity/palace-environment";
import { createAudienceChamberDialogueScene, resolvePalaceDirectorShots } from "@/experiments/visual-continuity/palace-director";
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
  spatialDialogueApproved?: true;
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
export type LocationCandidate = {
  locationSpec: NonNullable<BlockingProjectState["locationSpec"]>;
  camera: { position: number[]; target: number[]; fov: number };
  assumptions: string[];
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

export function validAudienceChamberLocationSpec(spec: BlockingProjectState["locationSpec"]) {
  const vector = (value: unknown, min: number, max: number) => Array.isArray(value) && value.length === 3 &&
    value.every((number) => typeof number === "number" && Number.isFinite(number) && number >= min && number <= max);
  const color = (value: unknown) => Number.isInteger(value) && Number(value) >= 0 && Number(value) <= 0xffffff;
  const finite = (value: unknown, min: number, max: number) => typeof value === "number" && Number.isFinite(value) && value >= min && value <= max;
  const filename = (value: unknown) => typeof value === "string" && value.length > 0 && value.length <= 200 && !/[\\/]/.test(value);
  if (!spec || typeof spec.id !== "string" || spec.id === "palace-hall" || !/^[a-z][a-z0-9-]{0,100}$/.test(spec.id) || spec.version !== 1 || typeof spec.name !== "string" || !spec.name.trim() || spec.name.length > 120 ||
    !vector(spec.roomDimensions, 0.5, 40) || !color(spec.backgroundColor)) return false;
  const assets = spec.assets;
  if (!assets || assets.masterLocation?.approved !== true || !filename(assets.masterLocation.filename) ||
    typeof assets.masterLocation.id !== "string" || typeof assets.materialReference?.approved !== "boolean" ||
    typeof assets.materialReference.id !== "string" || !filename(assets.materialReference.filename) ||
    !Array.isArray(assets.keyObjects) || assets.keyObjects.length !== 1 ||
    assets.keyObjects[0]?.id !== "throne" || typeof assets.keyObjects[0].approved !== "boolean" ||
    !filename(assets.keyObjects[0].filename) || assets.keyObjects[0].designSourceFilename !== assets.masterLocation.filename) return false;
  const lighting = spec.lighting;
  if (!lighting || ![lighting.keyColor, lighting.ambientSkyColor, lighting.ambientGroundColor].every(color) ||
    !finite(lighting.keyIntensity, 0, 5) || !finite(lighting.ambientIntensity, 0, 5) ||
    !vector(lighting.keyPosition, -60, 60) || !vector(lighting.keyTarget, -60, 60) || isDeepStrictEqual(lighting.keyPosition, lighting.keyTarget) ||
    !finite(lighting.exposure, 0.1, 3) || lighting.shadowMapSize !== 2048 || lighting.toneMapping !== 4 ||
    !isDeepStrictEqual(lighting.shadowCamera, createPalaceLocation().lighting.shadowCamera) || !finite(lighting.shadowNormalBias, 0, 0.1)) return false;
  if (!Array.isArray(spec.elements) || spec.elements.length < 8 || spec.elements.length > 40) return false;
  const ids = new Set<string>();
  let totalParts = 0;
  for (const element of spec.elements) {
    if (!element || typeof element.id !== "string" || !/^[a-z][a-z0-9-]{0,39}$/.test(element.id) || ids.has(element.id) ||
      typeof element.name !== "string" || !element.name.trim() || element.name.length > 100 ||
      element.visibilityId !== (element.id.startsWith("throne-") ? "throne" : element.id) ||
      !vector(element.position, -60, 60) || !vector(element.rotation, -Math.PI * 2, Math.PI * 2) ||
      !vector(element.dimensions, 0.01, 50) || !Array.isArray(element.parts) || !element.parts.length || element.parts.length > 500 ||
      !element.parts.every((part) => part && part.geometry === "box" && vector(part.position, -60, 60) &&
        vector(part.dimensions, 0.0001, 50) && part.rotation && vector([part.rotation.x, part.rotation.y, part.rotation.z], -Math.PI * 2, Math.PI * 2) &&
        part.material && color(part.material.color) && part.material.roughness === 1 && part.material.flatShading === true)) return false;
    ids.add(element.id);
    totalParts += element.parts.length;
  }
  if (totalParts > 1500 || !["floor", "dais-platform", "throne-base", "throne-seat", "throne-back"].every((id) => ids.has(id))) return false;
  try { createAudienceChamberDialogueScene(spec); } catch { return false; }
  return true;
}

export function createApprovedDialogueState(state: BlockingProjectState, spec: BlockingProjectState["locationSpec"]): BlockingProjectState {
  if (state.palace || state.locationSpec || state.characters.length || state.beats.length ||
    !state.script.trim() || !spec || !validAudienceChamberLocationSpec(spec)) throw Error("An empty narrative draft and approved supported audience chamber are required.");
  return {
    ...EMPTY_BLOCKING_STATE,
    script: state.script,
    characters: palaceCharacters,
    locationSpec: spec,
    spatialDialogueApproved: true,
    palaceEnvironment: "enhanced",
    palace: createAudienceChamberDialogueScene(spec)
  };
}

export function isApprovedPalaceLocation(spec: BlockingProjectState["locationSpec"]) {
  if (!validLocationSpec(spec) || !spec?.assets?.masterLocation?.approved) return false;
  return isDeepStrictEqual(spec, createPalaceLocation(spec.assets.materialReference?.approved,
    Object.fromEntries((spec.assets.keyObjects ?? []).map((asset) => [asset.id, asset.approved]))));
}

export function preservesApprovedLocation(previous: BlockingProjectState, next: BlockingProjectState) {
  if (!previous.locationSpec?.assets.masterLocation.approved) return true;
  if (!next.locationSpec) return false;
  const protectedSpec = (spec: NonNullable<BlockingProjectState["locationSpec"]>) => ({
    ...spec, assets: { ...spec.assets,
      materialReference: { ...spec.assets.materialReference, approved: false },
      keyObjects: spec.assets.keyObjects.map(asset => ({ ...asset, approved: false })) }
  });
  if (!isDeepStrictEqual(protectedSpec(previous.locationSpec), protectedSpec(next.locationSpec))) return false;
  if (!previous.spatialDialogueApproved) return true;
  const { locationSpec: _previous, ...previousState } = previous;
  const { locationSpec: _next, ...nextState } = next;
  return isDeepStrictEqual(previousState, nextState);
}

export function isApprovedDialogueLocation(state: BlockingProjectState) {
  return state.spatialDialogueApproved === true ? validAudienceChamberLocationSpec(state.locationSpec) : isApprovedPalaceLocation(state.locationSpec);
}

export function validBlockingState(value: unknown): value is BlockingProjectState {
  if (!value || typeof value !== "object") return false;
  const state = value as BlockingProjectState;
  if (state.spatialDialogueApproved !== undefined) {
    if (state.spatialDialogueApproved !== true || typeof state.script !== "string" || !state.script.trim() ||
      state.script.length > BLOCKING_SCRIPT_LIMIT || !state.locationSpec || !validAudienceChamberLocationSpec(state.locationSpec)) return false;
    try {
      const expected = createApprovedDialogueState({ ...EMPTY_BLOCKING_STATE, script: state.script }, state.locationSpec);
      const { palaceDirectorPlan, ...rest } = state;
      if (!isDeepStrictEqual(rest, expected)) return false;
      if (palaceDirectorPlan !== undefined) resolvePalaceDirectorShots(palaceDirectorPlan, state.locationSpec);
      return true;
    } catch { return false; }
  }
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
