import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const installed = ["initdb", "pg_ctl", "psql"].every((tool) => spawnSync(tool, ["--version"]).status === 0);
const [owner, other, outsider] = ["1", "2", "3"].map((digit) => `${digit.repeat(8)}-0000-4000-8000-000000000000`);

// The parts of Supabase the migrations rely on.
const SUPABASE = `
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema auth; create schema storage; create schema extensions;
create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', created_at timestamptz default now());
create function auth.jwt() returns jsonb language sql stable as $$ select nullif(current_setting('request.jwt.claims', true), '')::jsonb $$;
create function auth.uid() returns uuid language sql stable as $$ select (auth.jwt() ->> 'sub')::uuid $$;
create table storage.buckets (id text primary key, name text, public boolean default false, file_size_limit bigint, allowed_mime_types text[]);
create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
grant usage on schema public, auth, storage to anon, authenticated, service_role;
grant all on storage.objects, storage.buckets to anon, authenticated, service_role;
alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

/** Runs every migration in a temporary Postgres on this computer, then acts as three test accounts. */
describe.skipIf(!installed)("database access policies", () => {
  let folder = "";
  const psql = (args: string[], input?: string) => spawnSync("psql", ["-h", folder, "-U", "postgres", "-v", "ON_ERROR_STOP=1", "-qAt", ...args], { input, encoding: "utf8" });
  const admin = (sql: string) => { const { status, stdout, stderr } = psql([], sql); if (status) throw Error(stderr); return stdout.trim(); };
  const as = (user: string | null, sql: string) => {
    const { status, stdout, stderr } = psql([], `begin; set local role ${user ? "authenticated" : "anon"}; set local request.jwt.claims = '${user ? JSON.stringify({ sub: user }) : ""}'; ${sql}; commit;`);
    return status ? stderr.match(/ERROR:\s+(.*)/)?.[1] : stdout.trim();
  };

  beforeAll(() => {
    folder = mkdtempSync(join(tmpdir(), "policies-"));
    execFileSync("initdb", ["-D", join(folder, "data"), "-U", "postgres", "-A", "trust"], { stdio: "ignore" });
    execFileSync("pg_ctl", ["-D", join(folder, "data"), "-o", `-k ${folder} -c listen_addresses=''`, "-l", join(folder, "log"), "-w", "start"], { stdio: "ignore" });
    const migrations = join(process.cwd(), "supabase/migrations");
    const all = join(folder, "all.sql");
    writeFileSync(all, [SUPABASE, ...readdirSync(migrations).sort().map((file) => readFileSync(join(migrations, file), "utf8"))].join("\n;\n"));
    const { status, stderr } = psql(["-f", all]);
    if (status) throw Error(stderr);
    for (const [id, name] of [[owner, "owner"], [other, "other"], [outsider, "outsider"]]) admin(`insert into auth.users (id, email) values ('${id}', '${name}@example.test'); insert into profiles (id, email) values ('${id}', '${name}@example.test') on conflict do nothing;`);
    admin(`update profiles set can_use_buddha_story_studio = id <> '${outsider}', can_use_movie_recap = true, is_admin = false;`);
    for (const [index, id] of [owner, other, outsider].entries()) {
      admin(`insert into visual_continuity_projects (owner_id, name) values ('${id}', 'project ${index}'); insert into storage.objects (bucket_id, name) values ('studio-references', '${id}/p/a.jpg');`);
    }
  }, 60_000);
  afterAll(() => {
    spawnSync("pg_ctl", ["-D", join(folder, "data"), "-m", "immediate", "stop"]);
    if (folder) rmSync(folder, { recursive: true, force: true });
  });

  it("shows and changes only the user's own projects", () => {
    expect(as(owner, "select name from visual_continuity_projects")).toBe("project 0");
    expect(as(owner, "update visual_continuity_projects set name = 'renamed' returning owner_id")).toBe(owner);
    expect(as(owner, `delete from visual_continuity_projects where owner_id = '${other}' returning id`)).toBe("");
    expect(admin("select name from visual_continuity_projects order by name")).toBe("project 1\nproject 2\nrenamed");
    expect(as(owner, `insert into visual_continuity_projects (owner_id, name) values ('${other}', 'planted')`)).toContain("row-level security");
    expect(as(owner, `update visual_continuity_projects set owner_id = '${other}'`)).toContain("row-level security");
    expect(as(owner, "insert into visual_continuity_projects (name) values ('second') returning owner_id")).toBe(owner);
  });

  it("shows nothing without the feature or a session, and nobody can grant it to themselves", () => {
    for (const user of [outsider, null]) {
      expect(as(user, "select count(*) from visual_continuity_projects")).toBe("0");
      expect(as(user, "insert into visual_continuity_projects (name) values ('x')")).toMatch(/row-level security|null value/);
    }
    as(outsider, "update profiles set can_use_buddha_story_studio = true, is_admin = true");
    expect(admin(`select can_use_buddha_story_studio, is_admin from profiles where id = '${outsider}'`)).toBe("f|f");
    expect(as(outsider, "select count(*) from profiles")).toBe("1");
  });

  it("keeps private images in their owner's folder", () => {
    const file = (user: string) => `insert into storage.objects (bucket_id, name) values ('studio-references', '${user}/p/b.jpg') returning name`;
    expect(as(owner, "select name from storage.objects")).toBe(`${owner}/p/a.jpg`);
    expect(as(owner, file(owner))).toBe(`${owner}/p/b.jpg`);
    expect(as(owner, file(other))).toContain("row-level security");
    expect(as(owner, `delete from storage.objects where name like '${other}%' returning name`)).toBe("");
    expect(as(owner, `update storage.objects set name = '${owner}/p/stolen.jpg' where name like '${other}%' returning name`)).toBe("");
    expect(as(null, "select count(*) from storage.objects")).toBe("0");
    expect(admin("select public from storage.buckets where id = 'studio-references'")).toBe("f");
  });
});
