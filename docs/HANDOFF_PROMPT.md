# Task brief: Brilliant Industries Calibration LIMS — next phases

You are working in the repository `brilliant-indus-lims`. Read this whole brief before changing anything. Work phase by phase, in order. At the end of each phase, stop and report back (what changed, how you verified it, anything left open) before starting the next one. Where this brief says **ASK THE OWNER**, do not guess — stop and ask.

---

## 0. What this app is

A web app used by a calibration lab (Brilliant Industries) to produce calibration certificates for instruments brought in by customers (pressure gauges, vernier calipers, thermometers, multimeters, tachometers, etc. — called **UUC**, "unit under calibration"). The technician picks the customer, picks the instrument type, enters the range/least count/accuracy, the app finds the right reference **master** instrument(s) from the lab's master list, builds the calibration results table and renders the certificate (on screen, and as PDF in the bulk flow).

Certificates carry a **Certificate No.** (e.g. `26/3864`) and a **ULR No.** (e.g. `CC391126000003864F`). The ULR is the NABL accreditation number format and contains a running sequence. Treat both as regulated, strictly sequential, never-reused identifiers.

### Stack
- **Frontend:** React 19 + Vite 8 + MUI **v9** (`@mui/material`, `@mui/x-date-pickers`), react-router 7, axios, dayjs, `@react-pdf/renderer` + `pdf-lib` for PDFs. Code in `src/`.
- **Backend:** Express 5 in `server/index.js` (one file, all routes), talking to **Supabase** via `server/supabaseClient.js`. Vite dev server proxies `/api/*` → `localhost:3001`.
- **Commands:** `npm start` (API on :3001 + Vite on :5173), `npm run build`. There is **no test suite and no linter** yet.
- **Env:** root `.env` has `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; `server/.env` has `SUPABASE_URL`, `SUPABASE_ANON_KEY` (optionally `SUPABASE_SERVICE_ROLE_KEY`). Both are git-ignored. **Never print, commit, or move secrets into client code. Never put the service-role key in any `VITE_` variable.**

### Supabase tables in use (reference data only — nothing transactional exists yet)
| Table | Used for |
|---|---|
| `companies` | customers (`id` like `C101`, `name`, `address`) — 8 rows |
| `uuc_registry` | instrument types (`id` like `U-P01`, `description`, `sub_type`, …) — 78 rows |
| `uuc_final` | per-UUC bands: range min/max, `master_used`, `result_used` (template code e.g. `R-08`), CMC values, units. Columns have mixed naming (`"Description of UUC"`, `remark`, `uuc_id`, `"Range Min"` …) — the server's `firstVal()` helper reads both spellings |
| `uuc_cmc_ranges` | CMC unit lookup |
| `master_fullnfinal` | the master equipment list that **reads and matching use** — 63 rows |
| `master_instruments` | the table `POST /api/masters` **writes to** (see bug P1.2) |
| `uuc_master_mapping` | read-only mapping (granted in `server/rls-policies.sql`) |

### API (all in `server/index.js`)
`GET /api/companies`, `GET /api/companies/:id`, `POST /api/companies`, `GET /api/instruments`, `GET /api/instruments/:id` (fuzzy lookup by id/description), `POST /api/instruments`, `GET /api/masters`, `GET /api/masters/:id`, `POST /api/masters`, and the core `GET /api/match-master?uuc_id&rangeMin&rangeMax` (~400 lines of logic: picks `uuc_final` band(s), compound vacuum+pressure handling, thermo-hygrometer R-09 handling, hydraulic gauge "smallest covering master" selection, CMC band mapping). Errors are returned as `{ error }` with non-2xx status via `publicError()` — keep it that way, the UI depends on it to tell "not found" from "server down".

### Frontend map
- `src/App.jsx` — routes. Every route is wrapped by `BulkEntriesProvider` (bulk session state + localStorage autosave) and `AppShell` (top nav). Pages are `React.lazy`.
- `src/pages/CertificatePage.jsx` — single certificate, 4-step stepper (Customer → Instrument → Master → Preview) with a live on-screen preview (`src/components/certificate/CertificatePreview.jsx`). All step panels stay mounted (hidden with `display:none`) on purpose — do not switch to conditional rendering, it loses section-local state.
- `src/pages/BulkCalibrationPage.jsx` + `src/components/bulk/BulkRow.jsx` + `src/context/BulkEntriesContext.jsx` — bulk table (one row per instrument), PDF generation (background per-row render, merged with pdf-lib), job file save/load, autosave. `BulkRow` cells carry `data-row`/`data-col` attributes (`gridData()` / `COL` map) used for arrow-key grid navigation — don't reorder cells or add focusable inputs without `COL` entries.
- `src/pages/EntityLookupPage.jsx` — searchable lists of companies/instruments/masters.
- `src/components/CompanyAutocomplete.jsx`, `src/components/InstrumentAutocomplete.jsx` + `src/utils/instrumentSearch.js` — search-as-you-type pickers.
- `src/utils/readings.js` (~4,900 lines), `src/utils/calculations.js`, `src/utils/resultTable.js`, `src/utils/buildBulkCertificates.js`, `src/pdf/*` — the **readings / results / certificate generation core**.
- Helpers: `src/utils/jobSerialization.js` (job file + autosave round-trip), `src/utils/masterDue.js` (overdue master detection, display only), `src/utils/apiError.js` (`describeApiError`), `src/context/NotifyContext.jsx` (`useNotify()` toasts — never use `window.alert`).
- `src/theme.js` — MUI theme, global motion keyframes (`bil-enter`, `bil-fade`, `bil-pop`) and a `prefers-reduced-motion` kill switch.

### Rules that apply to every phase
1. **Do not change how readings/results are generated** (`readings.js`, `calculations.js`, `resultTable.js`, `buildBulkCertificates.js`, `src/pdf/*` layout) unless a task below explicitly says so. The owner has asked for this. Persisting/freezing their output (Phase 2) is allowed; altering the math is not.
2. **MUI v9:** system props on `Box/Stack/Grid/Typography` (`fontWeight=`, `alignItems=`, `textAlign=`, `mt=` …) are removed — use `sx`. `InputProps`/`inputProps`/`InputLabelProps`/`SelectProps` on `TextField` → `slotProps.{input,htmlInput,inputLabel,select}`. `PopperComponent` → `slots={{ popper }}`. The console must stay free of "React does not recognize the X prop" warnings.
3. **Don't overwrite the tracked `dist/` folder** while it is still tracked — verify builds with `npx vite build --outDir /tmp/somewhere`. (Phase 1 untracks it.)
4. Don't use `window.alert/confirm`; use `useNotify()` or an MUI `Dialog`.
5. Keep the progress/notification patterns and the existing visual style (navy `#1a237e` primary, outlined Papers, the certificate look).
6. Never delete or bulk-modify Supabase data without explicit owner approval in chat. Schema changes go in versioned SQL migration files under `supabase/migrations/` (create the folder), never ad-hoc in the dashboard.
7. **Git: hands off.** Do not commit, branch, push, stash, reset, checkout files, or open PRs — the owner does all git operations. Only edit files in the working tree. `git status` / `git diff` / `git log` for reading are fine.

---

## Phase 0 — Baseline (do first)

1. The working tree contains a large set of **uncommitted** UI/UX changes from a previous session (app shell/nav, stepper certificate page, bulk autosave, frozen columns, instrument search, error handling, MUI v9 fixes, dead-code removal, motion). The owner will commit these themselves. **Leave them exactly as they are** — read `git status` / `git diff` to understand them, build on top of them, and do not rewrite, revert, stash or discard any of it.
2. Run `npm install` (root) and `npm install --prefix server`, then `npm start`; confirm http://localhost:5173 loads and `/api/masters` returns rows.
3. Add a minimal test setup: **Vitest** (`npm i -D vitest`), `npm test` script. First tests (pure functions, no network):
   - `src/utils/instrumentSearch.js`: "a1"/"U-A01" → U-A01 first; "A101" → U-A01 as near-miss; "tacho" and "tachmeter" → U-A02; "digital vernier" → U-D03 first (use a small fixture list).
   - `src/utils/masterDue.js`: `DD.MM.YYYY`, ISO, `-`, blank.
   - `src/utils/jobSerialization.js`: round-trip preserves `readings` exactly, clears transient flags, re-keys rows, appends a trailing empty row.
   - Server matching helpers in `server/index.js` (`selectCoveringMaster`, `selectDualGaugeMasters`, `parseMasterIds`, `authorizedEnvelope`, `mapCmcBands`) — export them (e.g. move to `server/matching.js`) **without changing behaviour** and snapshot-test them with fixtures built from a few real `uuc_final` / `master_fullnfinal` rows.

**Report:** files added/changed, test count passing.

---

## Phase 1 — Foundations / bug fixes

**P1.1 PDF font.** `src/pdf/registerFonts.js` loads `/@fs/C:/Windows/Fonts/times.ttf` — this only works on Windows dev machines and returns HTML elsewhere, so PDF generation fails on Mac/Linux/Android/iPad and in production. Times New Roman is licensed and must not be committed. **ASK THE OWNER** which option: (a) bundle an open metric-compatible serif (**Liberation Serif** or **Tinos**, SIL/Apache licensed) in `public/fonts/` and register from `/fonts/...` — tiny visual differences; or (b) owner supplies a licensed Times New Roman file they're entitled to deploy. Remove the `C:/Windows/Fonts` entry from `vite.config.js` `server.fs.allow`. Verify: generate one bulk certificate PDF on a non-Windows machine.

**P1.2 New masters never appear.** `POST /api/masters` inserts into `master_instruments`, but listing and matching read `master_fullnfinal`. Investigate in Supabase whether `master_fullnfinal` is a table or a view. Then, with owner approval, make one source of truth: either insert into `master_fullnfinal` (mapping fields to its column names: `equipment_name`/`name`, `range`/`range_text`, `cert_no`, `cal_date`, `due_date`, `id_no`, `cal_agency`, `expanded_uncertainty`, `accuracy`, `make`) or make `master_fullnfinal` a view over `master_instruments`. Also note that a new master is only usable for matching once some `uuc_final.master_used` references its id — surface that in the New Master dialog's success message.

**P1.3 ID allocation race.** `allocateId()` downloads every id and does max+1 — concurrent inserts collide and it breaks past Supabase's 1,000-row default limit. Replace with a database-side sequence or a Postgres function (`rpc`) that returns the next id atomically (migration file).

**P1.4 Repo hygiene.** Add `dist/`, `server/*.db*` and `Screenshot*.png` to `.gitignore`. Do **not** run `git rm` yourself — in your report, give the owner the exact command to untrack the files already committed (`git rm -r --cached dist server/companies.db server/companies.db-shm server/companies.db-wal "Screenshot*.png"`) so they can run it when they commit.

**P1.5 Test data.** Companies `C101` ("shre"/"shre") and `C108` ("Skylab"/"kongav") look like test rows. **ASK THE OWNER** before deleting anything.

**P1.6 Remaining console noise / a11y.** Run the app, open DevTools, walk every page (certificate steps, bulk with a few rows, each lookup, every dialog) and fix every React/MUI warning. Ensure every icon-only button has an `aria-label`.

**P1.7 Bundle.** Bulk page chunk is ~700 KB gzip because `@react-pdf/renderer` + `pdf-lib` are imported at module top. Lazy-load them with dynamic `import()` inside the render path (background rendering starts shortly after mount, so preload them in an effect when the bulk page mounts rather than at first click). Target: bulk page shell < 200 KB gzip before PDFs are needed.

**Report** per item; include before/after bundle sizes.

---

## Phase 2 — Data, persistence and security

**Decisions needed from the owner before starting (ASK):**
1. **Readings:** should technicians enter the **actual measured readings** (recommended for anything issued to customers — the current generators fill tables with simulated values using `Math.random()`), keep generated values, or both (generated as a draft prefill that the technician overwrites)? Do not implement measured-reading entry until answered.
2. **Logins:** one account per technician, or one shared login per lab? Which roles (suggest `technician`, `admin`)?
3. **Express:** is anything besides this frontend calling the Express API?

**P2.1 Freeze readings (highest priority).** Today the single-certificate page regenerates the results table on **every render** (`generateResultTableData` → `generateAutomatedReadings` → `Math.random()`), so the numbers change on any keystroke; in bulk, a row's readings regenerate whenever its range/LC/accuracy/points change. Without changing the generators:
   - Single page: generate the readings **once** when the inputs that determine them change (instrument, range, LC, accuracy, points, template, units, master), store the result in state, and render from the stored value. Add a visible "Regenerate readings" action (with confirm) instead of silent regeneration. Typing in unrelated fields (customer, dates, cert no.) must never change readings.
   - Bulk: keep current behaviour, but once a certificate is **issued** (P2.2) its readings are immutable.
   - Write a test: render inputs → readings; change customer name → readings identical.

**P2.2 Certificates table.** Migration creating `certificates` (+ RLS):
   - `id uuid pk`, `certificate_no text unique not null`, `ulr_no text unique`, `status` (`draft` | `issued` | `void`), `company_id`, `uuc_id`, `payload jsonb` (full form snapshot incl. dates, ranges, units, template), `masters jsonb` (snapshot of the master rows used — so later edits to the master list don't change old certificates), `readings jsonb` (frozen), `created_by uuid`, `created_at`, `issued_at`, `issued_by`, `void_reason`, `version int`.
   - Issued certificates are never updated in place; corrections create a new version / void + reissue. Enforce with RLS or a trigger.
   - Certificate/ULR numbers are allocated **server-side, atomically, at issue time** (Postgres function), strictly sequential, no gaps on failure if avoidable (use a counters table inside the same transaction). Drafts have no number.
   - UI: "Save draft" and "Issue certificate" on the single page Preview step and per row / per batch in bulk; a **Certificates** page in the nav: search (cert no, ULR, customer, instrument, date range), view, reprint (renders from the frozen snapshot, never regenerates), void with reason.

**P2.3 Auth.** Supabase Auth (email+password or magic link per owner's answer). Login page, session handling, sign out in the nav, role in a `profiles` table. Route guard: everything requires login; `/admin` requires `admin`.

**P2.4 RLS.** Replace `server/rls-policies.sql` (currently grants `anon` SELECT+INSERT on reference tables) with policies: reference tables readable by `authenticated`, writable by `admin` only; `certificates` readable by `authenticated`, insert/update rules per P2.2; nothing for `anon`. All as migrations.

**P2.5 Retire Express (only if owner confirms nothing else uses it).** Move `/api/match-master` logic into either a Supabase **Edge Function** or a shared client module calling Supabase directly (prefer Edge Function so the logic lives in one place and the service key never reaches the browser). Port with the Phase 0 snapshot tests passing unchanged. Then switch the frontend from axios `/api/*` to the Supabase client (`src/lib/supabaseClient.js` already exists), keep `describeApiError`-style messages, delete `server/` and the Vite proxy.

**Report:** migrations added, how numbering is guaranteed sequential, RLS policy summary, test results.

---

## Phase 3 — Offline-first, installable app (only after Phase 2)

- PWA: `vite-plugin-pwa`, manifest, icons, service worker caching the app shell; "Install app" works on Android/iPad/desktop Chrome.
- Local DB (IndexedDB via Dexie): cached reference data (companies, instruments, `uuc_final`, masters), drafts, and an outbound queue.
- Matching must work offline → the matching module from P2.5 must also run client-side against the cached tables (same code, same tests).
- Sync: pull reference data by `updated_at` watermark; push drafts; **numbers are assigned only when online at issue time** (offline work stays as drafts, clearly labelled). Do **not** invent per-device number prefixes — they would break the ULR format. If the owner insists on issuing offline, propose reserved number blocks per device and get approval first.
- Status indicator in the nav: Online / Offline / "3 waiting to sync", with a manual "Sync now".
- Conflict rule: reference data is server-wins; drafts are device-owned until issued.

---

## Phase 4 — Updates

- Service-worker update flow: detect new version on deploy, show "Update available — Reload" snackbar; never auto-reload while a form has unsaved input.
- Reference data changes (new instrument, new master) need **no app update** — they arrive via sync.

---

## Phase 5 — `/admin` (admin role only)

- CRUD for companies, instruments (`uuc_registry` + their `uuc_final` bands), and masters (with due-date tracking; list masters overdue / due within 30 days).
- Each change audited (`audit_log` table: who, when, table, before/after jsonb).
- Export full backup (all reference tables + certificates) as JSON/CSV zip; restore into a **staging** project only, with a dry-run diff.
- Devices/sync overview (last sync per user/device) once Phase 3 exists.
- No hard-coded admin passwords anywhere — roles come from Supabase Auth/`profiles`.

---

## Phase 6 — UI/UX (can run in parallel with Phase 3)

Already done (don't redo): top nav, stepper certificate page with live preview, searchable company and instrument pickers on the single page, bulk autosave + restore banner, frozen first columns, progress on generation, overdue master warnings, toasts, motion with reduced-motion support.

To do:
1. **Responsive/tablet-first.** The form sections use fixed MUI Grid sizes (`size={1}`, `size={2}`, …) that overflow below ~1000px. Convert to responsive sizes (`size={{ xs: 12, sm: 6, md: 3 }}` etc.), check at 390px, 768px, 1024px, 1440px. Touch targets ≥ 40px on tablet.
2. **Bulk rows:** replace the plain Description / UUC ID inputs with the same `InstrumentAutocomplete` search (keeping `COL`/`gridData` navigation attributes on the input and Enter/arrow behaviour).
3. **Instrument fetch fills more:** when an instrument (and its `uuc_final` band) is loaded, prefill range min/max, unit and resolution/least count where the data has them, without overwriting values the user already typed.
4. **Certificate history** page from P2.2 with search, filters, reprint, status chips.
5. **Empty/loading/error states** everywhere use the same components; every error says what happened and what to do.
6. Keyboard: `Ctrl/Cmd+S` saves draft, `Ctrl/Cmd+Enter` on Preview issues (with confirm).
7. Accessibility pass: labels on all inputs, focus visible, colour contrast AA, dialogs trap focus.

---

## Phase 7 — Release

- Hosting with automatic deploys from `main` (the repo has a `.vercel` link already — confirm with owner), preview deploys per branch.
- Sentry (or similar) for frontend + Edge Functions, no PII in events.
- CI: install, `npm test`, `vite build` on every PR.
- Remove test data (with owner approval), write a short `README` for technicians and an `ADMIN.md` for the owner.
- Update `CLAUDE.md`/`AGENTS.md` to describe the new architecture.

---

## Definition of done for every phase
- `npm test` passes, `vite build` passes, no console errors/warnings on the touched pages.
- Manually exercised in a browser (list the exact steps you clicked through).
- No secrets in the diff; no changes to the readings/results math unless the task said so.
- A short report: what changed, files touched, migrations added, anything that needs an owner decision.
