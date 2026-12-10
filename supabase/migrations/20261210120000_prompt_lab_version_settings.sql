-- Per-version overrides of the story's Region / Style / Format / Motion /
-- Aspect. An absent key means "use the story's own setting".
alter table public.prompt_lab_versions
  add column settings jsonb not null default '{}'::jsonb;
