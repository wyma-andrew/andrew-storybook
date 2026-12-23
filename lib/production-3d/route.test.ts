import { expect, it, vi } from "vitest";
import type { BlockingProject } from "../3d-blocking-project";

const mock = vi.hoisted(() => ({ job: vi.fn(), row: {} as Record<string, unknown>, files: new Map<string, Uint8Array>() }));
vi.mock("@/lib/api/auth-guard", () => ({ requireFeature: async () => ({ user: { id: "owner" } }) }));
vi.mock("@/lib/dhamma-codex", () => ({ dhammaCodexConfig: async () => ({}), runProductionJob: mock.job }));
vi.mock("@/lib/supabase/route", () => ({ supabaseRoute: async () => ({
  from: () => {
    const filters: [string, unknown][] = [];
    let patch: Record<string, unknown> | undefined;
    const query = {
      select: () => query,
      eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
      update: (value: Record<string, unknown>) => { patch = value; return query; },
      maybeSingle: async () => {
        if (!filters.every(([key, value]) => mock.row[key] === value)) return { data: null, error: null };
        if (patch) Object.assign(mock.row, structuredClone(patch));
        return { data: structuredClone(mock.row), error: null };
      },
    };
    return query;
  },
  storage: { from: () => ({
    upload: async (path: string, bytes: Uint8Array) => { mock.files.set(path, bytes); return { error: null }; },
    download: async (path: string) => ({ data: { arrayBuffer: async () => mock.files.get(path) }, error: null }),
    remove: async (paths: string[]) => { paths.forEach((path) => mock.files.delete(path)); },
    createSignedUrl: async (path: string, _expires: number, options?: { download: string }) => ({ data: { signedUrl: `https://storage.example/${path}?download=${options?.download ?? ""}` }, error: null }),
  }) },
}) }));

import { POST } from "@/app/api/visual-continuity/production/route";
import { EMPTY_BLOCKING_STATE } from "../3d-blocking-project";
import { productionFrom } from "./model";

it("saves a full generic story with private masters, version pinning and final image", async () => {
  mock.row = { id: "project", name: "Story", updated_at: "", revision: 0, state: structuredClone(EMPTY_BLOCKING_STATE) };
  let project = mock.row as unknown as BlockingProject;
  const run = async (action: string, details: Record<string, unknown> = {}) => {
    const response = await POST(new Request("http://localhost/api", {
      method: "POST", body: JSON.stringify({ projectId: "project", revision: project.revision, action, ...details }),
    }));
    const payload = await response.json();
    expect(response.status, JSON.stringify(payload)).toBe(200);
    project = payload.project;
    return productionFrom(project.state);
  };
  const image = Buffer.from([0xff, 0xd8, 0xff, 0xd9]).toString("base64");
  await run("save-script", { script: "A traveler walks to a forest clearing." });
  mock.job.mockResolvedValueOnce({
    characters: [{ existingId: "", knownIdentity: "", name: "Traveler", age: "40", facialFeatures: "Oval face", bodyProportions: "Average", hairstyle: "Black hair", skinTone: "Brown", clothing: "Cotton robe" }],
    locations: [{ existingId: "", name: "Clearing", description: "Trees and packed dirt" }], props: [],
  });
  const assets = await run("assets");
  expect(assets.workspace?.step).toBe("Assets");
  const locationWorkspace = await run("workspace", { step: "Locations" });
  expect(locationWorkspace.workspace?.step).toBe("Locations");
  const locationId = assets.locations[0].id;
  const characterId = assets.characters[0].id;
  await run("upload-master", { locationId, image, direction: "Front" });
  await run("upload-master", { locationId, image, direction: "Left" });
  await run("upload-character", { characterId, image });
  mock.job.mockResolvedValueOnce({ setting: "exterior", bounds: [12, 5, 12], parts: [] });
  const draft = await run("analyze", { locationId });
  expect(draft.locations[0].candidate?.space.parts[0].kind).toBe("ground");
  expect(mock.job.mock.calls.at(-1)?.[4]).toEqual([image, image]);
  const approved = await run("approve", { locationId });
  const versionId = approved.locations[0].versions[0].id;
  await run("upload-material", { locationId, versionId, image });
  mock.job.mockResolvedValueOnce({ scenes: [{ locationId, action: "Traveler walks", dialogue: "", lighting: "", actors: [{ characterId, partId: "ground", pose: "walk", placement: "on", facingId: "" }], shots: [{ type: "wide", action: "Traveler walks through clearing", focusId: characterId, shoulderId: "" }] }] });
  const planned = await run("scenes");
  const sceneId = planned.scenes[0].id;
  const shotId = planned.scenes[0].shots[0].id;
  expect(planned.workspace).toEqual({ step: "Storyboard", shotId, previewTab: "blocking" });
  const uploaded = await run("upload-result", { sceneId, shotId, image });
  expect(uploaded.workspace?.previewTab).toBe("final");
  const selected = await run("workspace", { step: "Storyboard", shotId, previewTab: "blocking" });
  expect(selected.workspace).toEqual({ step: "Storyboard", shotId, previewTab: "blocking" });
  const download = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "image-url", path: uploaded.scenes[0].shots[0].result?.path, downloadName: "final.jpg" }) }));
  expect(download.status).toBe(200);
  expect((await download.json()).url).toContain("download=final.jpg");
  const unicodeDownload = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "image-url", path: uploaded.scenes[0].shots[0].result?.path, downloadName: "2-မြတ်စွာဘုရား.jpg" }) }));
  expect(unicodeDownload.status).toBe(200);
  expect(new URL((await unicodeDownload.json()).url).searchParams.get("download")).toBe("2-မြတ်စွာဘုရား.jpg");
  expect(uploaded.scenes[0].shots[0].result?.path).toMatch(/^owner\/project\//);
  await run("edit-location-part", { locationId, partId: "ground", dimensions: [14, 0.1, 14] });
  const versions = await run("approve", { locationId });
  expect(versions.scenes[0].versionId).toBe(versionId);
  expect(versions.locations[0].versions).toHaveLength(2);
  const stale = await POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ projectId: "project", revision: 0, action: "save-script", script: "Stale" }) }));
  expect(stale.status).toBe(409);
  const restaged = await run("restage", { sceneId });
  expect(restaged.scenes[0].versionId).toBe(restaged.locations[0].versions[1].id);
});
