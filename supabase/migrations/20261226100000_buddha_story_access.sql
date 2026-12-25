-- Buddha Story gets its own switch at /admin instead of sharing Movie Recap's.
-- The column and the has_feature() branch exist since 20261214152438.

-- Accounts that reach it through Movie Recap today keep it.
update profiles set can_use_buddha_story_studio = true where can_use_movie_recap;

alter policy visual_continuity_projects_feature_gate on public.visual_continuity_projects
  using (has_feature('buddha_story_studio')) with check (has_feature('buddha_story_studio'));
alter policy blocking_projects_feature_gate on public.blocking_projects
  using (has_feature('buddha_story_studio')) with check (has_feature('buddha_story_studio'));
