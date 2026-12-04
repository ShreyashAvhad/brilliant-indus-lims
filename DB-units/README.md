# DB-units — the database, explained

Everything the app keeps in its Supabase database lives in this folder, **one file per piece**.
Every file is safe to run again: it won't duplicate or break anything that's already there.

**Live project:** `brilliant-indus-lims` (id `vefzqkmnamjkjtqaefib`, Mumbai region), in the lab owner's Supabase account.

**Where to run SQL:** Supabase dashboard → your project → **SQL Editor** → **New query** → paste → **Run**.

---

## What's in here

| Folder / file | What it is |
|---|---|
| **tables/** | One file per table. |
| `companies.sql` | Customers (ids like `C101`). |
| `uuc_registry.sql` | Instrument types the lab calibrates (ids like `U-D03`). |
| `uuc_final.sql` | Ranges, CMC and authorized limits per instrument type, and which master to use. |
| `master_fullnfinal.sql` | Reference ("master") instruments (ids like `M-A01`). |
| `id_counters.sql` | Remembers the last id handed out, so two people never get the same new id. |
| `sync_version.sql` | One number that goes up whenever companies, UUCs, ranges or masters change, so devices can ask "anything new?" cheaply. Run it again if `uuc_cmc_ranges` is added later. |
| `profiles.sql` | One row per staff member: name, active or not, must they change their password. |
| `user_roles.sql` | Which roles each person has (Technician, QA Reviewer, Lab Manager, Admin). A person can have several. |
| `role_permissions.sql` | What each role may do: the tick-box grid on the app's **Staff → Permissions** page. Also holds the starting ticks. |
| **functions/** | Small helpers that run inside the database. |
| `next_entity_id.sql` | Hands out the next id (`C109`, `M101`, …). |
| `staff_access.sql` | Answers "is this an active staff member?" and "may they do X?". The app and the rules below use these. |
| **policies/** | Who may read or change which table ("row-level security"). |
| `staff_tables.sql` | Rules for the staff tables. |
| `reference_tables_public.sql` | Old rules: anyone could read the reference data. Replaced on 4 Dec 2026; only for a project without staff login. |
| `reference_tables_staff_only.sql` | **Current** rules (since 4 Dec 2026): only signed-in, active staff can read, and adding records follows the permission grid (companies: any active staff member). |
| `companies_add_delete.sql` | Companies (4 Dec 2026): any active staff member can add one; only Lab Managers and Admins can delete one. Run after `reference_tables_staff_only.sql`. |
| **email-templates/** | The emails Supabase sends (confirm your email, reset password, …) in the lab's style, with paste-in steps. See [email-templates/README.md](email-templates/README.md). |
| **edge-functions/admin-users/** | A small program that runs on Supabase and does what normal users must never do directly: create accounts, deactivate them, reset passwords, send confirmation emails. The app's **Staff** page calls it, and it checks that the caller is an admin. |

---

## Setting up a brand-new project from scratch

Run the files in this order (paste each into the SQL Editor):

1. `tables/companies.sql`, `tables/uuc_registry.sql`, `tables/uuc_final.sql`, `tables/master_fullnfinal.sql`, `tables/id_counters.sql`
2. **Load the data** into those tables (Table Editor → Import CSV, or a copy script).
3. `functions/next_entity_id.sql`. This one has to come after the data, because it starts counting from the highest existing id.
4. `tables/profiles.sql`, `tables/user_roles.sql`, `tables/role_permissions.sql`
5. `functions/staff_access.sql`
6. `policies/staff_tables.sql`
7. `policies/reference_tables_public.sql` (before go-live) **or** `policies/reference_tables_staff_only.sql` then `policies/companies_add_delete.sql` (after go-live)
8. `tables/sync_version.sql` (needs `staff_access.sql` first)
9. Deploy the edge function. From the repo folder, with the [Supabase CLI](https://supabase.com/docs/guides/cli) logged in to the lab owner's account:
   ```bash
   mkdir -p supabase/functions && cp -r DB-units/edge-functions/admin-users supabase/functions/
   npx supabase functions deploy admin-users --project-ref vefzqkmnamjkjtqaefib
   ```

Then do the **dashboard settings** below and **make the first admin**.

---

## Dashboard settings (Supabase → Authentication)

These can't be done with SQL. Set them once:

| Where | Setting | Value |
|---|---|---|
| Sign In / Providers → Email | Allow new users to sign up | **Off** (only admins create accounts) |
| Sign In / Providers → Email | Confirm email | **On** (staff must confirm their email before their first sign-in) |
| Sign In / Providers → Email | Minimum password length | **12** |
| URL Configuration | Site URL | `https://brilliant-indus-lims.brilliantlms.workers.dev` |
| URL Configuration | Redirect URLs | add `https://brilliant-indus-lims.brilliantlms.workers.dev/**` and `http://localhost:5173/**` |
| Emails → SMTP Settings | Custom SMTP | **Needed for staff emails.** Supabase's built-in sender only delivers to members of your Supabase team, so confirmation emails to other staff won't arrive without it. Any SMTP works: Gmail (with an app password), Zoho, Resend, Brevo… |

---

## Everyday queries (copy, change the email, run)

### See all staff, their roles and status
```sql
select p.full_name, p.email, p.active, p.must_change_password,
       u.email_confirmed_at is not null as email_confirmed,
       string_agg(r.role, ', ' order by r.role) as roles,
       u.last_sign_in_at
from public.profiles p
join auth.users u on u.id = p.id
left join public.user_roles r on r.user_id = p.id
group by p.id, u.id
order by p.full_name;
```

### Make someone an admin (they must already have an account)
If they don't have one, create it first: Authentication → Users → **Add user**, or the app's Staff page.
```sql
insert into public.profiles (id, email, full_name, must_change_password)
select id, email, 'THEIR NAME', true from auth.users where email = 'person@example.com'
on conflict (id) do nothing;

insert into public.user_roles (user_id, role)
select id, 'ADMIN' from auth.users where email = 'person@example.com'
on conflict do nothing;
```
The roles are `TECHNICIAN`, `QA_REVIEWER`, `LAB_MANAGER` and `ADMIN`.

### Force someone to choose a new password at their next sign-in
```sql
update public.profiles set must_change_password = true
where email = 'person@example.com';
```
(Use `false` to cancel it. The Staff page has a **Force reset** button for this too.)

### Mark someone's email as confirmed by hand (if the email never arrives)
```sql
update auth.users set email_confirmed_at = now()
where email = 'person@example.com' and email_confirmed_at is null;
```

### See the permission grid
```sql
select role, string_agg(permission, ', ' order by permission) as can_do
from public.role_permissions group by role order by role;
```
The permissions are `generate_certificates`, `add_company_uuc` (adding a UUC instrument), `add_master`, `approve_certificates` and `manage_staff`.
Looking up data and adding a company need no permission: every active staff member can. Deleting a company is fixed to Lab Managers and Admins (`policies/companies_add_delete.sql`), not part of the grid.

### Give or take away a permission for a role
```sql
-- give
insert into public.role_permissions (role, permission) values ('TECHNICIAN', 'add_master')
on conflict do nothing;
-- take away
delete from public.role_permissions where role = 'TECHNICIAN' and permission = 'add_master';
```
(Admin can never lose `manage_staff`; the database refuses, so nobody gets locked out.)

> **Deactivating someone:** use the app's Staff page, not SQL. Deactivating also blocks their sign-in, and only the app (through the edge function) can do that part. Accounts are never deleted, so the record of who did what stays.

---

## Going live with staff login

Current state: **done** (4 Dec 2026). Staff login is on, and the reference data can only be read by signed-in, active staff. The steps are kept for setting up a new project.

1. The first admin (`shreyashvavhad@gmail.com`) confirms their email, signs in at `http://localhost:5173` (`npm start`) and chooses a password.
2. Do the **dashboard settings** above, including custom SMTP so staff receive their confirmation emails.
3. Add every staff member from **Staff → Add staff**.
4. In Cloudflare → Workers → `brilliant-indus-lims` → Settings → **Builds → Variables and secrets**, set `VITE_STAFF_LOGIN` to `on` and redeploy. Sign in on the live site to check.
5. Run `policies/reference_tables_staff_only.sql`. From now on nothing is readable without signing in.

Note: `npm run check:offline` reads with the public key, so after step 5 it sees no rows on either side and proves nothing until it is given a staff session.

---

## Rules for changing the database

- Every change goes in the matching file here first (a new table means a new file in `tables/`), and is then run on the project. Never make changes only in the dashboard: the next person setting up the database would miss them.
- A Supabase query added to `server/api.js` also needs adding to `server/localSupabase.js` (the offline copy). See `CLAUDE.md`.
