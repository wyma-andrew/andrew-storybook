-- One row, because every admin shares one Terminal CLI worker.
-- No policies: only the server's service role reads or writes it, after the admin check.
create table public.terminal_cli_settings (
  id boolean primary key default true check (id),
  provider text not null check (provider in ('codex', 'claude')),
  settings jsonb not null default '{}'::jsonb check (jsonb_typeof(settings) = 'object'),
  updated_at timestamptz not null default now()
);

alter table public.terminal_cli_settings enable row level security;
