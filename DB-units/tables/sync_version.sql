-- One number that goes up whenever the reference data changes. Devices ask
-- GET /api/sync?since=v<number>; when it matches, the server answers "unchanged"
-- from this single row instead of downloading and fingerprinting every table.
-- Without this file the app still works: the server falls back to the old,
-- slower check. Safe to run again.

create table if not exists public.sync_version (
  id         smallint primary key default 1 check (id = 1),
  version    bigint not null default 1,
  updated_at timestamptz not null default now()
);

insert into public.sync_version (id) values (1) on conflict (id) do nothing;

alter table public.sync_version enable row level security;

-- Active staff can read the number. Nobody writes it directly: only the trigger.
revoke all on public.sync_version from anon, authenticated;
grant select on public.sync_version to authenticated;
drop policy if exists sync_version_select_staff on public.sync_version;
create policy sync_version_select_staff on public.sync_version
  for select to authenticated using (public.is_active_staff());

-- security definer: bumps the number whoever made the change.
create or replace function public.bump_sync_version()
returns trigger
language plpgsql security definer
set search_path = public, pg_temp
as $$
begin
  update public.sync_version set version = version + 1, updated_at = now() where id = 1;
  return null;
end;
$$;

revoke execute on function public.bump_sync_version() from public, anon, authenticated;

-- One trigger per synced table (once per statement, so a bulk import bumps once).
-- uuc_cmc_ranges is optional, so each table is only wired up if it exists.
do $$
declare
  t text;
begin
  foreach t in array array['companies', 'uuc_registry', 'uuc_final', 'master_fullnfinal', 'uuc_cmc_ranges'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop trigger if exists %I on public.%I', t || '_bump_sync_version', t);
      execute format(
        'create trigger %I after insert or update or delete or truncate on public.%I
           for each statement execute function public.bump_sync_version()',
        t || '_bump_sync_version', t);
    end if;
  end loop;
end;
$$;
