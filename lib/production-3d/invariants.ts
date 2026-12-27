import type { Actor, Space } from "./model.ts";

type Part = { id: string; name: string; kind: string; shape: string; usable: string; position: number[]; dimensions: number[]; yawDeg: number; frontDeg?: number | null; pitchDeg?: number; rollDeg?: number; parentId?: string | null };
export type Drawn = { name: string; pose: string; position: number[]; unplaced?: string };
export type Violation = { rule: "pose" | "level" | "left-free-place" | "left-landmark"; expected: string; actual: string };

/*
 * These rules read the plan, the approved geometry and the drawn result. They do not import the staging or
 * its surface lookup on purpose: a defect there would otherwise hide itself.
 */
const STOREY = 1.8;
const GAP = 0.8;
// The staging measures its reach per axis, so a corner is up to 2.7 m away.
const REACH = 2.7;
const PERSON = 0.75;

const base = (part: Part) => part.position[1] - part.dimensions[1] / 2;
const top = (part: Part) => part.position[1] + part.dimensions[1] / 2;
const flat = (part: Part) => !part.pitchDeg && !part.rollDeg;
const floors = (parts: Part[]) => parts.filter((part) => part.usable === "stand" && flat(part) && ["box", "cylinder"].includes(part.shape));

function outside(part: Part, [x, , z]: number[]) {
  const yaw = part.yawDeg * Math.PI / 180, dx = x - part.position[0], dz = z - part.position[2];
  const across = Math.abs(dx * Math.cos(yaw) - dz * Math.sin(yaw)), along = Math.abs(dx * Math.sin(yaw) + dz * Math.cos(yaw));
  return Math.hypot(Math.max(0, across - part.dimensions[0] / 2), Math.max(0, along - part.dimensions[2] / 2));
}

/** The floor the planned part stands on, or its top for `on`. Null when the geometry does not settle it. */
export function plannedLevel(parts: Part[], actor: Actor): number | null {
  const part = parts.find((item) => item.id === actor.partId);
  if (!part || !flat(part)) return null;
  if (actor.placement === "on" && part.usable === "stand") return top(part);
  if (part.usable === "stand") return null;
  const under = floors(parts).filter((item) => item !== part && Math.abs(top(item) - base(part)) <= 0.3 && outside(item, part.position) === 0);
  return under.length ? Math.min(...under.map(top)) : null;
}

const placementEdge = (part: Part, x: number, z: number) => !x && !z ? 0 : GAP + Math.min(x > 1e-6 ? part.dimensions[0] / 2 / x : Infinity, z > 1e-6 ? part.dimensions[2] / 2 / z : Infinity);

/** Where the plan puts the actor: the middle of the part, or 0.8 m from its edge on the planned side. */
export function plannedSpot(parts: Part[], actor: Actor): number[] | null {
  const part = parts.find((item) => item.id === actor.partId), level = plannedLevel(parts, actor);
  if (!part || level === null) return null;
  const side = { on: [0, 0], left: [-1, 0], right: [1, 0], "in-front": [0, 1], behind: [0, -1] }[actor.placement];
  if (!side) return null;
  const angle = (part.frontDeg ?? part.yawDeg) * Math.PI / 180, turn = angle - part.yawDeg * Math.PI / 180;
  // The front may face along the long or the short side, so the edge is measured in the direction itself.
  const alongX = Math.abs(side[0] * Math.cos(turn) + side[1] * Math.sin(turn)), alongZ = Math.abs(side[1] * Math.cos(turn) - side[0] * Math.sin(turn));
  const edge = placementEdge(part, alongX, alongZ);
  const x = side[0] * edge, z = side[1] * edge;
  return [part.position[0] + x * Math.cos(angle) + z * Math.sin(angle), level, part.position[2] - x * Math.sin(angle) + z * Math.cos(angle)];
}

/** Whether a body fits here with room to spare, whatever way it faces. Anything doubtful counts as not free. */
export function isFree(parts: Part[], pose: string, spot: number[]) {
  const radius = pose === "lie" ? 1.9 : pose === "stand" ? 0.45 : 0.75;
  const ring = [[0, 0], ...Array.from({ length: 12 }, (_, index) => [Math.sin(index * Math.PI / 6) * radius, Math.cos(index * Math.PI / 6) * radius])];
  const supported = ring.every(([x, z]) => floors(parts).some((part) => Math.abs(top(part) - spot[1]) <= 0.02 && outside(part, [spot[0] + x, 0, spot[2] + z]) === 0));
  return supported && !parts.some((part) => (flat(part) ? top(part) > spot[1] + 0.03 && base(part) < spot[1] + STOREY : true) && outside(part, spot) < (flat(part) ? radius : radius + 1));
}

/** Where the drawn result contradicts a plan that nothing in the geometry prevents. */
export function violations(space: Space, actors: Actor[], drawn: Drawn[], warnings: string[]): { index: number; violation: Violation }[] {
  const parts = space.parts as Part[];
  return actors.flatMap((actor, index) => {
    const result = drawn[index], found = (rule: Violation["rule"], expected: string, actual: string) => [{ index, violation: { rule, expected, actual } }];
    const explained = warnings.some((text) => text.startsWith(`${result.name}: `) && / using (?:stand|sit-floor|sit-seat)\.$/.test(text));
    if (result.pose !== actor.pose && !explained) return found("pose", `Drawn in the planned pose "${actor.pose}"`, `Drawn in "${result.pose}", without a message`);
    const part = parts.find((item) => item.id === actor.partId), level = plannedLevel(parts, actor);
    const settled = actor.travel || actor.held?.hold === "offer";
    if (!part || level === null || settled) return [];
    if (!result.unplaced && Math.abs(result.position[1] - level) >= STOREY) return found("level", `On the floor at ${level.toFixed(2)} m, where ${part.name} stands`, `Drawn at ${result.position[1].toFixed(2)} m, without a message`);
    if (actor.mark || actor.pose === "walk") return [];
    const distance = outside(part, result.position), spot = plannedSpot(parts, actor);
    if (!result.unplaced && distance > REACH && Math.min(part.dimensions[0], part.dimensions[2]) < 6) return found("left-landmark", `Beside ${part.name}`, `Drawn ${distance.toFixed(1)} m away, without a message`);
    if (!result.unplaced || !spot) return [];
    const alone = drawn.every((other, position) => position === index || Math.hypot(other.position[0] - spot[0], other.position[2] - spot[2]) > PERSON * 2)
      && actors.filter((item) => item.partId === actor.partId && item.placement === actor.placement).length === 1;
    return alone && isFree(parts, actor.pose, spot) ? found("left-free-place", `At ${actor.placement} of ${part.name}, which is level and clear`, `Reported as not placed there, drawn ${Math.hypot(result.position[0] - spot[0], result.position[2] - spot[2]).toFixed(1)} m from it`) : [];
  });
}
