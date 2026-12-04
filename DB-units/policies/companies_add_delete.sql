-- Companies: every active staff member may add one; only Lab Managers and Admins
-- may delete one (4 Dec 2026). Run after policies/reference_tables_staff_only.sql.
-- Safe to run again. The app's DELETE /api/companies/:id and its Delete button
-- follow the same rule (COMPANY_DELETE_ROLES in server/api.js and src/auth/permissions.js).

-- Is the signed-in person an active Lab Manager or Admin?
create or replace function public.can_delete_company()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles pr
    join public.user_roles ur on ur.user_id = pr.id
    where pr.id = auth.uid() and pr.active and ur.role in ('LAB_MANAGER', 'ADMIN')
  );
$$;
revoke all on function public.can_delete_company() from public, anon;
grant execute on function public.can_delete_company() to authenticated;

-- Adding: any active staff member (was: the add_company_uuc permission).
drop policy if exists companies_insert_staff on public.companies;
create policy companies_insert_staff on public.companies
  for insert to authenticated with check (public.is_active_staff());

-- Deleting: Lab Managers and Admins only. There is still no update policy, so
-- nobody can edit a company in place.
grant delete on public.companies to authenticated;
drop policy if exists companies_delete_managers on public.companies;
create policy companies_delete_managers on public.companies
  for delete to authenticated using (public.can_delete_company());
