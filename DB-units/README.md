# DB-units

Every piece of the Supabase database, one file per unit. Each file can be re-run safely.

Live project: `vefzqkmnamjkjtqaefib` (`brilliant-indus-lims`, ap-south-1, in the lab owner's Supabase org).

| Folder | What's in it |
|---|---|
| `tables/` | One file per table. Reference data: `companies`, `uuc_registry`, `uuc_final`, `master_fullnfinal`, `id_counters`. Staff login: `profiles`, `user_roles`, `role_permissions` (the admin permission grid, with its starting values). |
| `functions/` | `next_entity_id` (new C…/U…/M… ids), `staff_access` (`is_active_staff()`, `has_permission()`, `my_access()`). |
| `policies/` | Who may read/write what (row-level security). |
| `edge-functions/admin-users/` | Staff account management (add, roles, deactivate, reset password, own password change). Deployed to Supabase as `admin-users`. |

## Run order (fresh project)

1. `tables/` reference tables, then load the data
2. `functions/next_entity_id.sql` (seeds its counters from the data, so after step 1)
3. `tables/profiles.sql`, `user_roles.sql`, `role_permissions.sql`
4. `functions/staff_access.sql`
5. `policies/staff_tables.sql`
6. `policies/reference_tables_public.sql` **or**, once staff login is live, `policies/reference_tables_staff_only.sql`
7. Deploy `edge-functions/admin-users`

## Go-live of staff login (current state: steps 1–5 + public policies applied)

1. Lab owner adds their own account: Supabase → Authentication → Users → **Add user** (tick Auto confirm). Make it admin:
   ```sql
   insert into public.profiles (id, email, full_name, must_change_password)
   select id, email, '<their name>', false from auth.users where email = '<their email>';
   insert into public.user_roles (user_id, role)
   select id, 'ADMIN' from auth.users where email = '<their email>';
   ```
2. Supabase → Authentication → Sign In / Providers: turn **off** "Allow new users to sign up"; set minimum password length to 12.
3. Deploy the login build (push to `main`), sign in on the live site, add staff from the Staff page.
4. Apply `policies/reference_tables_staff_only.sql`. From then on, nothing is readable without signing in.
5. `npm run check:offline` uses the anon key, so after step 4 both sides see no rows: it needs a staff session before it proves anything again.

## Rules

- A change to the database goes in the matching file here (new table → new file in `tables/`) and is then applied to the project. Never only in the dashboard.
- A Supabase query method added to `server/api.js` needs `server/localSupabase.js` too (see CLAUDE.md).
