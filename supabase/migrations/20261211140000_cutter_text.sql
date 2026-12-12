alter table cutter_projects
  add column text_value text not null default '',
  add column text_size double precision not null default 5 check (text_size between 1 and 20),
  add column text_opacity double precision not null default 1 check (text_opacity between 0.1 and 1),
  add column text_box boolean not null default false,
  add column text_x double precision not null default 50 check (text_x between 0 and 100),
  add column text_y double precision not null default 10 check (text_y between 0 and 100);
