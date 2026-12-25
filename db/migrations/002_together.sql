-- Everyone standing together: the person cut out of a preview, made after it lands.
-- 'cropped' is a usable cut-out of somebody whose photo stops short of their feet.
alter table render add column cutout_state text check (cutout_state in ('ready','cropped','none'));
alter table render add column cutout_key text;
alter table render add check (coalesce(cutout_state, 'none') = 'none' or cutout_key is not null);
create index render_uncut on render (finished_at) where status = 'success' and source = 'api' and cutout_state is null;

-- A design she has seen enough of. It stays on the board but gets no more credits.
alter table group_design add column ruled_out boolean not null default false;

-- What the wearer says about her own preview. Shown to the organizer and nobody else.
create table reaction (
  member_id  uuid not null references member,
  design_id  uuid not null references design,
  verdict    text not null check (verdict in ('yes','no')),
  note       text check (length(note) <= 140),
  updated_at timestamptz not null default now(),
  primary key (member_id, design_id)
);
