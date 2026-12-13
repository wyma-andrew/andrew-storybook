alter table public.movie_recap_projects
  add column timing_mode text not null default 'default'
  check (timing_mode in ('default', 'customize'));
