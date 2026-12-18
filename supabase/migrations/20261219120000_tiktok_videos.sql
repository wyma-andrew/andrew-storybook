create table tiktok_videos (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  project_id uuid references movie_recap_projects(id) on delete set null,
  title text not null,
  status text not null default 'moving' check (status in ('moving', 'ready', 'failed')),
  error text,
  source_video_key text not null,
  source_cover_key text,
  video_object_key text not null unique,
  cover_object_key text unique,
  size_bytes bigint,
  duration_seconds double precision,
  created_at timestamptz not null default now()
);

create index tiktok_videos_owner_created_idx on tiktok_videos (owner_id, created_at desc);
create index tiktok_videos_project_idx on tiktok_videos (project_id) where project_id is not null;

alter table tiktok_videos enable row level security;

create policy tiktok_videos_select_own on tiktok_videos for select
  using (owner_id = auth.uid());
create policy tiktok_videos_insert_own on tiktok_videos for insert
  with check (owner_id = auth.uid());
create policy tiktok_videos_update_own on tiktok_videos for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy tiktok_videos_delete_own on tiktok_videos for delete
  using (owner_id = auth.uid());

create policy tiktok_videos_feature_gate on tiktok_videos as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
