import { contentHash } from "./content-hash.ts";
import { handConflicts } from "./continuity.js";
import type { Production, Scene, Shot } from "./model.ts";
import { missingCharacters, reviewReasons } from "./prompts.js";
import { sceneOf, spaceOf } from "./repair.ts";
import { blockingMessages, issueCode } from "./review-issues.ts";
import { resolveShot, sceneForShot } from "./shot.js";

type Observation = Parameters<typeof missingCharacters>[0];

/** What the drawn frame gets wrong. `null` when it could not be drawn, so nothing is known about the shot. */
export const observedIssues = (observation: Observation | null): string[] | null =>
  observation && blockingMessages({ missing: missingCharacters(observation), reasons: reviewReasons(observation) });

// The database returns fields in another order than they were saved in.
const sorted = (_: string, value: unknown) => value && typeof value === "object" && !Array.isArray(value) ? Object.fromEntries(Object.entries(value).sort(([a], [b]) => a < b ? -1 : 1)) : value;

/** Changes with everything that decides what this shot shows. Its final image and reference choices do not. */
function basisOf({ props }: Production, scene: Scene, shot: Shot) {
  const actors = sceneForShot(scene, shot).actors.map((actor) => ({ ...actor, edited: undefined }));
  const used = props.filter((prop) => prop.id && (prop.id === shot.focusId || actors.some((actor) => actor.held?.propId === prop.id)));
  const shown = { ...shot, result: undefined, master: undefined, accepted: undefined, edited: undefined, staging: undefined };
  return contentHash(JSON.stringify([scene.locationId, scene.versionId, actors, shown, used.map(({ id, handheld }) => [id, handheld])], sorted));
}

/** Only known problems of a drawn frame can be accepted, which leaves out a frame that could not be drawn. */
export const acceptable = (issues: string[] | null | undefined): issues is string[] => Boolean(issues?.length) && issues!.every((message) => typeof message === "string" && issueCode(message));

/**
 * What keeps the shot from being ready, and whether a person accepted all of it for the shot as it is now.
 * `seen` is undefined until the frame was drawn.
 */
export function shotReview(production: Production, scene: Scene, shot: Shot, seen: string[] | null | undefined) {
  const conflicts = handConflicts(production, scene, shot);
  if (seen === undefined) return { issues: undefined, review: conflicts.length && !shot.accepted ? true : undefined, accepted: false };
  if (seen === null) return { issues: null, review: true, accepted: false };
  const issues = [...seen, ...blockingMessages({ missing: [], reasons: conflicts })];
  const { accepted } = shot;
  return { issues, review: issues.length > 0, accepted: Boolean(accepted) && issues.length > 0 && issues.every((message) => accepted!.issues.includes(message)) && accepted!.basis === basisOf(production, scene, shot) };
}

/** Records that a person takes the shot with these problems. The plan stays as it is. */
export function acceptShot(production: Production, sceneId: string, shotId: string, issues: unknown) {
  const scene = sceneOf(production, sceneId), shot = scene?.shots.find((item) => item.id === shotId);
  if (!shot) throw Error("Shot not found.");
  if (!Array.isArray(issues) || !acceptable(issues)) throw Error("Nothing in this shot can be accepted.");
  try {
    resolveShot(spaceOf(production, scene), scene, shot, production.characters, production.props);
  } catch { throw Error("This shot cannot be drawn, so it cannot be accepted."); }
  shot.accepted = { basis: basisOf(production, scene, shot), issues };
}
