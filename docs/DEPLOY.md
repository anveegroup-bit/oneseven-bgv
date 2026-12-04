# Deploying oneSEVEN Employee BGV

The app needs Node 22 and a PostgreSQL 16 database.
`npm run start:prod` applies database migrations, loads demo data if `SEED_DEMO=1` (only once), and starts the server.
`/api/health` returns `{"ok":true}` when the app and database are up.

## Option A – Render (test server, about 10 minutes)

1. Sign in at render.com with GitHub and allow access to `anveegroup-bit/oneseven-bgv`.
2. **New → Blueprint**, pick the repository, and **Apply**. Render reads `render.yaml` and creates:
   - `oneseven-bgv` web service (Singapore, Starter plan)
   - `oneseven-bgv-db` PostgreSQL 16 (Singapore, Basic plan)
3. Wait for the first deploy to finish, then open the `onrender.com` address Render shows.
4. Sign in with `demo@oneseven.local` / `demo12345`, then **change that password** (Settings → Your profile), because the test server is on the public internet.

Every merge to `main` redeploys automatically.

**Email:** until `SMTP_URL` is set, emails (invites, reset links, sign-in codes) are not sent. They appear in the service's **Logs** tab in Render instead. To send real email, add `SMTP_URL` under the service's **Environment** settings, for example `smtps://USER:PASSWORD@smtp.zeptomail.in:465`.

**Custom domain (optional):** in the service, **Settings → Custom Domains**, add e.g. `test.oneseventech.in`, create the CNAME record Render shows at your DNS provider, then set `APP_URL=https://test.oneseventech.in`.

## Option B – Vercel

Vercel runs only a build, so `npm run vercel-build` (used automatically by Vercel) applies the database migrations and, if `SEED_DEMO=1`, loads the demo data once before building. Without this, pages that read the database fail with "Application error: a server-side exception has occurred".

1. In the Vercel project, open **Storage** and connect a **Postgres** database (e.g. Neon). Make sure an environment variable named `DATABASE_URL` exists (Settings → Environment Variables). If the database added `POSTGRES_PRISMA_URL` instead, create `DATABASE_URL` with the same value.
2. Add `SEED_DEMO` = `1` to load the demo logins, and `APP_URL` = your Vercel address (e.g. `https://oneseven-bgv.vercel.app`).
3. **Redeploy** (Deployments → ⋯ → Redeploy). The build log should show "All migrations have been successfully applied" and "Seeded … candidates".
4. Sign in with `demo@oneseven.local` / `demo12345` and change the password.

Limits on Vercel:
- **Login rate limits are counted per server instance**, not across all of them.
- **Emails aren't sent until `SMTP_URL` is set.** Until then, links and sign-in codes appear in the Vercel function logs (Deployments → the deployment → Logs).

## Option C – Any Linux server with Docker (e.g. AWS Lightsail Mumbai)

```bash
docker build -t oneseven .
docker run -d --name oneseven -p 3000:3000 \
  -e DATABASE_URL="postgresql://USER:PASSWORD@HOST:5432/oneseven" \
  -e APP_URL="https://test.oneseventech.in" -e SEED_DEMO=1 \
  -v oneseven-data:/data --restart unless-stopped oneseven
```

Put a reverse proxy with HTTPS (Caddy or Nginx with Let's Encrypt) in front of port 3000.

## Before real customers (production)

- Host in India (AWS Mumbai `ap-south-1` or Azure Central India) for RBI and DPDP data-residency expectations.
- Managed PostgreSQL with daily backups and point-in-time restore; off-site database backups.
- Real email via `SMTP_URL`, `SEED_DEMO` unset, and an external security test (VAPT).
