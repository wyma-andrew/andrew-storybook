import { expect, it } from "vitest";
import { acceptShot, observedIssues, shotReview } from "./acceptance";
import { CASES } from "./diagnose.cases";
import { shotPrompt, shotStatus } from "./prompts.js";
import { issueCode } from "./review-issues";

const plan = (name = "standing on a platform full of sacks") => structuredClone(CASES.find((item) => item.name === name)!.production);
type Plan = ReturnType<typeof plan>;
const OFF = "Porter: planned at loading-platform, but the 3D blocking frame places them away from it. Choose another anchor or placement.";
const SMALL = "Porter: too small or too hidden to recognize in this shot. Change the camera.";
const review = (production: Plan, seen: string[] | null | undefined = [OFF], index = 0) => shotReview(production, production.scenes[0], production.scenes[0].shots[index], seen);
const accepted = (issues = [OFF], production = plan()) => { acceptShot(production, "s", "1", issues); return production; };

it("records the acceptance and changes nothing else", () => {
  const production = accepted(), expected = plan();
  expected.scenes[0].shots[0].accepted = production.scenes[0].shots[0].accepted;
  expect(production).toEqual(expected);
  expect(production.scenes[0].shots[0].accepted!.issues).toEqual([OFF]);
  expect(review(production)).toEqual({ issues: [OFF], review: true, accepted: true });
  expect(review(production, [OFF], 1).accepted).toBe(false);
});

it("ends when a new problem appears, but not when one disappears", () => {
  expect(review(accepted(), [OFF, SMALL]).accepted).toBe(false);
  expect(review(accepted([OFF, SMALL]), [SMALL]).accepted).toBe(true);
  expect(review(accepted(), [])).toEqual({ issues: [], review: false, accepted: false });
});

it("ends when something this shot shows is changed", () => {
  const after = (edit: (item: Plan) => void) => { const production = accepted(); edit(production); return review(production).accepted; };
  expect(after((item) => { item.scenes[0].shots[0].yaw = 10; })).toBe(false);
  expect(after((item) => { item.scenes[0].shots[0].action = "Sits."; })).toBe(false);
  expect(after((item) => { item.scenes[0].actors[0].placement = "left"; })).toBe(false);
  expect(after((item) => { item.scenes[0].shots[0].staging = { p: { partId: "floor", placement: "on", pose: "stand" } }; })).toBe(false);
  expect(after((item) => { item.scenes[0].versionId = "v2"; })).toBe(false);
  expect(after((item) => { item.scenes[0].shots[1].yaw = 10; })).toBe(true);
  expect(after((item) => { item.scenes[0].shots[0].result = { path: "final.jpg", direction: "" }; })).toBe(true);
  expect(after((item) => { item.scenes[0].shots[0].master = true; })).toBe(true);
});

it("survives the database putting the fields in another order", () => {
  const reversed = (value: unknown): unknown => Array.isArray(value) ? value.map(reversed) : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).reverse().map(([key, item]) => [key, reversed(item)])) : value;
  expect(review(reversed(accepted()) as Plan).accepted).toBe(true);
});

it("includes conflicts that need no frame", () => {
  const production = plan("a gesture with full hands"), { issues } = review(production, []);
  expect(issues!.map((message) => issueCode(message)?.code)).toEqual(["hands-busy"]);
  expect(review(accepted([OFF], production), []).accepted).toBe(false);
  expect(review(accepted(issues!, production), []).accepted).toBe(true);
  const [scene] = production.scenes;
  expect(shotReview(production, scene, scene.shots[0], undefined)).toEqual({ issues: undefined, review: undefined, accepted: false });
});

it("never accepts a frame that could not be drawn", () => {
  expect(observedIssues(null)).toBeNull();
  expect(review(accepted(), null)).toEqual({ issues: null, review: true, accepted: false });
  const broken = plan();
  broken.locations[0].versions = [];
  expect(() => accepted([OFF], broken)).toThrow("cannot be drawn");
  for (const issues of [[], undefined, [3], ["The 3D frame could not be drawn."]]) expect(() => acceptShot(plan(), "s", "1", issues)).toThrow("Nothing");
  expect(() => acceptShot(plan(), "s", "nowhere", [OFF])).toThrow("not found");
});

it("names the acceptance instead of claiming the checks passed", () => {
  for (const final of [true, false]) expect(shotStatus({ located: true, review: true, accepted: true, final })).toBe("Accepted by user");
  expect(shotStatus({ located: true, review: true, accepted: false, final: true })).toBe("Needs review");
  const { space } = plan().locations[0].versions[0], shot = plan().scenes[0].shots[0];
  const observation = { objects: [], actors: [], review: [OFF] } as unknown as Parameters<typeof shotPrompt>[0]["observation"];
  const given = { shot, space, observation, attachments: [] };
  expect(shotPrompt(given)).toMatch(/^REVIEW REQUIRED/);
  expect(shotPrompt({ ...given, accepted: true })).toBe(shotPrompt(given).replace(/^REVIEW REQUIRED.*\n/, ""));
});
