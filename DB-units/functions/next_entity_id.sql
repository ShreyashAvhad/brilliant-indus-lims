-- Atomic id allocation for companies (C…), uuc_registry (U…) and master_fullnfinal (M…).
-- Needs tables/id_counters.sql. The API calls supabase.rpc('next_entity_id').
-- ids look like <prefix><digits>; the first is <prefix>101; other shapes (M-A01) are ignored.

create or replace function public.next_entity_id(p_table text, p_prefix text)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_last bigint;
  v_max  bigint;
  v_next bigint;
begin
  if p_table is null or p_table not in ('companies', 'uuc_registry', 'master_fullnfinal') then
    raise exception 'next_entity_id: table "%" is not allowed', p_table using errcode = '22023';
  end if;
  -- Letters and dashes only, so the prefix is safe inside the regex below.
  if p_prefix is null or p_prefix !~ '^[A-Za-z-]{1,8}$' then
    raise exception 'next_entity_id: invalid prefix "%"', p_prefix using errcode = '22023';
  end if;

  insert into public.id_counters (table_name, prefix, last_value)
  values (p_table, p_prefix, 100)
  on conflict (table_name, prefix) do nothing;

  -- Row lock serialises concurrent callers for the same (table, prefix).
  select last_value into v_last
  from public.id_counters
  where table_name = p_table and prefix = p_prefix
  for update;

  -- Re-check the table so ids inserted outside this function are never reused.
  execute format(
    'select max((substring(id from %L))::bigint) from public.%I',
    '^' || p_prefix || '([0-9]{1,18})$',
    p_table
  ) into v_max;

  v_next := greatest(v_last, coalesce(v_max, 100)) + 1;

  update public.id_counters
  set last_value = v_next, updated_at = now()
  where table_name = p_table and prefix = p_prefix;

  return p_prefix || v_next::text;
end;
$$;

revoke all on function public.next_entity_id(text, text) from public;
grant execute on function public.next_entity_id(text, text) to anon, authenticated, service_role;

-- Seed counters from the current max numeric suffix of each table.
insert into public.id_counters (table_name, prefix, last_value)
select 'companies', 'C', coalesce(max((substring(id from '^C([0-9]{1,18})$'))::bigint), 100)
from public.companies
on conflict (table_name, prefix) do nothing;

insert into public.id_counters (table_name, prefix, last_value)
select 'uuc_registry', 'U', coalesce(max((substring(id from '^U([0-9]{1,18})$'))::bigint), 100)
from public.uuc_registry
on conflict (table_name, prefix) do nothing;

insert into public.id_counters (table_name, prefix, last_value)
select 'master_fullnfinal', 'M', coalesce(max((substring(id from '^M([0-9]{1,18})$'))::bigint), 100)
from public.master_fullnfinal
on conflict (table_name, prefix) do nothing;

-- Make the new function visible to PostgREST immediately.
notify pgrst, 'reload schema';
