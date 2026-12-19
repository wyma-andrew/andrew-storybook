drop table public.translate_projects, public.transcript_projects, public.splitter_projects;

create or replace function public.has_feature(feature text) returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce(
    (select case feature
       when 'stories' then can_use_stories
       when 'movie_recap' then can_use_movie_recap
       when 'voice_lab' then can_use_voice_lab
       when 'buddha_story_studio' then can_use_buddha_story_studio
       else false
     end
     from profiles where id = auth.uid()),
    false);
$$;

alter table public.profiles drop column can_use_translate;
