-- Flyby board: finished runs, and the day's systems so they are built only once.
create table if not exists public.runs (
  day     text    not null,          -- the player's date, YYYY-MM-DD
  id      text    not null,          -- a random id made on the phone
  name    text    not null,          -- the nickname shown
  probes  integer not null,
  cleared integer not null,
  won     boolean not null,
  used    integer[] not null,        -- probes at each system
  at      bigint  not null,          -- when it arrived, in milliseconds
  primary key (day, id)
);
create index if not exists runs_day_at on public.runs (day, at);

create table if not exists public.systems (
  day   text    not null,
  n     integer not null,
  gen   integer not null,
  level jsonb   not null,
  primary key (day, n)
);

-- Private tables: row level security on and no policies, so the public keys
-- can read and write nothing. Only the board function gets through.
alter table public.runs enable row level security;
alter table public.systems enable row level security;
revoke all on public.runs from anon, authenticated;
revoke all on public.systems from anon, authenticated;
