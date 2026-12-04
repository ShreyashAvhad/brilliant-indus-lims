-- Which roles each staff member has. A person can have several.
create table if not exists public.user_roles (
  user_id uuid not null references public.profiles (id) on delete cascade,
  role    text not null check (role in ('TECHNICIAN', 'QA_REVIEWER', 'LAB_MANAGER', 'ADMIN')),
  primary key (user_id, role)
);
alter table public.user_roles enable row level security;
