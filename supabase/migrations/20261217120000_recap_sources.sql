create table recap_sources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  url text not null,
  title text not null default '',
  note text not null default '',
  used boolean not null default false,
  created_at timestamptz not null default now(),
  unique (owner_id, url)
);

create index recap_sources_owner_created_idx on recap_sources (owner_id, created_at desc);

alter table recap_sources enable row level security;

create policy recap_sources_select_own on recap_sources for select
  using (owner_id = auth.uid());
create policy recap_sources_insert_own on recap_sources for insert
  with check (owner_id = auth.uid());
create policy recap_sources_update_own on recap_sources for update
  using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy recap_sources_delete_own on recap_sources for delete
  using (owner_id = auth.uid());

create policy recap_sources_feature_gate on recap_sources as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
