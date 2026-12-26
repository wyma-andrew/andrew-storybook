import { beforeEach, expect, it, vi } from "vitest";

const mock = vi.hoisted(() => ({ user: null as { id: string } | null, profile: {} as Record<string, unknown>, files: vi.fn(), write: vi.fn(), projects: [] as { id: string; owner_id: string; revision: number; state: unknown }[] }));
// Stands in for the row policies: a signed-in user reads only their own rows. The policies are tested in access-policies.test.ts.
vi.mock("@/lib/supabase/route", () => ({
  getSessionUser: async () => mock.user,
  supabaseRoute: async () => ({
    from: (table: string) => {
      const filters: [string, unknown][] = [];
      const rows = () => (table === "profiles" ? [{ id: mock.user?.id, ...mock.profile }] : mock.projects.filter((row) => row.owner_id === mock.user?.id))
        .filter((row) => filters.every(([key, value]) => (row as Record<string, unknown>)[key] === value));
      const query = {
        select: () => query, order: async () => ({ data: rows(), error: null }),
        eq: (key: string, value: unknown) => { filters.push([key, value]); return query; },
        update: (value: unknown) => { mock.write(value); return query; }, insert: (value: unknown) => { mock.write(value); return query; }, delete: () => { mock.write("delete"); return query; },
        maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }), single: async () => ({ data: rows()[0] ?? null, error: null }),
      };
      return query;
    },
    storage: { from: () => new Proxy({}, { get: (_target, method) => async (path: unknown) => { mock.files(method, path); return { data: { signedUrl: "https://storage.example/x" }, error: null }; } }) },
  }),
}));
vi.mock("@/lib/dhamma-codex", () => ({ dhammaCodexConfig: async () => { throw Error("No AI request in this test."); }, runProductionJob: vi.fn() }));

import { POST } from "@/app/api/visual-continuity/production/route";
import { GET as list, POST as create } from "@/app/api/visual-continuity/projects/route";
import { DELETE, GET, PATCH } from "@/app/api/visual-continuity/projects/[id]/route";
import { EMPTY_BLOCKING_STATE } from "../3d-blocking-project";

const request = (body: object) => new Request("http://localhost/api", { method: "POST", body: JSON.stringify(body) });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const everyRoute = (id: string) => [
  () => POST(request({ projectId: id, revision: 0, action: "save-script", script: "x" })),
  () => POST(request({ projectId: id, revision: 0, action: "analyze", locationId: "yard" })),
  () => POST(request({ projectId: id, revision: 0, action: "image-url", path: `other/${id}/a.jpg` })),
  () => GET(request({}), params(id)), () => PATCH(request({ name: "Mine now" }), params(id)), () => DELETE(request({}), params(id)),
];

beforeEach(() => {
  mock.user = { id: "owner" };
  mock.profile = { can_use_buddha_story_studio: true };
  mock.projects = ["owner", "other"].map((owner_id) => ({ id: `${owner_id}-project`, owner_id, revision: 0, state: structuredClone(EMPTY_BLOCKING_STATE) }));
  mock.files.mockClear();
  mock.write.mockClear();
});

it("refuses every route when signed out or without the feature", async () => {
  for (const [status, sign] of [[401, () => { mock.user = null; }], [403, () => { mock.user = { id: "owner" }; mock.profile = { can_use_movie_recap: true }; }]] as const) {
    sign();
    for (const call of [...everyRoute("owner-project"), list, () => create(request({ name: "New" }))]) expect((await call()).status).toBe(status);
  }
  expect(mock.write).not.toHaveBeenCalled();
  expect(mock.files).not.toHaveBeenCalled();
});

it("answers for another user's project as if it did not exist", async () => {
  for (const call of everyRoute("other-project")) expect((await call()).status).toBe(404);
  expect(mock.files).not.toHaveBeenCalled();
  expect((await (await list()).json()).map(({ id }: { id: string }) => id)).toEqual(["owner-project"]);
});

it("opens images of this user's project only", async () => {
  const open = (action: string, path: unknown) => POST(request({ projectId: "owner-project", revision: 0, action, path }));
  for (const action of ["image-url", "image-data"]) {
    for (const path of ["other/other-project/a.jpg", "owner/other-project/a.jpg", "owner/owner-project-2/a.jpg", "/owner/owner-project/a.jpg", "", null]) expect((await open(action, path)).status, `${action} ${path}`).toBe(400);
  }
  expect(mock.files).not.toHaveBeenCalled();
  expect((await open("image-url", "owner/owner-project/a.jpg")).status).toBe(200);
});
