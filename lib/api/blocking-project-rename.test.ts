import { beforeEach, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ row: {} as Record<string, unknown> }));
vi.mock("@/lib/api/auth-guard", () => ({ requireFeature: async () => ({ user: { id: "owner" } }) }));
vi.mock("@/lib/supabase/route", () => ({
  supabaseRoute: async () => ({
    from: () => {
      let id = "";
      let patch: Record<string, unknown> = {};
      const query = {
        update: (value: Record<string, unknown>) => { patch = value; return query; },
        eq: (_key: string, value: string) => { id = value; return query; },
        select: () => query,
        maybeSingle: async () => ({ data: mocks.row.id === id ? Object.assign(mocks.row, patch) : null, error: null }),
      };
      return query;
    },
  }),
}));

import { updateBlockingProject } from "./blocking-project-routes";

const rename = (id: string, name: unknown) =>
  updateBlockingProject(new Request("http://localhost/api", { method: "PATCH", body: JSON.stringify({ name }) }), id, "visual_continuity_projects");

beforeEach(() => { mocks.row = { id: "one", name: "Old", revision: 7, state: { script: "Kept" } }; });

it("renames without raising the revision or touching the state", async () => {
  expect((await rename("one", "  New title ")).status).toBe(200);
  expect(mocks.row).toMatchObject({ name: "New title", revision: 7, state: { script: "Kept" } });
});

it("rejects an empty or too long title and a missing project", async () => {
  for (const name of ["  ", "x".repeat(121), 5, null]) expect((await rename("one", name)).status).toBe(400);
  expect(mocks.row.name).toBe("Old");
  expect((await rename("missing", "New")).status).toBe(404);
});
