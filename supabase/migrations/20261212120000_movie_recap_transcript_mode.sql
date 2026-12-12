-- The Transcript step's source type. Null means never chosen: the UI infers it.
alter table movie_recap_projects
  add column transcript_mode text check (transcript_mode in ('manual', 'dialog', 'auto'));
