# 🚛 OLOG Logistics

Multi-tenant **workforce & logistics SaaS** for operations teams — a web administration portal plus a native driver mobile app (**iOS & Android**), sharing one backend API and PostgreSQL database.

This repository is a **client-deliverable, cloud-deployable package**.

---

> 📖 **Full handoff guide:** For detailed deployment instructions, see [`docs/CLIENT_HANDOFF.md`](docs/CLIENT_HANDOFF.md).

---

## ✨ Features

### 🖥️ Web Platform

* **Scheduling & roster** — Permanent schedules, weekly roster, shift types, and hour alerts (40h / 60h)
* **Time & attendance** — Clock-in/out, timesheets, corrections, and leave workflows
* **Employees & HR** — Profiles, onboarding documents, company SOPs, and compliance gates
* **Fleet & inspections** — Vehicle registry, maintenance, and pre/post-trip inspections
* **Dispatch & live GPS** — Routes, board views, and field location visibility
* **Payroll & reports** — Export-ready payroll and operational reporting
* **Settings** — Modules, sidebar menu order, policies, holidays, and security profiles
* **Multi-tenant admin** — Company isolation, invitations, and system administration

### 📱 Driver Mobile App (`apps/mobile`)

* **Field login** — Secure access for drivers and field staff
* **My shifts & roster** — See assigned work on the go
* **Time clock** — GPS-aware punch flows for the field
* **Tasks, leave & messages** — Day-to-day operations from the phone
* **Inspections & onboarding** — Capture required field paperwork

---

## 🏗️ Tech Stack

| Layer | Technology |
|-------|------------|
| **Web framework** | Next.js `16` + React `19` |
| **API** | Next.js App Router (`/api/v1/*`) |
| **Mobile** | Expo / React Native (`apps/mobile`) |
| **Database** | PostgreSQL + Prisma `7` |
| **Auth** | Session JWT (`jose`), MFA (`otplib`), role permissions |
| **UI** | Tailwind CSS `4`, Lucide icons |
| **Maps** | Leaflet / React Leaflet |
| **Realtime** | Socket.IO |
| **Email / SMS** | Nodemailer (SMTP) + Twilio |
| **Storage** | Local / Postgres blobs / optional S3 |
| **Validation** | Zod |
| **Hosting** | Netlify (web) · Docker / VPS · Expo EAS (mobile) |

---

## 📁 Project Structure

```text
olog-logistics-saas/
├── apps/mobile/          # Expo driver app (iOS & Android)
├── docs/                 # Handoff, scope, cutover, release guides
├── prisma/               # Schema, seed, bootstrap scripts
├── scripts/              # Prod validate, Netlify init, pilot tools
├── src/app/              # Next.js pages + API routes
├── src/components/       # Web UI modules
├── src/lib/              # Domain logic, auth, scheduling, HR, etc.
├── docker-compose.prod.yml
└── package.json
```

---

## 🚀 Getting Started

### Prerequisites

* **Node.js** `20+`
* **PostgreSQL** `16+` (or `docker compose up -d postgres`)
* **npm**

### Quick Setup — Web API + Dashboard

```bash
cp .env.example .env
# Edit DATABASE_URL, then:

npm install
npm run db:push
npm run db:seed          # LOCAL DEV ONLY — demo company + accounts
npm run dev:app
```

Open [http://localhost:3000](http://localhost:3000).

### Quick Setup — Mobile (optional)

```bash
npm run mobile:install
cd apps/mobile && cp .env.example .env
npm start
```

See [`apps/mobile/README.md`](apps/mobile/README.md) for device builds and Expo details.

---

## 🏛️ Architecture

```text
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

* **Separate frontends, one backend** — mobile does not duplicate web business logic
* Every company is isolated by `tenant_id` at the database layer
* Production mode disables demo login shortcuts and blocks demo seed scripts

---

## ☁️ Production Deployment

> ⚠️ **Important:** Do **not** run `db:seed` in production. Use a fresh PostgreSQL database.

```bash
cp .env.production.example .env.production
# Fill secrets, APP_URL, SMTP, DATABASE_URL

npm run prod:validate
npm run prod:init          # schema + verify no demo data
npm run db:bootstrap-admin # once — platform system admin
npm run prod:up            # Docker: app + postgres
```

Deploy web to **Netlify**, **Vercel**, **Render**, **AWS**, **Azure**, or a **Docker VPS**.  
Build mobile for stores with **Expo EAS** (Android APK/AAB + iOS IPA).

**Read next:**

* [`docs/CLIENT_HANDOFF.md`](docs/CLIENT_HANDOFF.md) — full deployment guide
* [`docs/PRODUCT_SCOPE.md`](docs/PRODUCT_SCOPE.md) — v1.0 vs roadmap
* [`docs/production-cutover.md`](docs/production-cutover.md) — blank-database bootstrap
* [`docs/MOBILE_RELEASE.md`](docs/MOBILE_RELEASE.md) — store release notes

---

## ✅ Verify Before Handoff

```bash
npm run handoff:verify
```

Runs production env validation, web production build, and mobile TypeScript check.

Sign-off matrix: [`docs/FRD_TRACEABILITY.md`](docs/FRD_TRACEABILITY.md).

---

## 📦 What's Included

| Component | Path | Purpose |
|-----------|------|---------|
| **Web platform** | `/` (Next.js) | Admin, supervisor, and employee portals |
| **REST API** | `/api/v1/*` | Shared backend for web and mobile |
| **Driver mobile app** | `apps/mobile/` | Expo React Native field client |
| **Database** | Prisma + PostgreSQL | Multi-tenant data store |
| **Production Docker** | `docker-compose.prod.yml` | Self-hosted VPS / cloud VM stack |

---

## 🔐 Security Note

> ⚠️ **Important:** Never commit real secrets. Keep `JWT_SECRET` / `NEXTAUTH_SECRET`, `DATABASE_URL`, SMTP, Twilio, and storage credentials in environment variables (`.env`, Netlify, or your host). Production validates required secrets via `npm run prod:validate`.

---

## 📄 License

Proprietary — licensed to the purchasing client. All rights reserved unless otherwise agreed in writing.
