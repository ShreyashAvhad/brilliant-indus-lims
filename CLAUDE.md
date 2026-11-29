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

Production is a **Cloudflare Worker** with static assets (`wrangler.jsonc`: `dist/` as assets, `/api/*` → `worker/index.js`); see [docs/DEPLOY_CLOUDFLARE.md](docs/DEPLOY_CLOUDFLARE.md).

There is no lint config — don't assume `npm run lint` exists.

Run `npm start` for full local development; the Vite dev server proxies `/api/*` to `localhost:3001` (see [vite.config.js](vite.config.js)), so the frontend always talks to `/api/...` (relative paths via axios), never a hardcoded host.

## Architecture

**Two-part app**: Vite/React frontend (`src/`) + a Hono API over Supabase (`server/api.js`), no shared code between them — API contracts are informal (matched by hand, no schema/types).̦

### Backend ([server/api.js](server/api.js))

- The whole API is one **Hono** app built by `createApi({ getSupabase })` in `server/api.js`. It runs in two places with identical routes:
  - locally, via `server/index.js` (`@hono/node-server`, using the Node Supabase client in `server/supabaseClient.js`, which has a DNS workaround and reads `server/.env`)
  - in production, in the Cloudflare Worker `worker/index.js` (Supabase client from `server/edgeSupabase.mjs`, using the Worker's `SUPABASE_URL` + `SUPABASE_ANON_KEY`/`SUPABASE_SERVICE_ROLE_KEY` variables). `functions/api/[[route]].js` is the same API for a Pages deployment, unused today
- `server/api.js` must stay runtime-neutral: no Node-only modules (fs, dns, undici, dotenv). Supabase always comes from `getSupabase`.
- Route bodies are written Express-style `(req, res, supabase)` and wrapped by `adapt()`. Key endpoint: `GET /api/match-master?uuc_id&rangeMin&rangeMax` resolves `uuc_final` rows for the UUC and returns the mapped masters from `master_fullnfinal`. The matching logic is in `server/matching.js` (snapshot-tested).
- Errors go through `publicError()` and are returned as `{ error }` with a non-2xx status — don't swallow them into empty results, the UI relies on them to tell "not found" from "server/database down".
- There is no auth yet: the deployed API is public.

### Frontend ([src/App.jsx](src/App.jsx))

`App.jsx` sets up routing: every route is wrapped by `BulkEntriesProvider` (bulk session state + localStorage autosave, so switching pages never loses bulk work) and `AppShell` (top nav bar; pages are `React.lazy`-loaded). Routes: `/` redirects to `/bulk` (bulk entries — the only certificate workflow), `/lookup/:entityType` lookups. Toasts go through `useNotify()` ([src/context/NotifyContext.jsx](src/context/NotifyContext.jsx)) — don't use `window.alert`.

[src/pages/BulkCalibrationPage.jsx](src/pages/BulkCalibrationPage.jsx) is the certificate workflow: one row per instrument ([src/components/bulk/BulkRow.jsx](src/components/bulk/BulkRow.jsx), memoised — keep handlers passed to it stable), rows matched to masters via `/api/match-master`, and "Generate certificates" renders each row to PDF and merges them. It does not save certificates to the database. (A separate single-certificate page existed until Nov 2026 and was removed at the lab's request.)

**PWA**: `vite-plugin-pwa` in [vite.config.js](vite.config.js) makes the build installable and precaches the whole app (including `public/fonts` for PDFs), so it opens offline. GET `/api/*` responses are cached network-first, so lookups seen before still work offline. New deploys show a "New version available — Reload" snackbar ([src/components/common/UpdatePrompt.jsx](src/components/common/UpdatePrompt.jsx)), which checks for updates every 30 minutes. The service worker only exists in production builds (`npm run build`, `npm run cf:dev`), not in `npm run dev`. Icons are generated from `public/icon.svg` with `npx pwa-assets-generator`. Claude's built-in browser pane can't register service workers; test the PWA in real Chrome.

**MUI v9**: system props (`fontWeight=`, `alignItems=` …) and `InputProps`/`inputProps`/`PopperComponent` are removed — use `sx`, `slotProps` and `slots`.

**Calibration data is simulated, not measured**: `generateCalibrationData` synthesizes M1/M2 readings around each nominal pressure point using a seeded PRNG (fixed seed `42`, so output is deterministic per input) plus a hysteresis offset derived from the selected accuracy class (`ACCURACY_FRACTIONS`). This is filling in a printable form with plausible calibration figures, not processing real instrument data — keep that in mind before "fixing" the numbers to be more realistic or non-deterministic.
