# DB-units

Every piece of the Supabase database, one file per unit. Each file can be re-run safely.

Live project: `vefzqkmnamjkjtqaefib` (`brilliant-indus-lims`, ap-south-1, in the lab owner's Supabase org).

## Run order (fresh project)

1. `tables/` (any order): `companies.sql`, `uuc_registry.sql`, `uuc_final.sql`, `master_fullnfinal.sql`, `id_counters.sql`
2. Load the data
3. `functions/next_entity_id.sql` seeds its counters from the data, so run it **after** step 2
4. `policies/reference_tables_public.sql`

## Rules

- A change to the database goes in the matching file here (new table → new file in `tables/`) and is then applied to the project. Never only in the dashboard.
- A Supabase query method added to `server/api.js` needs `server/localSupabase.js` too (see CLAUDE.md).
