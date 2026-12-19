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
export type BlockingProjectState = {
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
};
export type BlockingProjectSummary = { id: string; name: string; updated_at: string };
export type BlockingProject = BlockingProjectSummary & { revision: number; state: BlockingProjectState };
export const EMPTY_BLOCKING_STATE: BlockingProjectState = { script: TEST_SCRIPT, extractedScript: null, characters: [], beats: [], provider: null, selected: 0, preset: "front" };

export function validBlockingState(value: unknown): value is BlockingProjectState {
  if (!value || typeof value !== "object") return false;
  const state = value as BlockingProjectState;
  if (typeof state.script !== "string" || state.script.length > BLOCKING_SCRIPT_LIMIT ||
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
