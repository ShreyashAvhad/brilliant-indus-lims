-- Customer companies. ids look like C101, C102 … (allocated by functions/next_entity_id.sql).
create table if not exists public.companies (
  id         text primary key,
  name       text not null,
  address    text not null default '',
  created_at timestamptz not null default now()
);
