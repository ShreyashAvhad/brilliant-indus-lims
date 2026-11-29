# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-page app for generating pressure-gauge **calibration certificates** for Brilliant Industries. A lab technician fills in customer/instrument/range details, the app auto-selects the appropriate reference "master" instrument and generates a calibration readings table formatted to match the company's printed certificate layout.

## Commands

```bash
npm run dev       # Vite dev server on :5173 (frontend only)
npm run server    # Express API on :3001 (backend only)
npm start         # both together, via `concurrently`
npm run build     # production build (outputs to dist/)
npm run preview   # preview the production build
```

There is no test suite and no lint config in this repo — don't assume `npm test`/`npm run lint` exist.

Run `npm start` for full local development; the Vite dev server proxies `/api/*` to `localhost:3001` (see [vite.config.js](vite.config.js)), so the frontend always talks to `/api/...` (relative paths via axios), never a hardcoded host.

## Architecture

**Two-process app**: Vite/React frontend (`src/`) + Express + Supabase backend (`server/`), no shared code between them — API contracts are informal (matched by hand, no schema/types).̦

### Backend ([server/index.js](server/index.js), [server/supabaseClient.js](server/supabaseClient.js))

- Data lives in **Supabase**. `supabaseClient.js` reads `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_ANON_KEY`, which is subject to RLS — see [server/rls-policies.sql](server/rls-policies.sql)) from `server/.env`.
- Plain `express` routes in `index.js`, no router modules. Key endpoint: `GET /api/match-master?uuc_id&rangeMin&rangeMax` resolves `uuc_final` rows for the UUC and returns the mapped masters from `master_fullnfinal`.
- Errors go through `publicError()` and are returned as `{ error }` with a non-2xx status — don't swallow them into empty results, the UI relies on them to tell "not found" from "server/database down".

### Frontend ([src/App.jsx](src/App.jsx))

`App.jsx` sets up routing: every route is wrapped by `BulkEntriesProvider` (bulk session state + localStorage autosave, so switching pages never loses bulk work) and `AppShell` (top nav bar; pages are `React.lazy`-loaded). Routes: `/` single certificate, `/bulk` bulk entries, `/lookup/:entityType` lookups. Toasts go through `useNotify()` ([src/context/NotifyContext.jsx](src/context/NotifyContext.jsx)) — don't use `window.alert`.

[src/pages/CertificatePage.jsx](src/pages/CertificatePage.jsx) owns the single-certificate `form` state and passes `form`/`setForm` to the section components under `src/components/` (`CertificateHeader`, `CustomerSection`, `UUCDetails`, `StaticFields`, `StandardEquipment`, `CalibrationTable`, `CertificateFooter`). The page is a stepper (Customer → Instrument → Master → Preview) with a live on-screen preview ([src/components/certificate/CertificatePreview.jsx](src/components/certificate/CertificatePreview.jsx)).

`UUCDetails` fetches by Instrument ID itself and calls `handleSearchMaster` in `CertificatePage`, which calls `/api/match-master` and stores the matched `masters`; those plus the UUC range/accuracy feed the result-table generators to produce the calibration table rows.

**MUI v9**: system props (`fontWeight=`, `alignItems=` …) and `InputProps`/`inputProps`/`PopperComponent` are removed — use `sx`, `slotProps` and `slots`.

**Calibration data is simulated, not measured**: `generateCalibrationData` synthesizes M1/M2 readings around each nominal pressure point using a seeded PRNG (fixed seed `42`, so output is deterministic per input) plus a hysteresis offset derived from the selected accuracy class (`ACCURACY_FRACTIONS`). This is filling in a printable form with plausible calibration figures, not processing real instrument data — keep that in mind before "fixing" the numbers to be more realistic or non-deterministic.
