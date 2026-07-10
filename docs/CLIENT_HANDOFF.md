# OLOG Logistics — Client Handoff & Deployment Guide

This guide is for the **purchasing client's technical team** deploying OLOG to their own cloud accounts. You receive the full repository folder — web, API, database schema, mobile app, and production configuration.

---

## 1. What you are deploying

| Artifact | Technology | Deploy target |
|----------|------------|-------------|
| **Website + API** | Next.js 16, Node 20 | Vercel, Render, AWS, Azure, GCP, or Docker VPS |
| **Database** | PostgreSQL 16 | RDS, Cloud SQL, Render Postgres, Docker volume, etc. |
| **Mobile app** | Expo SDK 52 (React Native) | **iOS** (App Store / TestFlight) + **Android** (Play Store / APK) via Expo EAS |

Web and mobile are **separate installable products** that talk to the **same backend URL**.

---

## 2. Pre-deployment checklist

- [ ] Domain name + TLS certificate (`https://`)
- [ ] PostgreSQL database (empty — **not** a copy of developer DB)
- [ ] SMTP provider (SendGrid, AWS SES, Mailgun, etc.) for invite emails
- [ ] Secrets generated: `JWT_SECRET`, `CRON_SECRET` (`openssl rand -base64 48`)
- [ ] Expo account for mobile builds ([expo.dev](https://expo.dev))
- [ ] Apple Developer account (iOS) + Google Play Console (Android) for store release

---

## 3. Web platform deployment

### Step A — Configure environment

```bash
cp .env.production.example .env.production
```

Required variables:

| Variable | Description |
|----------|-------------|
| `IS_PRODUCTION` | `true` |
| `NEXT_PUBLIC_IS_PRODUCTION` | `true` (hides dev UI in browser) |
| `DATABASE_URL` | Production PostgreSQL connection string |
| `DIRECT_DATABASE_URL` | Optional. On Neon, set this to the **direct** (non-pooler) URL for migrations; keep `DATABASE_URL` as the **pooled** (`-pooler`) URL for the live app |
| `PG_POOL_MAX` | Optional. Max DB connections per serverless instance (default **2** on Netlify/Vercel, **10** locally). Keep 1–3 on serverless |
| `OLOG_DB_PUSH` | Optional Netlify build flag. Set to `0` to skip `prisma db push` on that deploy |
| `OLOG_ACCEPT_DATA_LOSS` | Optional Netlify build flag. Set to `1` only for a one-off emergency if Prisma refuses a destructive schema change (backup first). Default is **off** — builds never auto-accept data loss |
| `JWT_SECRET` | Session signing (32+ random chars) |
| `CRON_SECRET` | Protects cron API routes |
| `APP_URL` | Public URL, e.g. `https://app.yourdomain.com` |
| `EMAIL_ENABLED` | `true` |
| `SMTP_*` | Live mail provider credentials |

### Step B — Validate configuration

```bash
npm install
npm run prod:validate
```

### Step C — Initialize database (once per environment)

Follow [production-cutover.md](./production-cutover.md) exactly:

```bash
npx prisma db push
npm run prod:verify-db
```

Set bootstrap admin variables in `.env.production`, then:

```bash
npm run db:bootstrap-admin
```

**Never run `npm run db:seed` in production.**

### Step D — Choose hosting option

#### Option 1 — Vercel (recommended for Next.js)

1. Connect Git repository or upload project
2. Set all `.env.production` variables in Vercel project settings
3. Deploy — `vercel.json` configures cron jobs automatically
4. Point custom domain to Vercel
5. Use **external** managed PostgreSQL (Neon, Supabase, RDS) in `DATABASE_URL`
   - **Neon on Netlify:** set `DATABASE_URL` to the **pooled** connection (hostname includes `-pooler`) and `DIRECT_DATABASE_URL` to the direct connection for schema sync

#### Option 2 — Docker VPS (AWS EC2, DigitalOcean, etc.)

```bash
npm run prod:up
```

Includes app + PostgreSQL. For first boot:

```bash
npm run prod:init
npm run db:bootstrap-admin
```

#### Option 3 — Render / Railway

1. Create **Web Service** from repo (build: `npm run build`, start: `npm start`)
2. Create **PostgreSQL** add-on
3. Set environment variables from `.env.production.example`
4. Run migrations via one-off shell: `npx prisma db push`
5. Run bootstrap admin once
6. Configure cron jobs using `scripts/cron-invoke.sh` (see `scripts/crontab.example`)

### Step E — Enable scheduled jobs

| Job | Schedule (UTC) | Endpoint |
|-----|----------------|----------|
| Missed clock-in | Every 10 min | `POST /api/v1/cron/missed-clock-in` |
| License compliance | Daily 00:00 | `POST /api/v1/cron/license-compliance` |
| Document expiry | Daily 01:00 | `POST /api/v1/cron/document-expiry` |
| Vehicle maintenance | Daily 02:00 | `POST /api/v1/cron/vehicle-maintenance` |
| Recurring tasks | Hourly | `POST /api/v1/cron/recurring-tasks` |

Send header: `Authorization: Bearer <CRON_SECRET>`

**Netlify:** scheduled functions under `netlify/functions/` run automatically after a production deploy. Set `APP_URL` and `CRON_SECRET` in Netlify site env vars, then confirm jobs under **Functions** (Scheduled badge). You can click **Run now** to test one manually.

**Vercel:** `vercel.json` configures the same schedules.

**VPS / Render:** use `scripts/cron-invoke.sh` (see `scripts/crontab.example`).

**Health check:** `GET /api/v1/health` verifies the database (`checks.database: "up"`). Returns **503** if Neon/Postgres is down. Use `GET /api/v1/health?live=1` for a process-only probe that skips the database.

### Step F — Onboard first customer

1. System admin signs in (after email activation)
2. Go to `/admin/tenants` → **Provision New Tenant**
3. Company admin receives onboarding email
4. Company admin activates account, adds employees, sends invites

---

## 4. Mobile app deployment (iOS + Android)

The mobile app lives in `apps/mobile/`. It is **not** deployed to the same server as the website — it is built as native binaries.

### Step A — Prerequisites

```bash
cd apps/mobile
npm install
npm install -g eas-cli
eas login
eas init    # links project to your Expo account — sets EAS_PROJECT_ID
```

### Step B — Point mobile app at production API

Set in EAS build secrets or `eas.json` production profile:

```
EXPO_PUBLIC_API_URL=https://app.yourdomain.com
EXPO_PUBLIC_IS_PRODUCTION=true
```

Or copy `apps/mobile/.env.example` → `.env` for local testing.

### Step C — Customize bundle identifiers (before store submission)

In `app.config.ts` or build env:

```
IOS_BUNDLE_ID=com.yourcompany.ologdriver
ANDROID_PACKAGE=com.yourcompany.ologdriver
```

Update `eas.json` submit section with Apple ID and Play Console details.

### Step D — Build binaries

**Internal testing (APK for Android):**

```bash
npm run build:preview:android
npm run build:preview:ios
```

**Store production builds:**

```bash
npm run build:production:android
npm run build:production:ios
```

EAS builds in the cloud — no Mac required for Android; iOS builds use Expo's macOS workers.

### Step E — Distribute

| Platform | Method |
|----------|--------|
| **Android** | Download AAB/APK from EAS → upload to Play Console |
| **iOS** | EAS Submit → TestFlight → App Store review |

### Step F — Add app icons (recommended before store)

Replace default Expo icons:

1. Add `apps/mobile/assets/icon.png` (1024×1024)
2. Add `apps/mobile/assets/adaptive-icon.png` (Android)
3. Reference in `app.config.ts`:

```ts
icon: "./assets/icon.png",
```

---

## 5. Post-deployment verification

| Test | Expected |
|------|----------|
| `GET https://your-domain/api/v1/health` | `200 healthy` |
| `/login` | No demo account panel |
| `npm run prod:verify-db` | Passes (no demo tenants) |
| Provision tenant + SMTP | Onboarding email delivered |
| Mobile login | Works with provisioned driver account |
| Mobile clock-in | GPS + geofence against assigned shift |
| Cron with secret | `200`; without secret `401` |

---

## 6. Folder structure reference

```
olog-logistics-saas/
├── src/                    # Web app + API (Next.js)
├── apps/mobile/            # iOS + Android driver app (Expo)
├── prisma/                 # Database schema
├── docs/                   # Deployment documentation
├── scripts/                # Cron, validation, bootstrap
├── docker-compose.prod.yml # Production Docker stack
├── Dockerfile              # Container image for web
├── vercel.json             # Vercel cron config
├── .env.example            # Local development template
└── .env.production.example # Production template
```

**Do not commit** `.env` or `.env.production` with real secrets. Templates are provided.

---

## 7. Ongoing operations

| Task | Command / action |
|------|------------------|
| Schema updates | `npx prisma db push` or `prisma migrate deploy` |
| New system admin | Use bootstrap script once; then manage via DB if needed |
| Backup database | Your cloud provider's PostgreSQL backup policy |
| Monitor health | `GET /api/v1/health` |
| Rotate secrets | Update env vars, redeploy, invalidate sessions |

---

## 8. Getting help

- **Scope questions:** [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md)
- **Clean production DB:** [production-cutover.md](./production-cutover.md)
- **Mobile development:** [../apps/mobile/README.md](../apps/mobile/README.md)

---

## 9. Deliverable verification (for vendor handoff)

Before accepting the codebase, run:

```bash
npm run handoff:verify
```

Review [FRD_TRACEABILITY.md](./FRD_TRACEABILITY.md) for requirement-by-requirement sign-off.

This validates production env template, builds the web app, and type-checks the mobile app.
