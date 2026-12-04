-- Access to the staff tables. Writes to profiles / user_roles only happen through the
-- admin-users edge function (service role); the permission grid is edited directly
-- by anyone with manage_staff.
revoke all on public.profiles, public.user_roles, public.role_permissions from anon;
grant select on public.profiles, public.user_roles to authenticated;
grant select, insert, delete on public.role_permissions to authenticated;

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.has_permission('manage_staff'));

drop policy if exists user_roles_select on public.user_roles;
create policy user_roles_select on public.user_roles
  for select to authenticated
  using (user_id = auth.uid() or public.has_permission('manage_staff'));

drop policy if exists role_permissions_select on public.role_permissions;
create policy role_permissions_select on public.role_permissions
  for select to authenticated
  using (public.is_active_staff());

drop policy if exists role_permissions_insert on public.role_permissions;
create policy role_permissions_insert on public.role_permissions
  for insert to authenticated
  with check (public.has_permission('manage_staff'));

drop policy if exists role_permissions_delete on public.role_permissions;
create policy role_permissions_delete on public.role_permissions
  for delete to authenticated
  using (public.has_permission('manage_staff'));
