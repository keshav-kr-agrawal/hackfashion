-- Ek Jaisa schema. It exists to settle four arguments: who agreed to what, what was
-- spent, what the API actually returned, and what the organizer decided.

create table organizer (
  id            uuid primary key default gen_random_uuid(),
  email         text not null unique,
  name          text not null,
  password_hash text not null,
  is_admin      boolean not null default false,
  created_at    timestamptz not null default now()
);

create table session (
  token_hash   text primary key,
  organizer_id uuid not null references organizer on delete cascade,
  expires_at   timestamptz not null
);

create table "group" (
  id               uuid primary key default gen_random_uuid(),
  organizer_id     uuid not null references organizer,
  name             text not null check (length(name) between 1 and 120),
  event_date       date,
  status           text not null default 'collecting'
                   check (status in ('draft','collecting','rendering','decided','ordered','archived')),
  -- Read-only board link. The version is bumped to revoke every link sent so far.
  share_version    int not null default 1,
  share_enabled    boolean not null default false,
  share_expires_at timestamptz,
  created_at       timestamptz not null default now()
);

create table member (
  id           uuid primary key default gen_random_uuid(),
  group_id     uuid not null references "group",
  display_name text not null,
  phone        text,
  size_label   text,          -- typed by the organizer, never derived from anything
  position     int not null default 0,
  state        text not null default 'invited'
               check (state in ('invited','consented','photo_ready','rendering','ready','failed','removed')),
  state_note   text,
  created_at   timestamptz not null default now(),
  deleted_at   timestamptz
);
create index member_group on member (group_id, position);

create table invite_token (
  id         uuid primary key default gen_random_uuid(),
  member_id  uuid not null references member,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at    timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index invite_token_one_live on invite_token (member_id) where revoked_at is null;

-- The exact words a member agreed to. Append only.
create table consent_text (
  version    text primary key,
  wording    text not null,
  created_at timestamptz not null default now()
);

create table consent_event (
  id          uuid primary key default gen_random_uuid(),
  member_id   uuid not null references member,
  version     text not null references consent_text,
  wording     text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz,
  ip          text,
  user_agent  text
);
create index consent_event_member on consent_event (member_id);

create function refuse_change() returns trigger language plpgsql as $$
begin raise exception '% rows are append only', tg_table_name; end $$;
create trigger consent_text_immutable before update or delete on consent_text
  for each row execute function refuse_change();

create table photo (
  id               uuid primary key default gen_random_uuid(),
  member_id        uuid not null references member,
  consent_event_id uuid not null references consent_event,
  storage_key      text not null,
  width            int not null,
  height           int not null,
  bytes            int not null,
  sha256           text not null,
  exif_stripped    boolean not null default true,
  created_at       timestamptz not null default now(),
  delete_after     timestamptz not null,
  check (delete_after <= created_at + interval '35 days')
);
create unique index photo_one_per_member on photo (member_id);

create table design (
  id                  uuid primary key default gen_random_uuid(),
  slug                text unique,                       -- set for the shipped catalogue only
  organizer_id        uuid references organizer,         -- set for an organizer's own upload
  name                text not null,
  title_for_api       text not null check (length(title_for_api) between 1 and 120),
  price_inr           int check (price_inr >= 0),
  fabric_note         text,
  garment_storage_key text not null,
  licence_source      text not null,
  status              text not null default 'ready' check (status in ('ready','rejected_by_api','retired')),
  created_at          timestamptz not null default now(),
  check (slug is not null or organizer_id is not null)
);

create table group_design (
  group_id  uuid not null references "group",
  design_id uuid not null references design,
  position  int not null default 0,
  primary key (group_id, design_id)
);

-- An img_... id from POST /images. Opaque text, dead 24 hours after upload.
create table clothsy_image (
  id               uuid primary key default gen_random_uuid(),
  photo_id         uuid references photo on delete cascade,
  design_id        uuid references design on delete cascade,
  clothsy_image_id text not null,
  uploaded_at      timestamptz not null default now(),
  expires_at       timestamptz not null,
  check ((photo_id is null) <> (design_id is null))
);

create table render (
  id                 uuid primary key default gen_random_uuid(),
  group_id           uuid not null references "group",
  member_id          uuid not null references member,
  design_id          uuid not null references design,
  consent_event_id   uuid not null references consent_event,
  photo_id           uuid references photo on delete set null,
  epoch              int not null default 1,
  source             text not null default 'api' check (source in ('api','replay')),
  replay_of          uuid references render on delete cascade,
  idempotency_key    text not null unique check (idempotency_key ~ '^[A-Za-z0-9_-]{8,128}$'),
  status             text not null default 'queued'
                     check (status in ('queued','starting','polling','success','failed','cancelled','expired')),
  clothsy_tryon_id   text,
  result_storage_key text,
  result_type        text,
  error_code         text,
  error_message      text,
  credits_reserved   int not null default 1 check (credits_reserved in (0,1)),
  credits_spent      int not null default 0 check (credits_spent in (0,1)),
  attempts           int not null default 0,
  queue_position     bigint generated always as identity,
  queued_at          timestamptz not null default now(),
  started_at         timestamptz,
  finished_at        timestamptz,
  delete_after       timestamptz,
  unique (member_id, design_id, epoch),
  -- A result that exists only at Clothsy dies in 24 hours, so it is not a success yet.
  check (status <> 'success' or result_storage_key is not null),
  check (source <> 'replay' or (credits_reserved = 0 and credits_spent = 0 and replay_of is not null))
);
create unique index render_one_active on render (member_id, design_id)
  where status in ('queued','starting','polling');
create index render_queue on render (queue_position) where status in ('queued','starting','polling');
create index render_group on render (group_id);

create table decision (
  id         uuid primary key default gen_random_uuid(),
  group_id   uuid not null references "group",
  design_id  uuid not null references design,
  decided_by uuid not null references organizer,
  decided_at timestamptz not null default now(),
  note       text
);
create index decision_group on decision (group_id, decided_at desc);

create table order_sheet (
  id                uuid primary key default gen_random_uuid(),
  group_id          uuid not null references "group",
  decision_id       uuid not null references decision,
  version           int not null,
  -- What was agreed at the time of issue. Later edits to the roster do not rewrite it.
  -- Never holds a phone number.
  snapshot          jsonb not null,
  public_token_hash text not null unique,
  expires_at        timestamptz not null,
  revoked_at        timestamptz,
  created_at        timestamptz not null default now(),
  unique (group_id, version)
);

-- Integers only. balance_after is what the group may still spend.
create table credit_ledger (
  id            bigint generated always as identity primary key,
  group_id      uuid not null references "group",
  render_id     uuid references render on delete set null,
  delta         int not null,
  reason        text not null check (reason in ('reserve','spend','refund','manual_topup','adjustment')),
  balance_after int not null check (balance_after >= 0),
  created_at    timestamptz not null default now(),
  check (case reason when 'reserve' then delta = -1 when 'spend' then delta = 0
                     when 'refund' then delta = 1 when 'manual_topup' then delta > 0 else true end)
);
-- A render is reserved once and settled once, whatever the worker does.
create unique index ledger_one_reserve on credit_ledger (render_id) where reason = 'reserve';
create unique index ledger_one_settle on credit_ledger (render_id) where reason in ('spend','refund');
create index ledger_group on credit_ledger (group_id);

create function require_reservation() returns trigger language plpgsql as $$
begin
  if new.source = 'api'
     and exists (select 1 from render where id = new.id)
     and not exists (select 1 from credit_ledger where render_id = new.id and reason = 'reserve') then
    raise exception 'render % has no reserved credit', new.id;
  end if;
  return null;
end $$;
create constraint trigger render_needs_reservation after insert on render
  deferrable initially deferred for each row execute function require_reservation();

create table api_call (
  id          bigint generated always as identity primary key,
  render_id   uuid references render on delete set null,
  endpoint    text not null,
  http_status int,          -- null while in flight, 0 when no response arrived
  code        text,
  latency_ms  int,
  created_at  timestamptz not null default now()
);
create index api_call_recent on api_call (endpoint, created_at);

create table queue_claim (
  id           uuid primary key default gen_random_uuid(),
  render_id    uuid not null unique references render on delete cascade,
  worker_id    text not null,
  claimed_at   timestamptz not null default now(),
  heartbeat_at timestamptz not null default now()
);

-- The hard switch. One row.
create table engine_state (
  only_row  boolean primary key default true check (only_row),
  paused    boolean not null default false,
  reason    text,
  changed_at timestamptz not null default now()
);
insert into engine_state default values;
