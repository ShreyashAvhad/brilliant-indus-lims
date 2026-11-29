# Deploying to Cloudflare

The app deploys as one Cloudflare **Worker** with static assets, configured in [`wrangler.jsonc`](../wrangler.jsonc):

- **The React site:** built by Vite into `dist/` and served as static files. Unknown paths such as `/bulk` fall back to `index.html`.
- **`/api/*`:** runs [`worker/index.js`](../worker/index.js), which serves the shared API in `server/api.js`, the same code that runs locally.

Cloudflare's free plan allows commercial use.

## Setup (already done for `brilliant-indus-lims`)

1. In Cloudflare, go to **Workers & Pages → Create → Import a repository**, pick `dhruv2003/brilliant-indus-lims`, branch `main`.
   - The Cloudflare account's GitHub login needs access to the repo. If needed, add that person as a collaborator, and the repo owner approves Cloudflare's GitHub app.
2. Build settings:
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
   - The Worker name must match `"name"` in `wrangler.jsonc` (`brilliant-indus-lims`).
3. **Variables:** go to *Worker → Settings → Variables and Secrets* and add:
   | Name | Value | Type |
   |---|---|---|
   | `SUPABASE_URL` | same as in `server/.env` | Text |
   | `SUPABASE_ANON_KEY` | same as in `server/.env` | **Secret** |

   `keep_vars: true` in `wrangler.jsonc` stops deploys from deleting these. You can use `SUPABASE_SERVICE_ROLE_KEY` instead of the anon key; it bypasses row-level security. The anon key is the safer default.
4. Re-run the deploy, or push to `main`. The site is then live at `https://brilliant-indus-lims.<account>.workers.dev`, and a custom domain can be added under *Settings → Domains & Routes*.

## Day to day

- Every push to `main` builds and deploys automatically.
- To roll back, go to *Worker → Deployments* and pick an earlier version.

## Not set up yet

There is **no login**. Anyone who has the URL can use the app and the API, including adding companies, instruments and masters. Keep the URL private until staff login is added. Cloudflare Access can put the whole site behind an email login for free, for up to 50 users.

## Running locally

```bash
npm start        # Vite on :5173 + local API on :3001 (Node, same routes)
npm run cf:dev   # production build on the Worker runtime on :8788
```

`npm run cf:dev` reads Supabase settings from `.dev.vars`, which is git-ignored. It uses the same `KEY=value` format as `server/.env`, so you can create it with `cp server/.env .dev.vars`.

*`functions/api/[[route]].js` is only used if the app is ever deployed as a Cloudflare **Pages** project instead of a Worker; it serves the same API.*
