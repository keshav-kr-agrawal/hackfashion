-- Photos and previews, when there is no bucket or folder to put them in. They are small and there are few.
create table stored_file (
  key        text primary key,
  bytes      bytea not null,
  created_at timestamptz not null default now()
);
