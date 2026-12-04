-- TEMPORARY: the app has no login yet, so the API's anon key may read the reference
-- tables and add companies / UUCs / masters. Staff login will replace this file with
-- rules based on signed-in users and their roles.
alter table public.companies         enable row level security;
alter table public.uuc_registry      enable row level security;
alter table public.uuc_final         enable row level security;
alter table public.master_fullnfinal enable row level security;

grant select, insert on public.companies         to anon, authenticated;
grant select, insert on public.uuc_registry      to anon, authenticated;
grant select         on public.uuc_final         to anon, authenticated;
grant select, insert on public.master_fullnfinal to anon, authenticated;

drop policy if exists companies_select_anon on public.companies;
drop policy if exists companies_insert_anon on public.companies;
create policy companies_select_anon on public.companies
  for select to anon, authenticated using (true);
create policy companies_insert_anon on public.companies
  for insert to anon, authenticated with check (true);

drop policy if exists uuc_registry_select_anon on public.uuc_registry;
drop policy if exists uuc_registry_insert_anon on public.uuc_registry;
create policy uuc_registry_select_anon on public.uuc_registry
  for select to anon, authenticated using (true);
create policy uuc_registry_insert_anon on public.uuc_registry
  for insert to anon, authenticated with check (true);

drop policy if exists uuc_final_select_anon on public.uuc_final;
create policy uuc_final_select_anon on public.uuc_final
  for select to anon, authenticated using (true);

drop policy if exists master_fullnfinal_select_anon on public.master_fullnfinal;
drop policy if exists master_fullnfinal_insert_anon on public.master_fullnfinal;
create policy master_fullnfinal_select_anon on public.master_fullnfinal
  for select to anon, authenticated using (true);
create policy master_fullnfinal_insert_anon on public.master_fullnfinal
  for insert to anon, authenticated with check (true);
