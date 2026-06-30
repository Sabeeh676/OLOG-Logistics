# FRD Traceability Matrix — Client Sign-Off

This matrix maps the **Workforce Management Platform FRD** (v1 deliverable) to the OLOG Logistics codebase. Use it for pilot acceptance and change-control.

**Status legend**

| Status | Meaning |
|--------|---------|
| **Met** | Implemented and usable in production pilot |
| **Partial** | Core flow works; FRD sub-features incomplete |
| **Roadmap** | Not in v1; documented future work |
| **N/A** | Out of vendor scope or client infrastructure |

**Overall v1 estimate:** ~**84–86%** of FRD functional scope · **~90%** pilot deploy readiness

---

## 1. System Architecture

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Admin portal (company administrators) | **Met** | Web dashboard, role `COMPANY_ADMIN` |
| Manager portal (supervisors) | **Met** | Same web app, role `SUPERVISOR` |
| Employee mobile app (iOS + Android) | **Met** | `apps/mobile` — Expo SDK 52, EAS builds |
| REST API | **Met** | Next.js App Router, ~73 routes under `/api/v1` |
| GraphQL (future) | **Roadmap** | REST only |

---

## 2. User Roles

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| System Administrator | **Met** | `/admin`, `/admin/tenants`, global audit |
| Company Administrator | **Met** | Full tenant config, employees, payroll export |
| Supervisor | **Met** | Scheduling, approvals, read-only employees |
| Employee / Driver | **Met** | Web + mobile field features |
| Billing (system admin) | **Roadmap** | No subscription module |

---

## 3. Authentication & Security

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Email + password | **Met** | Invite → `/activate` → login; no public sign-up |
| Google SSO | **Partial** | Web login + callback; requires env + invited user |
| Microsoft SSO | **Partial** | Web login + callback; requires env + invited user |
| Apple Sign-In | **Roadmap** | — |
| SMS OTP | **Roadmap** | — |
| MFA | **Partial** | Toggle + schema; not enforced at login |
| Device management | **Roadmap** | — |
| Session timeout | **Met** | JWT session + idle timeout env |
| Password policies | **Partial** | Activation validation; no full policy engine |

---

## 4. Employee Management

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| CRUD profiles | **Met** | `/employees`, CSV import |
| Core fields (name, email, code) | **Met** | Employee model |
| Phone, department, position, supervisor | **Partial** | Department model; not all fields on UI |
| Payroll fields (rates, payroll ID) | **Met** | Employee edit form + payroll export |
| Driver license + expiry | **Met** | License on employee, scheduling guard |
| Certifications | **Partial** | Model exists; limited UI |
| Document upload (W4, I9, etc.) | **Roadmap** | — |
| Portal invite | **Met** | Invite → activation link |

---

## 5. Scheduling

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Single shift create | **Met** | `/dashboard/scheduling` |
| Recurring shifts | **Partial** | `EmployeeWorkSchedule`; basic recurrence |
| Open shifts | **Met** | Marketplace + `isOpen` flag |
| Calendar / list views | **Met** | Weekly grid + list |
| Location / department views | **Partial** | Location on shift; no dept calendar |
| Shift templates | **Roadmap** | — |
| Drag-and-drop | **Roadmap** | — |
| License compliance on assign | **Met** | Server-side block |

---

## 6. Shift Marketplace

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Open shift board | **Met** | Web + mobile |
| Claim shift | **Met** | Pending supervisor approval |
| Shift swap workflow | **Met** | Request → approval → update |
| Supervisor approval | **Met** | Claims + swaps |

---

## 7. Time Clock

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Mobile GPS clock in/out | **Met** | Mobile + API |
| Geofence enforcement | **Met** | Tenant setting + radius |
| Break start/end | **Met** | Web + mobile |
| Web browser clock | **Met** | Timecard module |
| Missed punch / corrections | **Met** | Timecard correction workflow |
| QR code clock | **Roadmap** | — |
| Biometric device API | **Roadmap** | — |

---

## 8. GPS & Location

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Geofencing (clock-in radius) | **Met** | e.g. 150m tenant setting |
| Live GPS manager map | **Roadmap** | Not built |
| Route history / tracking | **Roadmap** | Punch coordinates stored; no map UI |
| Background location (mobile) | **Partial** | Permission strings; shift-scoped policy |

---

## 9. Timesheets

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Auto-generate from punches | **Met** | Timesheet service |
| Regular / OT hours | **Met** | Period totals |
| Employee submit | **Met** | Submit workflow |
| Supervisor approve | **Met** | Approval API + UI |
| Payroll lock | **Partial** | Approved status; no separate lock flag |

---

## 10. Payroll Integration

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| CSV export | **Met** | `/dashboard/payroll` |
| ADP / Paychex / Gusto / QuickBooks native | **Roadmap** | CSV handoff only |
| Double time / holiday pay rules | **Met** | OT bands + company holiday calendar + holiday pay multiplier |

---

## 11. Leave Management

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Leave types (PTO, sick, etc.) | **Met** | Balances + requests |
| Request → approve workflow | **Met** | Web; mobile request |
| Balances (accrued / used / available) | **Met** | Leave balance model |

---

## 12. Team Communication

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Direct messages | **Met** | Web + mobile |
| Group chats | **Partial** | Schema supports GROUP; UI direct-first |
| Location chats | **Roadmap** | — |
| Announcements | **Met** | Web + mobile |
| Read receipts | **Partial** | DB + unified notification feed |
| Push notifications | **Partial** | Expo push; chat trigger; expand events |
| In-app notification bell | **Met** | Unified feed (announcements + chat + system) |

---

## 13. Task Management

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Task assignment | **Roadmap** | Module not built |
| Mobile tasks (§16) | **Roadmap** | — |

---

## 14. Vehicle Inspection

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Pre-trip checklist | **Met** | Web + mobile |
| Post-trip | **Met** | PRE_TRIP / POST_TRIP |
| Defect notes + severity | **Met** | Critical flags → vehicle OOS |
| Photo upload on defects | **Roadmap** | Notes only |
| Full maintenance workflow | **Partial** | Vehicle status update |

---

## 15. Compliance

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| License expiry tracking | **Met** | Employee + cron scan |
| Expiration alerts (90/60/30/7) | **Partial** | Cron + notifications; not all tiers in UI |
| Medical cards / certifications | **Partial** | Certification model |

---

## 16. Mobile Application (Employee)

| FRD function | Status | Evidence / notes |
|--------------|--------|------------------|
| Dashboard (shift, hours, messages) | **Met** | Home tab |
| Schedule | **Met** | Shifts tab |
| Time clock | **Met** | Shift detail + timecard |
| Leave | **Met** | More → Leave |
| Open shifts | **Met** | Open tab |
| Chat + announcements | **Met** | Messages tab |
| Vehicle inspection | **Met** | More → Inspections |
| Tasks | **Roadmap** | — |
| Push notifications | **Partial** | Token registration + message push |

---

## 17. Reporting

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Workforce reports (attendance, OT, etc.) | **Partial** | `/dashboard/reports` — core ops metrics |
| Scheduling / labor cost reports | **Partial** | Dashboard stats; not full FRD set |
| GPS reports | **Roadmap** | — |
| Compliance reports | **Partial** | License alerts in reports |

---

## 18. Notification Engine

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Email | **Met** | SMTP (client configures) |
| Push | **Partial** | Expo; not FCM-native server |
| SMS | **Roadmap** | — |
| Shift / leave / compliance triggers | **Partial** | Crons + some in-app; not all push events |

---

## 19. Audit Logging

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Action trail | **Met** | `AuditLog` model |
| Tenant + global views | **Met** | Tenant audit + `/admin/audit` |
| Before/after values | **Partial** | Key events; not every field diff |
| IP / device metadata | **Partial** | Request meta on auth events |

---

## 20. Dashboard

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Admin widgets (on duty, late, open shifts) | **Partial** | Live stats API; some placeholders |
| Supervisor widgets | **Partial** | Role-based dashboard |
| Labor cost today | **Roadmap** | — |

---

## 21. API Requirements

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| REST per module | **Met** | Employees, shifts, attendance, etc. |
| Webhooks | **Met** | Settings → Webhooks; employee/shift/punch/leave events |
| Mobile bearer auth | **Met** | JWT + `x-tenant-id` |

---

## 22. Multi-Tenant SaaS

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Multiple companies | **Met** | Tenant provisioning |
| Tenant isolation | **Met** | `tenant_id` on all operational models |
| Company settings | **Met** | Geofence, clock rules |
| Branding per tenant | **Partial** | JSON branding field; limited UI |

---

## 23. Non-Functional Requirements

| FRD requirement | Status | Evidence / notes |
|-----------------|--------|------------------|
| Cloud hosting | **Met** | Vercel / Docker / VPS docs |
| 99.9% availability | **N/A** | Client SLA / hosting choice |
| &lt;2s API response | **N/A** | Depends on deployment |
| SOC2 / GDPR certification | **N/A** | Posture: encryption in transit, audit; not certified |
| 100k employees scale | **N/A** | Architecture supports; load test client responsibility |
| Redis cache | **Partial** | Optional `REDIS_URL`; not required |
| S3 document storage | **Roadmap** | — |

---

## v1 Sign-Off Checklist (client)

- [ ] Pilot tenant provisioned (no seed data)
- [ ] Company admin + ≥1 employee activated
- [ ] End-to-end: shift → mobile clock-in → timesheet → payroll CSV
- [ ] Mobile production build (EAS) tested on physical device
- [ ] SMTP live for invite emails
- [ ] Client accepts **Partial** and **Roadmap** rows above

**Accepted by:** ______________________ **Date:** __________

**Notes / Phase 3 scope (SSO, live GPS, tasks, billing):** ______________________

---

## Related documents

- [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md) — v1 deliverable summary
- [CLIENT_HANDOFF.md](./CLIENT_HANDOFF.md) — deployment
- [MOBILE_RELEASE.md](./MOBILE_RELEASE.md) — EAS + store submission
- [SSO_ROADMAP.md](./SSO_ROADMAP.md) — Google / Microsoft (optional)
