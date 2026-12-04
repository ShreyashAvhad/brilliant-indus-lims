-- What each role may do: the grid on the admin "Permissions" tab.
-- Looking up data needs no row here: every active staff member can (is_active_staff()).
-- ADMIN always keeps manage_staff (guarded by a trigger), so nobody can lock themselves out.
create table if not exists public.role_permissions (
  role       text not null check (role in ('TECHNICIAN', 'QA_REVIEWER', 'LAB_MANAGER', 'ADMIN')),
  permission text not null check (permission in (
    'generate_certificates', 'add_company_uuc', 'add_master', 'approve_certificates', 'manage_staff'
  )),
  primary key (role, permission)
);
alter table public.role_permissions enable row level security;

create or replace function public.role_permissions_guard()
returns trigger
language plpgsql
set search_path = public, pg_temp
as $$
begin
  if old.role = 'ADMIN' and old.permission = 'manage_staff' then
    raise exception 'Admin must keep "Manage staff", or nobody could manage accounts.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    return new;
  end if;
  return old;
end;
$$;
drop trigger if exists role_permissions_guard on public.role_permissions;
create trigger role_permissions_guard
  before delete or update on public.role_permissions
  for each row execute function public.role_permissions_guard();

-- Starting grid (from the proposal sent to the lab owner); admins change it in the app.
insert into public.role_permissions (role, permission) values
  ('TECHNICIAN',  'generate_certificates'),
  ('TECHNICIAN',  'add_company_uuc'),
  ('QA_REVIEWER', 'generate_certificates'),
  ('QA_REVIEWER', 'add_company_uuc'),
  ('QA_REVIEWER', 'approve_certificates'),
  ('LAB_MANAGER', 'generate_certificates'),
  ('LAB_MANAGER', 'add_company_uuc'),
  ('LAB_MANAGER', 'add_master'),
  ('LAB_MANAGER', 'approve_certificates'),
  ('ADMIN',       'generate_certificates'),
  ('ADMIN',       'add_company_uuc'),
  ('ADMIN',       'add_master'),
  ('ADMIN',       'manage_staff')
on conflict do nothing;
