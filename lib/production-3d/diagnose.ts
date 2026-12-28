import { SHOT_TYPES } from "./camera-rules.js";
import type { Actor, Production, Scene, Shot, Space } from "./model.ts";
import { plannedSpot, violations, type Drawn, type Violation } from "./invariants.ts";
import { allowedFields, findings, manualCamera, REPAIRABLE, repairScene, sceneOf, spaceOf, stagingOptions, type Finding, type Frame, type Observe, type Result } from "./repair.ts";
import { resolveShot } from "./shot.js";
import { isLevelSeat, partTop } from "./space.js";
import { POSES, stageScene } from "./staging.js";

export type Cause = "code" | "legacy" | "unsupported" | "planning" | "unknown";
export type Route = "ai-repair" | "fill-data" | "defect-report" | "report";
export type Reproduction = { rule: Violation["rule"]; expected: string; actual: string; actor: Actor; parts: unknown[]; drawn: Drawn };
export type Diagnosis = {
  cause: Cause; certainty: "confirmed" | "suspected" | "none"; route: Route; code: string | null; characterIds: string[]; shotIds: string[]; keys: string[];
  evidence: string[]; ruledOut: string[]; fields: string[]; reproduction?: Reproduction; fill?: { characterId: string; travel: NonNullable<Actor["travel"]> };
};
type Resolve = typeof resolveShot;
type Verdict = Pick<Diagnosis, "cause" | "certainty" | "route" | "evidence"> & Partial<Diagnosis>;
type Part = Space["parts"][number];

const VISIBILITY = ["hidden-character", "hidden-prop", "small-subject"];
const PLACED = ["no-position", "off-anchor", "off-level"];
const EDGE = 0.35;

const nameOf = (production: Production, id: string) => production.characters.find((item) => item.id === id)?.name ?? id;
const bottom = (part: Part) => part.position[1] - part.dimensions[1] / 2;
const unknown = (evidence: string, ruledOut: string[] = []): Verdict => ({ cause: "unknown", certainty: "none", route: "report", evidence: [evidence], ruledOut });

const scenePlaced = (shot: Shot): Shot => ({ ...shot, staging: undefined });
const placedByShot = (scene: Scene, finding: Finding) => finding.characterIds.some((id) => scene.shots.find((shot) => shot.id === finding.shotId)?.staging?.[id]);

/** What the staging alone reports, without drawing. */
function staged(production: Production, scene: Scene, resolve: Resolve, shotIds = scene.shots.map((shot) => shot.id)) {
  const space = spaceOf(production, scene)!;
  const staging = stageScene(space, scene, production.characters, production.props);
  const shots = scene.shots.filter((shot) => shotIds.includes(shot.id)).map((shot) => ({ shot, result: resolve(space, scene, shot, production.characters, production.props, structuredClone(staging)) }));
  const frames: Frame[] = shots.map(({ shot, result }) => ({ shotId: shot.id, failed: false, missing: [], notes: [], reasons: [...result.actors.flatMap((actor: Drawn) => actor.unplaced ?? []), ...result.camera.review] }));
  // Callers compare these with the scene's plan, so a shot's own positions must not stand in for it.
  const { actors } = shots[0].shot.staging ? resolve(space, scene, scenePlaced(shots[0].shot), production.characters, production.props, staging) : shots[0].result;
  return { actors: actors as Drawn[], warnings: shots[0].result.warnings as string[], found: findings(production, scene, frames) };
}

/** The fewest parts that still show the contradiction, so it can become a regression test. */
function reproduce(production: Production, scene: Scene, index: number, violation: Violation, resolve: Resolve): Reproduction {
  const actor = scene.actors[index], space = spaceOf(production, scene)!;
  const show = (parts: Part[], actors: Actor[]) => {
    const trial = { ...scene, actors }, place = { ...space, parts };
    const { actors: drawn, warnings } = resolve(place, trial, scenePlaced(scene.shots[0]), production.characters, production.props);
    const match = violations(place, actors, drawn, warnings).find((item) => actors[item.index] === actor && item.violation.rule === violation.rule);
    return match ? { drawn: drawn[match.index] as Drawn, violation: match.violation } : null;
  };
  const actors = show(space.parts, [actor]) ? [actor] : scene.actors;
  let parts = space.parts;
  for (const part of space.parts) {
    const fewer = parts.filter((item) => item !== part);
    if (part.id !== actor.partId && fewer.length && show(fewer, actors)) parts = fewer;
  }
  const smallest = show(parts, actors)!;
  return { ...smallest.violation, actor, parts, drawn: smallest.drawn };
}

type Context = { production: Production; scene: Scene; finding: Finding; resolve: Resolve; observe: Observe; known: () => Set<string> };

/** Whether a changed copy no longer has the finding, and has no other one instead. */
function clears({ production, scene, finding, resolve, known }: Context, edit: (scene: Scene, space: Space) => void) {
  const copy = structuredClone(production), next = sceneOf(copy, scene.id);
  edit(next, spaceOf(copy, next)!);
  const after = staged(copy, next, resolve).found;
  return !after.some((item) => item.key === finding.key || !known().has(item.key));
}

const actorOf = (scene: Scene, finding: Finding) => finding.characterIds.length === 1 ? scene.actors.find((item) => item.characterId === finding.characterIds[0]) : undefined;

function lastMark({ production, scene, resolve }: Context, characterId: string): [number, number] | undefined {
  const earlier = production.scenes.slice(0, production.scenes.indexOf(scene)).filter((item) => item.locationId === scene.locationId && item.versionId === scene.versionId && item.actors.some((actor) => actor.characterId === characterId)).at(-1);
  if (!earlier) return undefined;
  const { position } = staged(production, earlier, resolve).actors[earlier.actors.findIndex((actor) => actor.characterId === characterId)];
  return [position[0], position[2]];
}

/** Data that every current plan has and this one lacks, when that alone decides the finding. */
function legacy(context: Context): Verdict | null {
  const { production, scene, finding } = context, actor = actorOf(scene, finding);
  if (PLACED.includes(finding.code) && actor?.pose === "walk" && !actor.travel && !actor.mark) {
    const from = lastMark(context, actor.characterId), travel = from ? { from } : {};
    if (clears(context, (next) => { next.actors.find((item) => item.characterId === actor.characterId)!.travel = travel; }))
      return { cause: "legacy", certainty: "confirmed", route: "fill-data", evidence: ["The walk has no travel record, which the current compiler saves for every walk.", "With that record, and nothing else changed, the staging reports no problem."], fill: { characterId: actor.characterId, travel } };
  }
  if (finding.code === "missing-part") {
    const other = scene.actors.map((item) => item.partId).filter((id) => !spaceOf(production, scene)!.parts.some((part: Part) => part.id === id));
    const versions = production.locations.find((item) => item.id === scene.locationId)!.versions;
    const id = other.find((partId) => versions.some((version) => version.space.parts.some((part: Part) => part.id === partId)));
    if (id) return { cause: "legacy", certainty: "confirmed", route: "report", evidence: [`The scene's location version has no part "${id}". Another version of the same place has it, so plan and version do not belong together.`] };
  }
  if (finding.code === "hands-unchecked" && production.scenes.every((item) => item.shots.every((shot) => !shot.unshown)))
    return { cause: "legacy", certainty: "confirmed", route: "report", evidence: ["No shot of this project says which gestures the frame cannot show. Every current plan says it.", "Only the story can supply it, so the code cannot fill it in."] };
  return null;
}

/** Things the staging does not offer, whoever asks for them. */
function unsupported(context: Context): Verdict | null {
  const { production, scene, finding } = context, actor = actorOf(scene, finding);
  const part = actor && (spaceOf(production, scene)!.parts as Part[]).find((item) => item.id === actor.partId);
  const verdict = (...evidence: string[]): Verdict => ({ cause: "unsupported", certainty: "confirmed", route: "report", evidence });
  if (finding.code === "pose-unknown" && actor && !POSES.includes(actor.pose)) return verdict(`There is no figure for the pose "${actor.pose}". Available: ${POSES.join(", ")}.`);
  if (finding.code === "shot-type-unknown") return verdict(`There is no camera for this shot type. Available: ${SHOT_TYPES.join(", ")}.`);
  if (!actor || !part || actor.placement !== "on" || part.usable !== "stand") return null;
  if (PLACED.includes(finding.code) && (part.pitchDeg || part.rollDeg) && clears(context, (_, space) => { Object.assign(space.parts.find((item: Part) => item.id === part.id)!, { pitchDeg: 0, rollDeg: 0 }); }))
    return verdict(`${part.name} slopes, and the staging only stands people on level surfaces.`, "Made level, the same plan has no problem.");
  const floor = Math.max(...(spaceOf(production, scene)!.parts as Part[]).filter((item) => item.kind === "ground").map(partTop));
  if (finding.code === "no-seat" && partTop(part) - floor >= EDGE && clears(context, (_, space) => { space.parts.find((item: Part) => item.id === part.id)!.usable = "sit"; }))
    return verdict(`${part.name} is ${(partTop(part) - floor).toFixed(2)} m high, so sitting on its edge is possible, but a part is either for standing or for sitting.`, "Marked as a seat, the same plan has no problem.");
  return null;
}

/** Plans that contradict themselves or name what is not there. Only the story can settle these, so a repair may not. */
const CONTRADICTIONS: Record<string, string[]> = {
  "repeated-character": ["The plan lists one character twice in the scene.", "Which copy the story means is not a field a repair may change."],
  "stay-conflict": ["The plan keeps the character where the previous scene left them, and also names another place.", "Which of the two the story means is not for a repair to decide."],
  "unknown-character": ["The plan places a character ID that this project does not have.", "Nothing recorded tells who is meant."],
  "required-absent": ["The shot needs a character whom the plan does not place in the scene."],
  "focus-absent": ["The shot is about something that is neither in the scene nor in the location."],
  "shoulder-absent": ["The shot has a foreground character whom the plan does not place in the scene."],
};

/** A saved fact the plan contradicts, or null. */
function brokenPrecondition(context: Context, actor: Actor, part: Part): string | null {
  const { production, scene, finding } = context, parts = spaceOf(production, scene)!.parts as Part[];
  if (finding.code === "no-seat" && !isLevelSeat(part)) return `Legs-down sitting is planned at ${part.name}, which is not a seat.`;
  if (finding.code === "seat-small") return `Folded legs are planned on ${part.name}, which is ${part.dimensions[0]} × ${part.dimensions[2]} m.`;
  if (!PLACED.includes(finding.code)) return null;
  if (scene.actors.length > 1 && clears(context, (next) => { next.actors = next.actors.filter((item) => item.characterId === actor.characterId); })) return `${part.name} has no room for everyone planned there. Alone, this character fits.`;
  const spot = actor.placement === "on" ? part.position : plannedSpot(parts, actor);
  if (!spot) return null;
  const level = actor.placement === "on" ? partTop(part) : spot[1];
  const taken = parts.filter((item) => item !== part && item.usable !== "stand" && item.usable !== "passable" && bottom(item) < level + 1.8 && partTop(item) > level + 0.05
    && Math.hypot(Math.max(0, Math.abs(item.position[0] - spot[0]) - item.dimensions[0] / 2), Math.max(0, Math.abs(item.position[2] - spot[2]) - item.dimensions[2] / 2)) < 1);
  // Another actor's landmark stays, because without it the plan has a different problem.
  const removable = taken.filter((item) => !scene.actors.some((other) => other.partId === item.id));
  const free = (items: Part[]) => items.length > 0 && clears(context, (_, space) => { space.parts = space.parts.filter((item: Part) => !items.some((other) => other.id === item.id)); });
  const blockers = removable.map((item) => [item]).find(free) ?? (free(removable) ? removable : null);
  if (blockers) return `The planned place is taken by ${blockers.map((item) => item.name).join(", ")}. Without that the plan works.`;
  return null;
}

/** A plan that contradicts saved facts and that one allowed change would put right. Both are needed. */
function planning(context: Context): Verdict | null {
  const { production, scene, finding } = context;
  const contradiction = CONTRADICTIONS[finding.code];
  if (contradiction) return { cause: "planning", certainty: "confirmed", route: "report", evidence: contradiction };
  const actor = actorOf(scene, finding), part = actor && (spaceOf(production, scene)!.parts as Part[]).find((item) => item.id === actor.partId);
  const prop = finding.code === "prop-omitted" && actor?.held && production.props.find((item) => item.id === actor.held!.propId);
  if (finding.code === "prop-omitted" && actor?.held && !(prop && prop.handheld)) return { cause: "planning", certainty: "confirmed", route: "report", evidence: [prop ? `The plan has someone hold ${prop.name}, which has no handheld settings, so it has no 3D shape.` : `The plan has someone hold "${actor.held.propId}", which is not a prop of this project.`] };
  if (!actor || !part || actor.mark || !REPAIRABLE.includes(finding.code)) return null;
  const broken = brokenPrecondition(context, actor, part);
  if (!broken) return null;
  const every = structuredClone(scene);
  for (const item of every.actors) delete item.edited;
  const fields = allowedFields(every, [finding], "scene").actors[actor.characterId];
  const places = stagingOptions(production, scene, { views: [], actors: { [actor.characterId]: fields } })[0].possible;
  const changes = [...(fields.includes("pose") ? ["sit-floor", "sit-cross-legged", "sit-seat"].filter((pose) => pose !== actor.pose).map((pose) => ({ pose })) : []), ...places.map(({ partId, placement }) => ({ partId, placement }))];
  const works = changes.filter((change) => clears(context, (next) => {
    const target = next.actors.find((item) => item.characterId === actor.characterId)!;
    Object.assign(target, change);
    if (actor.pose !== "walk" && !("pose" in change)) delete target.travel;
  }));
  const needed = [...new Set(works.flatMap((change) => Object.entries(change).filter(([field, value]) => actor[field as "partId" | "placement" | "pose"] !== value).map(([field]) => field)))];
  if (!works.length) return unknown(`${broken} No allowed change puts it right, so an error in the plan is not proven.`);
  const free = needed.filter((field) => !actor.edited?.includes(field));
  return { cause: "planning", certainty: "confirmed", route: free.length ? "ai-repair" : "report", fields: free,
    evidence: [broken, `${works.length} allowed ${works.length === 1 ? "change" : "changes"} of ${needed.join(", ")} would work.`, ...(free.length ? [] : ["A person set these fields, so they are not changed."])] };
}

const CAMERAS = Array.from({ length: 24 }, (_, index) => (index + 1) * 15).flatMap((yaw) => [-0.6, 0.01, 1.2].flatMap((height) => [0.8, 1].map((distance) => ({ yaw, height, distance }))));
const WORSE = /subject is too|very small|a third of it is hidden|head is hidden|obstructed|cropped/i;

/** A visible solution the automatic camera did not find points to its search, but does not prove a defect. */
async function camera({ production, scene, finding, observe }: Context): Promise<Verdict> {
  const shot = scene.shots.find((item) => item.id === finding.shotId)!;
  if (manualCamera(shot)) return unknown("A person set this camera, so the automatic one cannot be judged.");
  const copy = structuredClone(production), next = sceneOf(copy, scene.id);
  const [before] = await observe(production, scene.id, [shot.id]);
  next.shots = CAMERAS.map((values, index) => ({ ...shot, ...values, id: `${shot.id}/${index}` }) as Shot);
  const frames = await observe(copy, scene.id, next.shots.map((item) => item.id));
  const wrong = new Set(findings(copy, next, frames).map((item) => item.shotId));
  const good = frames.filter((frame) => !wrong.has(frame.shotId) && !frame.notes.some((note) => WORSE.test(note) && !before.notes.includes(note)));
  if (!good.length) return unknown(`None of ${frames.length} cameras shows everything well with this staging. That does not tell whether the staging or the shot is wrong.`, ["A better camera that the automatic search missed"]);
  const values = CAMERAS[Number(good[0].shotId.split("/").at(-1))];
  return { cause: "code", certainty: "suspected", route: "defect-report", evidence: [`${good.length} of ${frames.length} cameras show everything required without worse framing. The automatic search found none of them.`, `Example: yaw ${values.yaw}, height ${values.height}, distance ${values.distance}.`] };
}

async function explainFinding(context: Context): Promise<Verdict> {
  const { finding } = context;
  if (finding.code === "camera-wish") return unknown("None of the cameras tried with this staging gives the picture the plan asks for. That does not tell whether the staging or the wish has to give way.");
  if (VISIBILITY.includes(finding.code)) return camera(context);
  if (placedByShot(context.scene, finding)) return unknown("This shot has its own position for the character, so the scene's plan does not explain the problem. Change the position under Staging, or use the scene's.");
  const verdict = legacy(context) ?? unsupported(context) ?? planning(context);
  return verdict ?? unknown(finding.code === "hands-busy" ? "The gesture and the holding conflict, but the story decides which of them is meant." : "No check explains this finding.", ["Missing legacy data", "A listed unsupported action", "A plan that contradicts the location"]);
}

/**
 * Finds the cause of everything that keeps a scene from being ready, without AI and without changing it.
 * A pipeline defect is looked for first and also when nothing was reported.
 */
export async function diagnoseScene({ production, sceneId, observe, resolve = resolveShot }: { production: Production; sceneId: string; observe: Observe; resolve?: Resolve }): Promise<Diagnosis[]> {
  const scene = sceneOf(production, sceneId);
  if (!spaceOf(production, scene) || !scene.shots.length) return [];
  const all = findings(production, scene, await observe(production, sceneId, scene.shots.map((shot) => shot.id)));
  const groups = new Map<string, Finding[]>();
  for (const finding of all) {
    const key = [finding.code, ...finding.characterIds, ...(VISIBILITY.includes(finding.code) || !finding.characterIds.length || placedByShot(scene, finding) ? [finding.key] : [])].join("|");
    groups.set(key, [...groups.get(key) ?? [], finding]);
  }
  const { actors, warnings } = staged(production, scene, resolve, [scene.shots[0].id]);
  const broken = violations(spaceOf(production, scene)!, scene.actors, actors, warnings);
  const out: Diagnosis[] = broken.map(({ index, violation }) => {
    const characterId = scene.actors[index].characterId, own = all.filter((item) => PLACED.includes(item.code) && item.characterIds.includes(characterId));
    return { cause: "code", certainty: "confirmed", route: "defect-report", code: own[0]?.code ?? null, characterIds: [characterId], shotIds: scene.shots.map((shot) => shot.id), keys: own.map((item) => item.key), fields: [], ruledOut: [],
      evidence: [`${nameOf(production, characterId)}: ${violation.expected}. ${violation.actual}.`], reproduction: reproduce(production, scene, index, violation, resolve) };
  });
  let keys: Set<string> | undefined;
  const known = () => keys ??= new Set(staged(production, scene, resolve).found.map((item) => item.key));
  const covered = new Set(out.flatMap((item) => item.keys));
  for (const group of groups.values()) {
    if (group.every((item) => covered.has(item.key))) continue;
    const verdict = await explainFinding({ production, scene, finding: group[0], resolve, observe, known });
    out.push({ code: group[0].code, characterIds: group[0].characterIds, shotIds: group.map((item) => item.shotId), keys: group.map((item) => item.key), fields: [], ruledOut: [], ...verdict });
  }
  // A repair is judged by the same pipeline, so it waits until defects and missing data are dealt with.
  const first = out.find((item) => item.route === "fill-data" || (item.cause === "code" && item.certainty === "confirmed"));
  return first ? out.map((item) => item.route === "ai-repair" ? { ...item, route: "report", evidence: [...item.evidence, `Repair waits: the scene also has ${first.cause === "code" ? "a pipeline defect" : "missing data"}.`] } : item) : out;
}

/** A copy with the missing records filled in, for a person to approve. */
export function fillLegacy(production: Production, sceneId: string, diagnoses: Diagnosis[]): Production {
  const copy = structuredClone(production);
  for (const { fill } of diagnoses) if (fill) sceneOf(copy, sceneId).actors.find((item) => item.characterId === fill.characterId)!.travel = fill.travel;
  return copy;
}

/** What a repair may touch: proven planning errors and the fields that would put them right. */
export function repairScope(diagnoses: Diagnosis[]) {
  const routed = diagnoses.filter((item) => item.route === "ai-repair");
  if (!routed.length) return null;
  const actors: Record<string, string[]> = {};
  for (const { characterIds: [id], fields } of routed) actors[id] = [...new Set([...actors[id] ?? [], ...fields])];
  return { keys: routed.flatMap((item) => item.keys), actors };
}

/** Diagnoses first and asks for a repair only for proven planning errors. A failed repair does not change the cause. */
export async function resolveScene({ project, sceneId, observe, ask, resolve }: {
  project: { id: string; revision: number; production: Production }; sceneId: string; observe: Observe; ask: (prompt: string) => Promise<unknown>; resolve?: Resolve;
}): Promise<{ diagnoses: Diagnosis[]; repair?: Result }> {
  const diagnoses = await diagnoseScene({ production: project.production, sceneId, observe, resolve });
  const scope = repairScope(diagnoses);
  return scope ? { diagnoses, repair: await repairScene({ project, sceneId, observe, ask, scope }) } : { diagnoses };
}
