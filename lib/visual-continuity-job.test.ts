import { beforeEach, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ spawn: vi.fn(), from: vi.fn() }));
vi.mock("node:child_process", () => ({ spawn: mocks.spawn }));
vi.mock("./supabase/server", () => ({ supabaseAdmin: () => ({ from: mocks.from }) }));
import { autoContinuity, dispatchContinuity } from "./visual-continuity-job";

beforeEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });
it("dispatches an independent Actions job", async () => {
  vi.stubEnv("RECAP_JOB_RUNNER", "github");
  vi.stubEnv("GITHUB_DISPATCH_TOKEN", "test");
  vi.stubEnv("GITHUB_DISPATCH_REPO", "owner/repo");
  const request = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 204 }));
  await dispatchContinuity("run-id");
  expect(request.mock.calls[0][0]).toContain("continuity-job.yml/dispatches");
  expect(JSON.parse(String(request.mock.calls[0][1]?.body)).inputs).toEqual({ run_id: "run-id" });
});
it("surfaces dispatch failure to the analysis caller", async () => {
  vi.stubEnv("RECAP_JOB_RUNNER", "github");
  vi.stubEnv("GITHUB_DISPATCH_TOKEN", "test");
  vi.stubEnv("GITHUB_DISPATCH_REPO", "owner/repo");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 503 }));
  await expect(dispatchContinuity("run-id")).rejects.toThrow("503");
});
it("detaches the local worker with the run identity", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("RECAP_JOB_RUNNER", "github");
  const child = { unref: vi.fn(), once: vi.fn((event, callback) => { if (event === "spawn") queueMicrotask(callback); }) };
  mocks.spawn.mockReturnValue(child);
  await dispatchContinuity("local-id");
  expect(mocks.spawn.mock.calls[0][1]).toContain("local-id");
  expect(mocks.spawn.mock.calls[0][2]).toMatchObject({ detached: true, stdio: "ignore" });
  expect(child.unref).toHaveBeenCalled();
});

it("supports explicit Actions dispatch from development and explains a missing workflow", async () => {
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("CONTINUITY_JOB_RUNNER", "github");
  vi.stubEnv("GITHUB_DISPATCH_TOKEN", "test");
  vi.stubEnv("GITHUB_DISPATCH_REPO", "owner/repo");
  vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response(null, { status: 404 }));
  await expect(dispatchContinuity("run-id")).rejects.toThrow("continuity-job.yml");
});

it("keeps automatic analysis off until enabled", async () => {
  const maybeSingle = vi.fn().mockResolvedValue({ data: { auto_analysis: false } });
  const eq = vi.fn().mockReturnValue({ maybeSingle });
  mocks.from.mockReset().mockReturnValue({ select: () => ({ eq }) });
  await autoContinuity("v2", "project", "output");
  expect(mocks.from).toHaveBeenCalledTimes(1);
  expect(mocks.from).toHaveBeenCalledWith("continuity_settings");
});
it("records auto dispatch failure only on the analysis run", async () => {
  vi.stubEnv("RECAP_JOB_RUNNER", "github");
  vi.stubEnv("GITHUB_DISPATCH_TOKEN", "");
  const update = vi.fn();
  const filter = { eq: vi.fn() };
  filter.eq.mockReturnValue(filter);
  update.mockReturnValue(filter);
  mocks.from.mockReset()
    .mockReturnValueOnce({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: "settings", auto_analysis: true, warning_seconds: 4.5 } }) }) }) })
    .mockReturnValueOnce({ insert: () => ({ select: () => ({ single: async () => ({ data: { id: "run" }, error: null }) }) }) })
    .mockReturnValueOnce({ update });
  await expect(autoContinuity("v1", "project", "output")).resolves.toBeUndefined();
  expect(update).toHaveBeenCalledWith(expect.objectContaining({ status: "failed", stage: "Dispatch failed" }));
  expect(mocks.from.mock.calls.map(call => call[0])).toEqual(["continuity_settings", "continuity_runs", "continuity_runs"]);
});
