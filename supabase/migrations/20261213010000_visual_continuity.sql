
create table continuity_settings (
 id uuid primary key default gen_random_uuid(),
 v1_id uuid references movie_recap_projects(id) on delete cascade,
 v2_id uuid references recap_v2_projects(id) on delete cascade,
 auto_analysis boolean not null default false,
 warning_seconds double precision not null default 4.5 check (warning_seconds > 0 and warning_seconds <= 3600),
 check (num_nonnulls(v1_id,v2_id)=1),
 unique(v1_id), unique(v2_id)
);
alter table continuity_settings enable row level security;
create policy own_settings on continuity_settings for all using (
 exists(select 1 from movie_recap_projects p where p.id=v1_id) or
 exists(select 1 from recap_v2_projects p where p.id=v2_id)
) with check (
 exists(select 1 from movie_recap_projects p where p.id=v1_id) or
 exists(select 1 from recap_v2_projects p where p.id=v2_id)
);
create table continuity_runs (
 id uuid primary key default gen_random_uuid(),
 settings_id uuid not null references continuity_settings(id) on delete cascade,
 object_key text not null,
 warning_seconds double precision not null check(warning_seconds > 0 and warning_seconds <= 3600),
 status text not null default 'queued' check(status in ('queued','running','done','failed')),
 stage text not null default 'Queued',
 progress double precision,
 error text,
 report jsonb,
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now()
);
create unique index continuity_one_active on continuity_runs(settings_id,object_key) where status in ('queued','running');
create index continuity_lookup on continuity_runs(settings_id,object_key,created_at desc);
alter table continuity_runs enable row level security;
create policy own_runs_read on continuity_runs for select using (exists(select 1 from continuity_settings s where s.id=settings_id));
create policy own_runs_insert on continuity_runs for insert with check (
 status='queued' and report is null and exists(
 select 1 from continuity_settings s where s.id=settings_id and (
 exists(select 1 from movie_recap_projects p where p.id=s.v1_id and p.render_output_object_key=object_key) or
 exists(select 1 from recap_v2_projects p where p.id=s.v2_id and p.render_output_object_key=object_key) or
 exists(select 1 from movie_recap_episodes e where e.project_id=s.v1_id and e.output_object_key=object_key) or
 exists(select 1 from recap_v2_episodes e where e.project_id=s.v2_id and e.output_object_key=object_key)
 )));
