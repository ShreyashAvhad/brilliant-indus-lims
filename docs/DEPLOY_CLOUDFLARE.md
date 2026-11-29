# Deploying to Cloudflare Pages

The app deploys as one Cloudflare Pages project:

- the React site is built by Vite into `dist/`
- the API (`/api/*`) runs as a Pages Function, in `functions/api/[[route]].js`

That function serves the same routes as the local server (`server/api.js`), so local and production run identical API code. Cloudflare's free plan allows commercial use.

## One-time setup (about 10 minutes)

1. **Cloudflare account.** Sign up at dash.cloudflare.com; the free plan is fine.
2. **GitHub access.** Cloudflare must be able to read `dhruv2003/brilliant-indus-lims`.
   - If the Cloudflare account belongs to someone other than the repo owner, add that person's GitHub account as a collaborator on the repo first.
   - When Cloudflare asks to install its GitHub app on the repo, the repo owner may need to approve it.
3. **Create the project.** Go to **Workers & Pages → Create → Pages → Connect to Git**, pick the repo, and choose production branch `main`.
4. **Build settings:**
   - Framework preset: **Vite** (or None)
   - Build command: `npm run build`
   - Build output directory: `dist`
   - Root directory: *(leave empty)*
5. **Variables** (*Settings → Variables and Secrets*, for Production and Preview):
   | Name | Value | Type |
   |---|---|---|
   | `SUPABASE_URL` | same as in `server/.env` | Text |
   | `SUPABASE_ANON_KEY` | same as in `server/.env` | **Secret** |
   | `NODE_VERSION` | `22` | Text |

   You can use `SUPABASE_SERVICE_ROLE_KEY` instead of the anon key; it bypasses row-level security. The anon key is the safer default, and it's what the app uses locally today.
6. **Deploy.** The first build takes a couple of minutes. The site is then at `https://<project-name>.pages.dev`, and a custom domain can be added under *Custom domains*.
7. *(Optional)* Under *Settings → Runtime*, set the compatibility date to `2026-11-01` to match local testing.

## Day to day

- Every push to `main` redeploys production automatically.
- Pushes to other branches get their own preview URL.
- To roll back, go to *Deployments* and choose *Rollback* on an older deployment.

## Not set up yet

There is **no login**. Anyone who has the URL can open the app and use the API, including adding companies, instruments and masters. Keep the URL private until staff login is added. Cloudflare Access (Zero Trust) can put the whole site behind an email login for free, for up to 50 users.

## Running locally

```bash
npm start        # Vite on :5173 + local API on :3001 (Node, same routes)
npm run cf:dev   # production build served by Cloudflare's runtime on :8788
```

`npm run cf:dev` reads Supabase settings from `.dev.vars`, which is git-ignored. It uses the same `KEY=value` format as `server/.env`, so you can create it with `cp server/.env .dev.vars`.
