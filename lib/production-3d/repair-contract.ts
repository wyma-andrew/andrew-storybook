import { VIEWS } from "./cameras.js";
import { POSES } from "./staging.js";

export const PLACEMENTS = ["on", "in-front", "left", "right", "behind"];
export const VIEW_NAMES = Object.keys(VIEWS);
/** The only fields a repair may change. Everything else in the plan is compared and must stay equal. */
export const EDITABLE = { shot: ["view"], actor: ["partId", "placement", "pose"] } as const;

export type Change = { target: "shot" | "actor"; id: string; field: string; value: string };
export type Patch = { outcome: string; reason: string; changes: Change[] };

const object = (properties: Record<string, object>) => ({ type: "object", additionalProperties: false, required: Object.keys(properties), properties });
export const repairSchema = object({
  outcome: { type: "string", enum: ["patch", "cannot_repair"] },
  reason: { type: "string", description: "One or two sentences in English." },
  changes: { type: "array", items: object({
    target: { type: "string", enum: ["shot", "actor"] },
    id: { type: "string", description: "The exact shot ID or character ID." },
    field: { type: "string", enum: [...EDITABLE.shot, ...EDITABLE.actor] },
    value: { type: "string", description: `view: ${VIEW_NAMES.join(", ")}. placement: ${PLACEMENTS.join(", ")}. pose: ${POSES.join(", ")}. partId: an exact part ID.` },
  }) },
});
