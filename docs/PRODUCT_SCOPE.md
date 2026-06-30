# OLOG Logistics — Product Scope (v1.0 Deliverable)

This document defines what the client receives as **business-ready v1.0** versus items on the product roadmap. Use it to set deployment and training expectations.

---

## v1.0 — Included and production-ready

### Web platform (primary business surface)

Multi-tenant SaaS for company administrators, supervisors, and employees:

| Module | Capability |
|--------|------------|
| **Tenant provisioning** | System admin creates companies via `/admin/tenants`; onboarding email to company admin |
| **Employees** | CRUD, CSV import, license tracking, portal invites |
| **Scheduling** | Shifts, recurring work schedules, assignment, My Schedule |
| **Shift marketplace** | Open shifts, claims, swaps, supervisor approval |
| **Time & attendance** | Clock in/out, breaks, geofence enforcement, missed punch corrections |
| **Timesheets** | Auto-generate, employee submit, supervisor approve |
| **Leave** | Requests, approvals, balances |
| **Payroll** | Hours preview + CSV export |
| **Communications** | Announcements + direct team chat |
| **Fleet & dispatch** | Vehicles, routes, driver/vehicle assignment |
| **Inspections** | Pre/post-trip checklists, defect workflow |
| **Compliance** | License expiry scans, automated alerts |
| **Reports & audit** | Operations reports, tenant audit log |
| **Security** | Password policy, CSRF, session timeouts, MFA |
| **Webhooks** | Outbound HTTPS events for payroll/HR integrations |

### Mobile app v1.0 — Driver field client (iOS + Android)

Native builds via Expo EAS (`apps/mobile`):

| Feature | Status |
|---------|--------|
| Email/password login (Bearer token) | Included |
| Home dashboard (shift, hours, unread) | Included |
| My Shifts + GPS clock-in / clock-out | Included |
| Timecard, breaks, leave requests | Included |
| Open shifts marketplace | Included |
| Announcements + direct chat | Included |
| Vehicle inspections (pre/post trip) | Included |
| Push notifications (Expo) | Included — requires EAS + physical device |
| Demo login shortcuts | **Removed in production builds** |
| Store icons / splash | Generated via `npm run generate:assets` in `apps/mobile` |

### Infrastructure

| Item | Status |
|------|--------|
| Docker production stack | Included |
| Vercel cron configuration | Included |
| Environment validation on boot | Included |
| Demo data blocking in production | Included |
| SMTP transactional email | Included (client configures provider) |
| PostgreSQL multi-tenancy | Included |

---

## Roadmap — Not in v1.0 deliverable

These are **not blockers for pilot launch** but are **not included** in this handoff:

| Item | Notes |
|------|-------|
| Google / Microsoft SSO | Email/password + invite only — see [SSO_ROADMAP.md](./SSO_ROADMAP.md) |
| Full mobile parity with web | Admin/payroll on web only |
| Live GPS map / route tracking | Geofence at clock-in only today |
| Task assignment module | Not built |
| SSO (Google / Microsoft / Apple) | Email/password only |
| Full TOTP MFA login flow | Toggle exists; QR verify-on-login not complete |
| Billing / subscriptions per tenant | Not built |
| GraphQL API | REST only |
| App Store / Play Store listing assets | Client submits; build configs provided |

---

## Scalability model

| Layer | Approach |
|-------|----------|
| **Web** | Stateless Next.js — horizontal scale behind load balancer or serverless (Vercel) |
| **API** | Same Next.js deployment — 68 REST routes |
| **Database** | PostgreSQL — scale vertically or use managed HA (RDS, Cloud SQL, etc.) |
| **Mobile** | Thin client — scale is on API + DB, not on device installs |
| **Cron** | Vercel cron, system crontab, or Docker cron sidecar |

Recommended production path for most clients: **managed PostgreSQL + Vercel (web)** + **EAS (mobile builds)**.

---

## Definition of “business ready” for this deliverable

✅ Client can deploy web to cloud with **no demo data**  
✅ Client can provision **real companies and users**  
✅ Client can ship **iOS and Android** driver app binaries  
✅ Workforce daily loop works on web end-to-end  
✅ Drivers can clock in from mobile with GPS  

❌ Not a 100% FRD clone of Deputy or every future mobile screen  
❌ **Deputy 100% parity** is a phased program — see [DEPUTY_PARITY_ROADMAP.md](./DEPUTY_PARITY_ROADMAP.md)  
❌ Not including hosted/managed operations (client runs their own cloud accounts)
