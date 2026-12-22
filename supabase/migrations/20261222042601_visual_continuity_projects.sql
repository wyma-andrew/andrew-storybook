create table public.visual_continuity_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  revision integer not null default 0 check (revision >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index visual_continuity_projects_owner_updated_idx on public.visual_continuity_projects (owner_id, updated_at desc);
alter table public.visual_continuity_projects enable row level security;
create policy visual_continuity_projects_own on public.visual_continuity_projects for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy visual_continuity_projects_feature_gate on public.visual_continuity_projects as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
