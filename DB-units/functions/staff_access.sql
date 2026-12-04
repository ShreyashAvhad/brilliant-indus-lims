-- Who is signed-in staff and what they may do. Used by the policies and by the app
-- (my_access()). security definer so they can read profiles/roles under RLS.

create or replace function public.is_active_staff()
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.profiles where id = auth.uid() and active);
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language sql stable security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.profiles pr
    join public.user_roles ur on ur.user_id = pr.id
    join public.role_permissions rp on rp.role = ur.role
    where pr.id = auth.uid() and pr.active and rp.permission = p_permission
  );
$$;

-- Everything the app needs about the signed-in user, in one call.
create or replace function public.my_access()
returns json
language sql stable security definer
set search_path = public, pg_temp
as $$
  select json_build_object(
    'id', pr.id,
    'email', pr.email,
    'full_name', pr.full_name,
    'active', pr.active,
    'must_change_password', pr.must_change_password,
    'roles', coalesce((select json_agg(role order by role) from public.user_roles where user_id = pr.id), '[]'::json),
    'permissions', coalesce((
      select json_agg(distinct rp.permission)
      from public.user_roles ur join public.role_permissions rp on rp.role = ur.role
      where ur.user_id = pr.id
    ), '[]'::json)
  )
  from public.profiles pr
  where pr.id = auth.uid();
$$;

revoke all on function public.is_active_staff() from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.my_access() from public, anon;
grant execute on function public.is_active_staff() to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.my_access() to authenticated;
