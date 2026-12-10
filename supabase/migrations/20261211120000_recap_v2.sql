-- Recap V2 starts as a copy of Movie Recap with its own tables, so it can change
-- without touching Movie Recap. Logo templates stay shared. See history/recap-v2.md.
create table recap_v2_projects (like movie_recap_projects including all);
alter table recap_v2_projects
  add constraint recap_v2_projects_owner_id_fkey foreign key (owner_id) references auth.users(id) on delete cascade,
  add constraint recap_v2_projects_logo_template_id_fkey foreign key (logo_template_id) references movie_recap_logo_templates(id) on delete set null;

create table recap_v2_episodes (like movie_recap_episodes including all);
alter table recap_v2_episodes
  add constraint recap_v2_episodes_project_id_fkey foreign key (project_id) references recap_v2_projects(id) on delete cascade;

create table recap_v2_social_posts (like movie_recap_social_posts including all);
alter table recap_v2_social_posts
  add constraint recap_v2_social_posts_project_id_fkey foreign key (project_id) references recap_v2_projects(id) on delete cascade,
  add constraint recap_v2_social_posts_episode_id_fkey foreign key (episode_id) references recap_v2_episodes(id) on delete cascade,
  add constraint recap_v2_social_posts_created_by_fkey foreign key (created_by) references auth.users(id) on delete set null;

alter table recap_v2_projects enable row level security;
alter table recap_v2_episodes enable row level security;
alter table recap_v2_social_posts enable row level security;

create policy recap_v2_projects_select_own on recap_v2_projects for select using (owner_id = auth.uid());
create policy recap_v2_projects_insert_own on recap_v2_projects for insert with check (owner_id = auth.uid());
create policy recap_v2_projects_update_own on recap_v2_projects for update using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy recap_v2_projects_delete_own on recap_v2_projects for delete using (owner_id = auth.uid());

create policy recap_v2_episodes_own on recap_v2_episodes for all
  using (exists (select 1 from recap_v2_projects p where p.id = recap_v2_episodes.project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from recap_v2_projects p where p.id = recap_v2_episodes.project_id and p.owner_id = auth.uid()));

create policy recap_v2_social_posts_own on recap_v2_social_posts for all
  using (exists (select 1 from recap_v2_projects p where p.id = recap_v2_social_posts.project_id and p.owner_id = auth.uid()))
  with check (exists (select 1 from recap_v2_projects p where p.id = recap_v2_social_posts.project_id and p.owner_id = auth.uid()));

create policy recap_v2_projects_feature_gate on recap_v2_projects as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
create policy recap_v2_episodes_feature_gate on recap_v2_episodes as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
create policy recap_v2_social_posts_feature_gate on recap_v2_social_posts as restrictive for all
  using (has_feature('movie_recap')) with check (has_feature('movie_recap'));
