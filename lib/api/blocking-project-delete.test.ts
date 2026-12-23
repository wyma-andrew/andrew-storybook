import { expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  projects: new Set(["production", "lab"]),
  files: new Set(["owner/production/master.jpg", "owner/production/final.jpg", "owner/other/keep.jpg", "another/production/keep.jpg"]),
  removed: vi.fn(),
}));
vi.mock("@/lib/api/auth-guard", () => ({
  requireFeature: async () => ({ user: { id: "owner" } }),
}));
vi.mock("@/lib/supabase/route", () => ({
  supabaseRoute: async () => ({
    from: () => {
      let id = "";
      let deleting = false;
      const query = {
        select: () => query,
        eq: (_key: string, value: string) => { id = value; return query; },
        delete: () => { deleting = true; return query; },
        maybeSingle: async () => {
          if (!mocks.projects.has(id)) return { data: null, error: null };
          if (deleting) mocks.projects.delete(id);
          return { data: { id }, error: null };
        },
      };
      return query;
    },
    storage: {
      from: () => ({
        list: async (folder: string) => ({
          data: [...mocks.files].filter((path) => path.startsWith(folder + "/")).map((path) => ({ id: path, name: path.split("/").at(-1) })),
          error: null,
        }),
        remove: async (paths: string[]) => {
          mocks.removed(paths);
          paths.forEach((path) => mocks.files.delete(path));
          return { error: null };
        },
      }),
    },
  }),
}));

import { deleteBlockingProject } from "./blocking-project-routes";

it("deletes the selected production project and only its own private references", async () => {
  const response = await deleteBlockingProject("production", "visual_continuity_projects");
  expect(response.status).toBe(200);
  expect(mocks.projects.has("production")).toBe(false);
  expect(mocks.projects.has("lab")).toBe(true);
  expect([...mocks.files]).toEqual(["owner/other/keep.jpg", "another/production/keep.jpg"]);
  expect((await deleteBlockingProject("missing", "visual_continuity_projects")).status).toBe(404);
});

it("deletes a lab project without touching production storage", async () => {
  mocks.removed.mockClear();
  expect((await deleteBlockingProject("lab", "blocking_projects")).status).toBe(200);
  expect(mocks.removed).not.toHaveBeenCalled();
});
