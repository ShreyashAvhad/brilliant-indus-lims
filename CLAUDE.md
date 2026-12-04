# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-page app for generating pressure-gauge **calibration certificates** for Brilliant Industries. A lab technician fills in customer/instrument/range details, the app auto-selects the appropriate reference "master" instrument and generates a calibration readings table formatted to match the company's printed certificate layout.

## Commands

```bash
npm run dev       # Vite dev server on :5173 (frontend only)
npm run server    # local API on :3001 (Hono on Node, backend only)
npm start         # both together, via `concurrently`
npm run build     # production build (outputs to dist/)
npm run preview   # preview the production build
npm test          # vitest (src/**/*.test.js, server/*.test.mjs)
npm run cf:dev    # production build on the Cloudflare Worker runtime (:8788), needs .dev.vars
```

The database schema lives in [DB-units/](DB-units/) (one SQL file per table/function/policy set). Pushing to `main` auto-deploys via Cloudflare Workers Builds.

Production is a **Cloudflare Worker** with static assets (`wrangler.jsonc`: `dist/` as assets, `/api/*` → `worker/index.js`); see [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).

There is no lint config — don't assume `npm run lint` exists.

Run `npm start` for full local development; the Vite dev server proxies `/api/*` to `localhost:3001` (see [vite.config.js](vite.config.js)), so the frontend always talks to `/api/...` (relative paths via axios), never a hardcoded host.

## Architecture

**Two-part app**: Vite/React frontend (`src/`) + a Hono API over Supabase (`server/api.js`), no shared code between them — API contracts are informal (matched by hand, no schema/types).̦

### Backend ([server/api.js](server/api.js))

- The whole API is one **Hono** app built by `createApi({ getSupabase })` in `server/api.js`. It runs in two places with identical routes:
  - locally, via `server/index.js` (`@hono/node-server`, using the Node Supabase client in `server/supabaseClient.js`, which has a DNS workaround and reads `server/.env`)
  - in production, in the Cloudflare Worker `worker/index.js` (Supabase client from `server/edgeSupabase.js`, using the Worker's `SUPABASE_URL` + `SUPABASE_ANON_KEY` variables). `functions/api/[[route]].js` is the same API for a Pages deployment, unused today
- `server/api.js` must stay runtime-neutral: no Node-only modules (fs, dns, undici, dotenv). Supabase always comes from `getSupabase`.
- Route bodies are written Express-style `(req, res, supabase)` and wrapped by `adapt()`. Key endpoint: `GET /api/match-master?uuc_id&rangeMin&rangeMax` resolves `uuc_final` rows for the UUC and returns the mapped masters from `master_fullnfinal`. The matching logic is in `server/matching.js` (snapshot-tested).
- Errors go through `publicError()` and are returned as `{ error }` with a non-2xx status — don't swallow them into empty results, the UI relies on them to tell "not found" from "server/database down".
- **Staff login** (Supabase Auth, email + password only) is switched by `VITE_STAFF_LOGIN` (`on`/`off`). Build-time `VITE_*` values (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_STAFF_LOGIN`) live in Cloudflare → Workers → brilliant-indus-lims → Settings → **Builds → Variables** for production and in the gitignored root `.env` locally. **Never commit any `.env*` file.** Go-live steps: [DB-units/README.md](DB-units/README.md).
- Requests carry the user's session token; `server/edgeSupabase.js` / `supabaseForRequest` build a fresh anon-key client per request that forwards it, so row-level security sees the user. Never share a client across requests with a token, and don't reintroduce the service-role key for user requests (it bypasses RLS).
- Roles (Technician, QA Reviewer, Lab Manager, Admin) and what each may do live in the database (`user_roles`, `role_permissions`); admins edit the grid on `/admin/staff`. Staff accounts are managed by the `admin-users` Supabase Edge Function (`DB-units/edge-functions/admin-users/`), which holds the service key inside Supabase.

### Frontend ([src/App.jsx](src/App.jsx))

`App.jsx` sets up routing: every route is wrapped by `BulkEntriesProvider` (bulk session state + localStorage autosave, so switching pages never loses bulk work) and `AppShell` (top nav bar; pages are `React.lazy`-loaded). Routes: `/` redirects to `/bulk` (bulk entries — the only certificate workflow), `/lookup/:entityType` lookups. Toasts go through `useNotify()` ([src/context/NotifyContext.jsx](src/context/NotifyContext.jsx)) — don't use `window.alert`.

[src/pages/BulkCalibrationPage.jsx](src/pages/BulkCalibrationPage.jsx) is the certificate workflow: one row per instrument ([src/components/bulk/BulkRow.jsx](src/components/bulk/BulkRow.jsx), memoised — keep handlers passed to it stable), rows matched to masters via `/api/match-master`, and "Generate certificates" renders each row to PDF in Web Workers (two at once on devices with 4+ cores and 4+ GB, see `src/pdf/renderCertificatePdf.js`) and merges them with pdf-lib. The page never loads @react-pdf on the main thread unless the worker fails. It does not save certificates to the database. (A separate single-certificate page existed until Nov 2026 and was removed at the lab's request.)

**PWA**: `vite-plugin-pwa` in [vite.config.js](vite.config.js) makes the build installable and precaches the whole app (including `public/fonts` for PDFs), so it opens offline. New deploys show a "New version available — Reload" snackbar ([src/components/common/UpdatePrompt.jsx](src/components/common/UpdatePrompt.jsx)), which checks for updates every 30 minutes. The service worker only exists in production builds (`npm run build`, `npm run cf:dev`), not in `npm run dev`. Icons are generated from `public/icon.svg` with `npx pwa-assets-generator`. Claude's built-in browser pane can't register service workers; test the PWA in real Chrome.

**Offline data** ([src/offline/](src/offline/)): every device keeps a full copy of the reference tables (companies, uuc_registry, uuc_final, master_fullnfinal, uuc_cmc_ranges) in IndexedDB, downloaded from `GET /api/sync`.
- `/api/sync` returns all rows plus a version; `?since=<version>` returns `{ unchanged: true }` when nothing changed. The version comes from `public.sync_version` (bumped by triggers, [DB-units/tables/sync_version.sql](DB-units/tables/sync_version.sql)), so the unchanged check is one tiny query; without that table the server falls back to fingerprinting every row.
- **All GET `/api/*` calls are answered locally, online or offline.** `installOfflineApi()` replaces axios's adapter and runs the real `server/api.js` in the browser over `server/localSupabase.js`, a read-only Supabase stand-in with PostgREST semantics.
- If you add a Supabase query method to `server/api.js`, implement it in `localSupabase.js` too, then run `npm run check:offline`. That script compares every lookup between live Supabase and the local copy and must report 0 differences.
- Writes (POST) go to the server, need internet, and trigger a re-sync.
- The first launch blocks on the download (`OfflineDataProvider`). The top-bar `OfflineStatus` shows freshness and offers "Sync now".
- The device re-syncs on launch, every 5 minutes, when the connection comes back, and when the tab becomes visible.
- The server modules are ES modules (`server/package.json` has `"type": "module"`), so they run in Node, Cloudflare and the browser.

**MUI v9**: system props (`fontWeight=`, `alignItems=` …) and `InputProps`/`inputProps`/`PopperComponent` are removed — use `sx`, `slotProps` and `slots`.

**Calibration data is simulated, not measured**: `generateCalibrationData` synthesizes M1/M2 readings around each nominal pressure point using a seeded PRNG (fixed seed `42`, so output is deterministic per input) plus a hysteresis offset derived from the selected accuracy class (`ACCURACY_FRACTIONS`). This is filling in a printable form with plausible calibration figures, not processing real instrument data — keep that in mind before "fixing" the numbers to be more realistic or non-deterministic.
