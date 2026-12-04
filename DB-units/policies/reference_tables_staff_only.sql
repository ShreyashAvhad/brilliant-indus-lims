-- GO-LIVE STEP — apply only after the login build is deployed and a real login
-- has worked on the live site. Replaces policies/reference_tables_public.sql:
-- nothing for anon; active staff read; adding records follows the permission grid.

drop policy if exists companies_select_anon on public.companies;
drop policy if exists companies_insert_anon on public.companies;
drop policy if exists uuc_registry_select_anon on public.uuc_registry;
drop policy if exists uuc_registry_insert_anon on public.uuc_registry;
drop policy if exists uuc_final_select_anon on public.uuc_final;
drop policy if exists master_fullnfinal_select_anon on public.master_fullnfinal;
drop policy if exists master_fullnfinal_insert_anon on public.master_fullnfinal;

revoke all on public.companies, public.uuc_registry, public.uuc_final, public.master_fullnfinal from anon;
revoke execute on function public.next_entity_id(text, text) from anon;

grant select, insert on public.companies         to authenticated;
grant select, insert on public.uuc_registry      to authenticated;
grant select         on public.uuc_final         to authenticated;
grant select, insert on public.master_fullnfinal to authenticated;

drop policy if exists companies_select_staff on public.companies;
create policy companies_select_staff on public.companies
  for select to authenticated using (public.is_active_staff());
drop policy if exists companies_insert_staff on public.companies;
-- Any active staff member may add a company (since 4 Dec 2026); deleting is in
-- policies/companies_add_delete.sql.
create policy companies_insert_staff on public.companies
  for insert to authenticated with check (public.is_active_staff());

drop policy if exists uuc_registry_select_staff on public.uuc_registry;
create policy uuc_registry_select_staff on public.uuc_registry
  for select to authenticated using (public.is_active_staff());
drop policy if exists uuc_registry_insert_staff on public.uuc_registry;
create policy uuc_registry_insert_staff on public.uuc_registry
  for insert to authenticated with check (public.has_permission('add_company_uuc'));

drop policy if exists uuc_final_select_staff on public.uuc_final;
create policy uuc_final_select_staff on public.uuc_final
  for select to authenticated using (public.is_active_staff());

drop policy if exists master_fullnfinal_select_staff on public.master_fullnfinal;
create policy master_fullnfinal_select_staff on public.master_fullnfinal
  for select to authenticated using (public.is_active_staff());
drop policy if exists master_fullnfinal_insert_staff on public.master_fullnfinal;
create policy master_fullnfinal_insert_staff on public.master_fullnfinal
  for insert to authenticated with check (public.has_permission('add_master'));
