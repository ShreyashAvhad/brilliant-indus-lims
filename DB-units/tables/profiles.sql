-- One row per staff member, created only by the admin-users edge function
-- (edge-functions/admin-users). A Supabase account without a profile row, or with
-- active = false, gets no access at all (see functions/staff_access.sql).
create table if not exists public.profiles (
  id                   uuid primary key references auth.users (id) on delete cascade,
  email                text not null,
  full_name            text not null default '',
  active               boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now(),
  created_by           uuid references auth.users (id)
);
alter table public.profiles enable row level security;
