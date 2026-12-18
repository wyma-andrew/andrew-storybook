alter table tiktok_videos add column moving_since timestamptz not null default now();
