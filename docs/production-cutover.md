# OLOG Logistics — Production Cutover Log

Use this checklist when moving from local development to a **clean, pilot-ready production** environment. The goal is a PostgreSQL database with **zero demo tenants, zero seeded workforce data**, and only real accounts created through provisioning flows.

---

## Prerequisites

- PostgreSQL 16+ (managed service or Docker volume)
- Domain + TLS (`APP_URL=https://your-domain.com`)
- SMTP credentials for live onboarding email
- Strong secrets (`JWT_SECRET`, `CRON_SECRET`) — generate with `openssl rand -base64 48`

---

## Step 1 — Create environment file

For **client production** (real domain):

```bash
cp .env.production.example .env.production
```

For **local production pilot** (no seed, separate DB on localhost):

```bash
cp .env.pilot.example .env.pilot
npm run pilot:init
npm run pilot:dev
```

`pilot:init` creates database `olog_pilot`, syncs schema, verifies no demo fixtures, and bootstraps the system administrator. Your dev database (`olog_logistics` + seed data) is untouched.

Edit `.env.production` and set at minimum:

| Variable | Purpose |
|----------|---------|
| `IS_PRODUCTION=true` | Hides web demo UI, blocks seed script |
| `NEXT_PUBLIC_IS_PRODUCTION=true` | Hides client dev helpers (GPS simulator, etc.) |
| `DATABASE_URL` | Production PostgreSQL connection string |
| `DIRECT_DATABASE_URL` | Optional Neon direct (non-pooler) URL for migrations |
| `PG_POOL_MAX` | Optional; keep 1–3 on Netlify/Vercel |
| `JWT_SECRET` | Session signing |
| `CRON_SECRET` | Secures `/api/v1/cron/*` |
| `APP_URL` | Public HTTPS URL for activation emails |
| `EMAIL_ENABLED=true` | Live SMTP |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM` | Mail delivery |

**Mobile driver app (Expo):** set before building or starting:

```bash
EXPO_PUBLIC_IS_PRODUCTION=true
EXPO_PUBLIC_API_URL=https://your-domain.com
```

Or set `expo.extra.isProduction: true` in `apps/mobile/app.json` for release builds.

---

## Step 2 — Validate configuration (no database writes)

```bash
npm run prod:validate
```

Fix any reported errors before continuing.

---

## Step 3 — Provision blank PostgreSQL

Create an **empty** database. Do **not** copy your local development database.

### Option A — Docker (recommended for VPS)

```bash
npm run prod:up
# Starts Postgres + app. For first-time schema only:
npm run prod:init
```

`prod:init` runs, in order:

1. `scripts/validate-production-env.ts`
2. `npx prisma db push` (structural schema only)
3. `scripts/verify-production-database.ts` (confirms no demo fixtures)

### Option B — Managed Postgres (Render, RDS, etc.)

```bash
export IS_PRODUCTION=true
export NEXT_PUBLIC_IS_PRODUCTION=true
# ... other vars from .env.production

npx prisma db push
npm run prod:verify-db
```

---

## Step 4 — Verify database is demo-free

```bash
npm run prod:verify-db
```

This **must pass** before bootstrap. It fails if any of these exist:

- Tenants with slugs `olog-demo` or `acme-freight`
- Demo portal emails (`admin@olog-demo.com`, `driver@olog-demo.com`, etc.)

### ⛔ Never run in production

```bash
npm run db:seed
```

`prisma/seed.ts` refuses to execute when `IS_PRODUCTION=true`. The seed script creates **OLOG Demo Logistics** and demo portal accounts — it is for local development only.

---

## Step 5 — Bootstrap the platform system administrator (once)

Set bootstrap variables in `.env.production`:

```bash
BOOTSTRAP_SYSTEM_ADMIN_EMAIL=admin@yourcompany.com
BOOTSTRAP_SYSTEM_ADMIN_FIRST_NAME=Alex
BOOTSTRAP_SYSTEM_ADMIN_LAST_NAME=Admin
```

Run **once** on the clean database:

```bash
npm run db:bootstrap-admin
```

This creates:

- `olog-platform` tenant (internal platform scope)
- One `SYSTEM_ADMIN` user (password unset until activation)
- Onboarding email with activation link (when SMTP is enabled)

The script calls `assertProductionDatabaseClean()` first — it will abort if demo data is present.

---

## Step 6 — Deploy application

### Docker VPS

```bash
npm run prod:up
```

### Vercel

1. Set all production env vars in the Vercel project
2. Deploy from Git
3. Crons are defined in `vercel.json` (requires `CRON_SECRET` in project env)

---

## Step 7 — Schedule automation

### Vercel

Crons run automatically from `vercel.json` when `CRON_SECRET` is configured.

### VPS / Docker

Add to system crontab (see `scripts/crontab.example`):

```bash
*/10 * * * * cd /app && CRON_SECRET=... APP_URL=https://your-domain.com ./scripts/cron-invoke.sh missed-clock-in
0 0 * * * cd /app && CRON_SECRET=... APP_URL=https://your-domain.com ./scripts/cron-invoke.sh license-compliance
```

Or enable the Docker cron profile:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production --profile cron up -d
```

---

## Step 8 — Onboard first customer tenant

1. Sign in as system administrator (after activating via email link)
2. Open `/admin/tenants`
3. **Provision New Tenant** — creates tenant, default settings, and company admin invite
4. Company admin activates account and provisions employees through the web portal

No seed script is involved. All workforce data is tenant-scoped and created through the product.

---

## Step 9 — Post-cutover smoke test

| Check | Expected |
|-------|----------|
| `/login` | No “Seeded accounts” panel |
| Mobile login | No “Sign in as demo driver” button |
| `GET /api/v1/auth/roles` | `404` in production |
| `npm run prod:verify-db` | Passes |
| Provision tenant + invite email | Delivered via SMTP |
| Cron endpoints | `401` without `CRON_SECRET`, `200` with valid header |

---

## Strict order of operations (summary)

```
1. cp .env.production.example → .env.production
2. npm run prod:validate
3. npx prisma db push          (schema only)
4. npm run prod:verify-db      (must be clean)
5. npm run db:bootstrap-admin  (once — system admin only)
6. Deploy app + enable crons + SMTP
7. Provision customer tenants via /admin/tenants

NEVER: npm run db:seed
```

---

## Recovering from a polluted database

If demo data was accidentally loaded into a production database:

1. **Preferred:** drop and recreate the PostgreSQL database, then repeat Steps 3–8
2. **Manual cleanup:** delete demo tenants (`olog-demo`, `acme-freight`) and demo users, then re-run `npm run prod:verify-db`

Do not reuse a development database dump for production.
