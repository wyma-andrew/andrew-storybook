alter table profiles add column can_use_buddha_story_studio boolean not null default false;

create or replace function has_feature(feature text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case feature
       when 'stories' then can_use_stories
       when 'movie_recap' then can_use_movie_recap
       when 'translate' then can_use_translate
       when 'voice_lab' then can_use_voice_lab
       when 'buddha_story_studio' then can_use_buddha_story_studio
       else false
     end
     from profiles where id = auth.uid()),
    false);
$$;

create table buddha_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 1 and 120),
  state jsonb not null default '{}'::jsonb check (jsonb_typeof(state) = 'object'),
  revision integer not null default 0 check (revision >= 0),
  render_id uuid,
  render_status text not null default 'idle' check (render_status in ('idle', 'running', 'completed', 'failed')),
  render_started_at timestamptz,
  render_error text,
  output_key text,
  output_revision integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index buddha_projects_owner_updated_idx on buddha_projects (owner_id, updated_at desc);

alter table buddha_projects enable row level security;
create policy buddha_projects_own on buddha_projects for all
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy buddha_projects_feature_gate on buddha_projects as restrictive for all
  using (has_feature('buddha_story_studio')) with check (has_feature('buddha_story_studio'));
