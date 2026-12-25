-- Stories Lab was removed. No cascade: anything else still using these should fail loudly.
drop table public.prompt_lab_runs;
drop table public.prompt_lab_versions;
