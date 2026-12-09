-- IMPRES Field Performance Hub: database schema (PostgreSQL / Supabase)
--
-- Run once: Supabase dashboard → SQL Editor → paste this file → Run.
-- Safe to run again (it only creates what is missing, and upgrades older versions).
-- The app loads the demo data by itself the first time it finds the tables empty.
-- Text IDs (rep-sarah, mgr-alex) keep the demo data readable. See docs/DESIGN.md section 5.

create table if not exists regions (
  id    text primary key,
  name  text not null
);

-- Managers, reps and directors are all users; a rep points to their manager.
create table if not exists users (
  id            text primary key,
  full_name     text not null,
  email         text unique,
  role          text not null constraint users_role_check check (role in ('manager', 'rep', 'director')),
  manager_id    text references users (id),
  region_id     text references regions (id),
  division      text check (division in ('Pharma', 'Medical Devices')),
  territory     text,
  start_date    date,
  avatar_color  text,
  password_hash text            -- scrypt hash with a random salt, never the password
);

-- Rating categories are data, so a new skill needs no code change.
create table if not exists categories (
  key         text primary key,
  label       text not null,
  hint_3      text,
  hint_5      text,
  sort_order  int not null default 0,
  active      boolean not null default true
);

create table if not exists visits (
  id                 text primary key,
  rep_id             text not null references users (id),
  manager_id         text not null references users (id),
  visit_date         date not null,
  customer_type      text not null check (customer_type in ('Physician', 'Pharmacist', 'Hospital / Procurement', 'Clinic')),
  accounts_visited   text not null default '',
  strengths          text not null default '',
  development_areas  text not null default '',
  next_visit_date    date,
  created_at         timestamptz not null default now(),
  finalized_at       timestamptz,   -- locked, and visible to the rep, after this
  archived_at        timestamptz,   -- soft delete: hidden, never erased
  unique (rep_id, visit_date)       -- a field visit is one rep, one day
);

-- One row per category per visit: averages and trends are a single GROUP BY.
create table if not exists ratings (
  visit_id      text not null references visits (id),
  category_key  text not null references categories (key),
  score         smallint not null check (score between 1 and 5),
  primary key (visit_id, category_key)
);

-- Kept apart from visits so it can have stricter access (manager only).
create table if not exists visit_private_notes (
  visit_id  text primary key references visits (id),
  notes     text not null default ''
);

create table if not exists action_items (
  id              text primary key,
  rep_id          text not null references users (id),
  visit_id        text not null references visits (id),
  text            text not null,
  status          text not null default 'open' check (status in ('open', 'done')),
  created_date    date not null,
  completed_date  date,
  check ((status = 'done') = (completed_date is not null))
);

create index if not exists visits_rep_date_idx on visits (rep_id, visit_date);
create index if not exists action_items_rep_status_idx on action_items (rep_id, status);

-- Row-level security on, with no policies: Supabase's public API (anon key) can read
-- or change nothing. Only the app's server, which connects as the table owner, has access.
-- Per-role filtering happens in the server's SQL (docs/DESIGN.md section 6).
alter table regions             enable row level security;
alter table users               enable row level security;
alter table categories          enable row level security;
alter table visits              enable row level security;
alter table ratings             enable row level security;
alter table visit_private_notes enable row level security;
alter table action_items        enable row level security;

-- ---------------------------------------------------------------------------
-- Finalised visits are locked (docs/DESIGN.md section 6).
-- Once finalized_at is set, the visit's details, ratings and private notes can't change,
-- and it can't be un-finalised, even by someone bypassing the app.
-- Archiving (hiding) a finalised visit is still allowed: it doesn't change the record.
-- Error code FV001 lets the app show a clear "this visit is finalised" message.
-- ---------------------------------------------------------------------------

create or replace function protect_finalized_visit() returns trigger
language plpgsql as $$
begin
  if old.finalized_at is not null and
     (new.id, new.rep_id, new.manager_id, new.visit_date, new.customer_type, new.accounts_visited,
      new.strengths, new.development_areas, new.next_visit_date, new.finalized_at)
     is distinct from
     (old.id, old.rep_id, old.manager_id, old.visit_date, old.customer_type, old.accounts_visited,
      old.strengths, old.development_areas, old.next_visit_date, old.finalized_at)
  then
    raise exception 'Visit % is finalised and cannot be changed', old.id using errcode = 'FV001';
  end if;
  return new;
end;
$$;

create or replace trigger visits_protect_finalized
  before update on visits
  for each row execute function protect_finalized_visit();

-- Ratings and private notes belong to a visit: lock them with it.
create or replace function protect_finalized_child() returns trigger
language plpgsql as $$
declare
  ids text[];
begin
  if tg_op = 'INSERT' then ids := array[new.visit_id];
  elsif tg_op = 'DELETE' then ids := array[old.visit_id];
  else ids := array[old.visit_id, new.visit_id];
  end if;

  if exists (select 1 from visits where id = any (ids) and finalized_at is not null) then
    raise exception 'Visit is finalised: its % cannot be changed', tg_table_name using errcode = 'FV001';
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end;
$$;

create or replace trigger ratings_protect_finalized
  before insert or update or delete on ratings
  for each row execute function protect_finalized_child();

create or replace trigger notes_protect_finalized
  before insert or update or delete on visit_private_notes
  for each row execute function protect_finalized_child();

-- ---------------------------------------------------------------------------
-- Upgrades for databases created by an earlier version of this file.
-- ---------------------------------------------------------------------------
alter table users add column if not exists password_hash text;
alter table visits drop column if exists shared_at;
alter table users drop constraint if exists users_role_check;
alter table users add constraint users_role_check check (role in ('manager', 'rep', 'director'));
