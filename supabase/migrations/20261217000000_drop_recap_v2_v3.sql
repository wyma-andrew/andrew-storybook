-- Recap V2 and V3 are removed (history/movie-recap.md, 2026-12-17).
drop policy own_settings on continuity_settings;
drop policy own_runs_insert on continuity_runs;

delete from continuity_settings where v1_id is null;
alter table continuity_settings drop column v2_id cascade;
alter table continuity_settings alter column v1_id set not null;

create policy own_settings on continuity_settings for all using (
  exists(select 1 from movie_recap_projects p where p.id = v1_id)
) with check (
  exists(select 1 from movie_recap_projects p where p.id = v1_id)
);
create policy own_runs_insert on continuity_runs for insert with check (
  status = 'queued' and report is null and exists(
    select 1 from continuity_settings s where s.id = settings_id and (
      exists(select 1 from movie_recap_projects p where p.id = s.v1_id and p.render_output_object_key = object_key) or
      exists(select 1 from movie_recap_episodes e where e.project_id = s.v1_id and e.output_object_key = object_key)
    )
  )
);

drop table recap_v2_social_posts, recap_v2_episodes, recap_v2_projects;
drop table recap_v3_social_posts, recap_v3_episodes, recap_v3_projects;
