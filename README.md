# OLOG Logistics

Multi-tenant workforce and logistics SaaS — web administration portal plus native driver mobile app (iOS & Android).

This repository is a **client-deliverable, cloud-deployable package**. The web app and mobile app share one backend API and PostgreSQL database.

---

## What's included

| Component | Path | Purpose |
|-----------|------|---------|
| **Web platform** | `/` (Next.js) | Company admin, supervisor, and employee web portals |
| **REST API** | `/api/v1/*` | Shared backend for web and mobile |
| **Driver mobile app** | `apps/mobile/` | Expo React Native — iOS & Android field client |
| **Database** | Prisma + PostgreSQL | Multi-tenant data store |
| **Production Docker** | `docker-compose.prod.yml` | Self-hosted VPS / cloud VM stack |

**Read first:** [docs/CLIENT_HANDOFF.md](docs/CLIENT_HANDOFF.md) — full deployment guide for your team.  
**Product scope:** [docs/PRODUCT_SCOPE.md](docs/PRODUCT_SCOPE.md) — what v1.0 includes vs roadmap.  
**Production cutover:** [docs/production-cutover.md](docs/production-cutover.md) — blank-database bootstrap checklist.

---

## Architecture

```
┌─────────────────────┐     ┌─────────────────────┐
│  Web (Next.js)      │     │  Mobile (Expo)      │
│  Admin / Supervisor │     │  iOS + Android      │
│  Employee portal    │     │  Driver field app   │
└──────────┬──────────┘     └──────────┬──────────┘
           │    HTTPS / REST API       │
           └────────────┬──────────────┘
                        ▼
              ┌──────────────────┐
              │  PostgreSQL      │
              │  (multi-tenant)  │
              └──────────────────┘
```

- **Separate frontends**, **one backend** — mobile does not duplicate web business logic.
- Every tenant is isolated by `tenant_id` at the database layer.
- Production mode disables all demo login shortcuts and blocks demo seed scripts.

---

## Quick start (local development only)

### Prerequisites

- Node.js 20+
- PostgreSQL 16+ (or `docker compose up -d postgres` from project root)
- npm

### Web API + dashboard

```bash
cp .env.example .env
# Edit DATABASE_URL, then:
npm install
npm run db:push
npm run db:seed          # LOCAL DEV ONLY — creates demo company + accounts
npm run dev:app
```

Open [http://localhost:3000](http://localhost:3000).

### Mobile (optional, points at local API)

```bash
npm run mobile:install
cd apps/mobile && cp .env.example .env
npm start
```

See [apps/mobile/README.md](apps/mobile/README.md).

---

## Production deployment (summary)

**Do not use `db:seed` in production.** Use a fresh PostgreSQL database.

```bash
cp .env.production.example .env.production
# Fill secrets, APP_URL, SMTP, DATABASE_URL

npm run prod:validate
npm run prod:init          # schema + verify no demo data
npm run db:bootstrap-admin # once — platform system admin
npm run prod:up            # Docker: app + postgres
```

Deploy web to **Vercel**, **Render**, **AWS**, **Azure**, or **Docker VPS** — see [docs/CLIENT_HANDOFF.md](docs/CLIENT_HANDOFF.md).

Build mobile for stores with **Expo EAS** (Android APK/AAB + iOS IPA).

---

## Verify deliverable before handoff

```bash
npm run handoff:verify
```

See [docs/FRD_TRACEABILITY.md](docs/FRD_TRACEABILITY.md) for client sign-off matrix.

Runs production env validation, web production build, and mobile TypeScript check.

---

## Support boundaries (v1.0)

The **web platform** is pilot-ready for workforce + logistics operations (scheduling, time clock, timesheets, leave, payroll export, fleet, dispatch, inspections, tenant provisioning).

The **mobile app v1.0** is the **driver field client**: login, assigned shifts, GPS clock-in/out. Additional mobile features (leave, announcements, inspections) are documented as Phase 2 in [docs/PRODUCT_SCOPE.md](docs/PRODUCT_SCOPE.md).

---

## License

Proprietary — licensed to the purchasing client. All rights reserved unless otherwise agreed in writing.
