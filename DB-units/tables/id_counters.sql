-- Last id handed out per (table, prefix). Only functions/next_entity_id.sql touches it.
create table if not exists public.id_counters (
  table_name text not null,
  prefix     text not null,
  last_value bigint not null,
  updated_at timestamptz not null default now(),
  primary key (table_name, prefix)
);
alter table public.id_counters enable row level security;
revoke all on table public.id_counters from public, anon, authenticated;
