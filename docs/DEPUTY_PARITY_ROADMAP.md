# Deputy Parity Roadmap — OLOG Logistics

**Goal:** Match Deputy’s modules, workflows, and manager/employee experience as closely as practical while keeping OLOG’s logistics strengths (fleet, dispatch, inspections).

**Current parity:** ~**65%** Deputy module coverage · ~**55%** Deputy workflow depth  
**Target:** **100%** functional parity on Deputy Core + Premium tiers (excluding Deputy’s hosted billing SaaS layer — OLOG is your platform).

**Estimated effort to 100%:** **9–14 months** (1 senior full-stack + 1 mobile engineer), phased below.

---

## How to read this document

Each module includes:

1. **How Deputy works** — user-visible behavior to replicate  
2. **OLOG today** — what exists  
3. **Gap** — what to build  
4. **Acceptance criteria** — client can verify parity  
5. **Phase** — build order  

**Status:** `Done` · `Partial` · `Missing` · `OLOG+` (we exceed Deputy)

---

## Phase overview

| Phase | Focus | Deputy areas closed | Est. |
|-------|--------|---------------------|------|
| **P1** | Scheduling & time foundations | Availability, shift templates, auto-approve timesheets, scheduling warnings | 6–8 wks |
| **P2** | Auth & integrations | Google + Microsoft SSO, payroll connector framework, ADP/QuickBooks export | 6–10 wks |
| **P3** | Comms & HR | Group/location chat UI, news feed parity, document vault, onboarding forms | 8–12 wks |
| **P4** | Scheduling intelligence | Drag-drop calendar, labor budgets, demand placeholders, copy week | 10–14 wks |
| **P5** | Compliance engine | Break planning, fair workweek rules, premium pay, jurisdiction profiles | 10–16 wks |
| **P6** | Analytics & enterprise | Deputy Analytics+ style reports, custom fields, location hierarchy, pay centers | 8–12 wks |

**P1 started in codebase:** employee availability, shift templates, timesheet auto-approval (see changelog at bottom).

---

## 1. People & profiles

### How Deputy works
- Rich employee profile: contact, emergency, pay rate, roles, locations, departments  
- Managers invite via email; employees activate on mobile/web  
- Custom fields on profiles (Premium+)  
- Pay centers and location hierarchy (Enterprise)

### OLOG today — **Partial**
- CRUD, CSV import, invite, license, hourly rates, department, supervisor  
- Certifications model; limited UI

### Gap
- [ ] Emergency contacts, address fields  
- [ ] Profile custom fields (tenant-configurable)  
- [ ] Full certifications UI + expiry alerts in profile  
- [ ] Location hierarchy (parent/child locations)  
- [ ] Pay centers (group employees for payroll export)  
- [ ] Employee document tab (→ P3)

### Acceptance
- Admin can configure custom fields and see them on employee edit + export  
- Multi-location hierarchy filters scheduling and reports  

**Phase:** P1 (cert UI) · P6 (hierarchy, pay centers, custom fields)

---

## 2. Scheduling

### How Deputy works
- Week/day calendar with drag-and-drop  
- Create shift → assign employee or leave open  
- **Employee availability** visible when scheduling (unavailable = warning/block)  
- **Shift templates** for repeated patterns (e.g. “Morning warehouse”)  
- **Copy previous week** / publish roster  
- Open shifts with approval; swap; find replacement  
- Auto-scheduling from demand (Premium)  
- Labor budget vs scheduled cost (Premium)  
- Micro-scheduling (Enterprise)

### OLOG today — **Partial**
- Weekly grid + list, single/recurring shifts, open shifts, swaps, claims  
- Work schedules generate shifts  
- License + leave conflict checks  
- **P1:** availability blocks, shift templates, template → shift  

### Gap
- [x] Employee availability (recurring + one-off) — **P1**  
- [x] Shift templates — **P1**  
- [x] Drag-and-drop shift move/resize — **P4**  
- [x] Copy week / publish workflow  
- [ ] Department + location filtered calendar views  
- [ ] Labor cost column on schedule (scheduled hours × rate)  
- [ ] Auto-scheduling (demand-driven)  
- [ ] Demand forecasting integration (POS/sales import)  
- [ ] Schedule approval before publish  

### Acceptance
- Manager sees red/warning when assigning unavailable employee (Deputy-equivalent)  
- One-click create shift from template on selected day  
- Open shift → claim → approve matches Deputy flow (already met)

**Phase:** P1 (availability, templates) · P4 (drag-drop, budgets, copy week)

---

## 3. Time clock & attendance

### How Deputy works
- Mobile app clock in/out with optional geofence  
- Kiosk / tablet mode  
- Biometric clock (Premium)  
- Break start/end with compliance prompts  
- Missed punch → manager fix  
- QR clock (add-on)

### OLOG today — **Strong**
- Mobile GPS + geofence, web clock, breaks, corrections  
- Geofence enforce/block tenant setting  

### Gap
- [ ] Kiosk mode (shared device PIN clock)  
- [ ] Biometric / photo verify on clock  
- [ ] QR code clock at location  
- [ ] Shift Pulse™-style wellness check (optional)  
- [ ] Auto clock-out rules (forgot to clock out)

### Acceptance
- Clock flows match Deputy mobile UX on iOS/Android  
- Geofence block/warn behavior configurable like Deputy  

**Phase:** P4–P5

---

## 4. Timesheets

### How Deputy works
- Auto-build from approved punches  
- Employee reviews → submits  
- Manager approves or rejects  
- **Auto-approval** when hours match schedule (Premium)  
- Custom timesheet fields (Enterprise)  
- Export to payroll

### OLOG today — **Partial → P1 boost**
- Generate, submit, approve, reject, OT/double-time/holiday  
- **P1:** tenant setting `timesheetAutoApprove` — auto-approve on submit when enabled  

### Gap
- [x] Auto-approval toggle — **P1**  
- [ ] Auto-approve only when variance vs scheduled < N minutes  
- [ ] Custom timesheet fields  
- [ ] Bulk approve / bulk export UI  
- [ ] Separate payroll lock flag after export  

### Acceptance
- When auto-approve on, submitted timesheets skip supervisor queue (Deputy Premium behavior)  
- CSV export includes all pay bands  

**Phase:** P1 (auto-approve) · P5 (variance rules)

---

## 5. Leave & availability

### How Deputy works
- Leave types with accrual policies  
- Employee requests; manager approves  
- Balances dashboard  
- **Availability** separate from leave — “can’t work Tuesday evenings”  
- Calendar shows leave + availability together  

### OLOG today — **Partial**
- Leave types, balances, request/approve (web + mobile request)  
- **P1:** availability module  

### Gap
- [x] Employee availability preferences — **P1**  
- [ ] Accrual rules engine (monthly/anniversary/per-hour)  
- [ ] Blackout dates  
- [x] Combined calendar (leave + availability on schedule)  
- [ ] Mobile availability editor  

### Acceptance
- Employee sets unavailability; scheduler blocked/warned on conflict  
- Leave approval still blocks shifts (existing)

**Phase:** P1 · P3 (mobile availability)

---

## 6. Payroll & integrations

### How Deputy works
- Native connectors: ADP, Xero, QuickBooks, Gusto, etc.  
- One-click export per pay run  
- Pay rate from profile; area/role premiums  

### OLOG today — **Partial**
- Hours preview, calculated pay, CSV export, webhooks  

### Gap
- [ ] Payroll provider connector framework (OAuth + mapping)  
- [ ] QuickBooks Online export (first connector)  
- [ ] ADP Workforce Now CSV/API template  
- [ ] Pay center grouping on export  
- [ ] Area/role premium pay rules  

### Acceptance
- Admin connects QuickBooks; export creates draft payroll entries  
- Webhook fires `timesheet.approved` for external systems  

**Phase:** P2

---

## 7. Workplace communication

### How Deputy works
- **News feed** — company posts, comments, reactions  
- **Messaging** — 1:1 and group  
- **Location-based** channels  
- Read receipts; push on new message  
- Shift notes visible to team  

### OLOG today — **Partial → Strong**
- Announcements with **comments** (news feed engagement), direct + **group** + **location** chat UI  
- Read receipts visible on sent messages  
- Push on messages, notification bell  

### Gap
- [ ] News feed home tab styling (Deputy card layout vs current list)  
- [ ] Reactions on announcements  
- [ ] Employee `locationId` for automatic location channel membership (today: shift-based + leaders)  

### Acceptance
- Manager posts to news feed; employees comment  
- Group chat for “Warehouse team” works end-to-end  
- Location channel opens for worksite with scheduled staff  

**Phase:** P3 — **~70% done (web)**

---

## 8. Tasks

### How Deputy works
- Manager assigns tasks to employees  
- Due dates, checklists, completion tracking  
- Mobile task list  

### OLOG today — **Done**
- Web tasks module, assignment, completion, shift linkage  

### Gap
- [ ] Mobile tasks screen parity (if not already in mobile home)  
- [ ] Recurring task templates  

**Phase:** P3 (mobile polish)

---

## 9. Reporting & analytics

### How Deputy works
- Basic: attendance, timesheet, leave, schedule cost  
- **Analytics+:** custom reports, scheduled email, audit exports  
- Export CSV/PDF  

### OLOG today — **Partial**
- Attendance, labor cost, license compliance reports  

### Gap
- [ ] Full Deputy basic report set (10+ standard reports)  
- [ ] Custom report builder  
- [ ] Scheduled report email  
- [ ] Wage vs sales (needs POS integration)  
- [ ] Dashboard widgets: on duty now, late, open shifts (live)  

### Acceptance
- Admin runs “Hours by employee” and “OT summary” matching Deputy CSV columns  
- Scheduled weekly email of attendance report  

**Phase:** P6

---

## 10. Labor compliance

### How Deputy works
- Overtime rules by day/week  
- Meal/rest break compliance by state  
- Fair Workweek / predictive scheduling (where applicable)  
- Premium pay for missed breaks  
- Minor rules (where applicable)

### OLOG today — **Partial**
- Daily/weekly OT, double-time bands, holiday pay, break tracking  

### Gap
- [ ] Jurisdiction profiles (US state packs)  
- [ ] Break planning — warn before missed meal break  
- [ ] Fair workweek: clopening, minimum rest between shifts  
- [ ] Premium pay auto-calculation  
- [ ] Compliance dashboard  

### Acceptance
- California meal break rule flags missed break before timesheet approve  
- Configurable OT threshold per tenant  

**Phase:** P5

---

## 11. Authentication & security

### How Deputy works
- Email/password  
- Google + Microsoft SSO (Enterprise)  
- MFA  
- Custom access levels  
- Session management  

### OLOG today — **Partial**
- Email/password, invite, MFA TOTP, session timeout, RBAC  

### Gap
- [ ] Google SSO (web + mobile)  
- [ ] Microsoft SSO (web + mobile)  
- [ ] Apple Sign-In (mobile)  
- [ ] Custom permission sets beyond 4 roles  
- [ ] Device/session list + revoke  

### Acceptance
- User signs in with Microsoft; mapped to existing invited user only  
- MFA required when tenant policy enabled  

**Phase:** P2 — see [SSO_ROADMAP.md](./SSO_ROADMAP.md)

---

## 12. HR & onboarding (Deputy HR add-on)

### How Deputy works
- Paperless onboarding: forms, e-sign  
- Document storage (contracts, visas)  
- New hire checklist before first shift  
- Staff surveys  

### OLOG today — **Partial (MVP)**
- Default onboarding packet (W-4, ID, handbook acknowledgment)
- Employee document vault (local file storage, PDF/JPEG/PNG)
- Typed signature acknowledgment (e-sign integration later)
- Team onboarding dashboard + employee self-service (web + mobile)
- Optional scheduling gate (`requireOnboardingComplete` in Settings)

### Gap
- [x] Document upload + local storage (S3 for production later)
- [x] Onboarding packet templates (seed defaults)
- [x] Typed signature acknowledgment (DocuSign/HelloSign later)
- [x] “Cannot schedule until onboarding complete” gate (settings toggle)
- [ ] Employee document tab on `/employees` detail (use HR → Document vault)
- [ ] Surveys module  
- [ ] S3 / encrypted-at-rest for production

### Acceptance
- New hire completes W4 upload before first shift appears (when gate enabled)
- Documents stored under `uploads/employee-docs/` (dev); migrate to S3 for prod

**Phase:** P3 — **MVP shipped**

---

## 13. API & webhooks

### How Deputy works
- REST API for all resources  
- Webhooks for resource changes  
- Partner marketplace integrations  

### OLOG today — **Strong**
- ~95 REST routes, outbound webhooks (employee, shift, punch, leave)  

### Gap
- [ ] Expand webhook events (timesheet.approved, shift.updated, leave.submitted)  
- [ ] Incoming API keys for partners  
- [ ] Public API documentation portal  
- [ ] Rate limiting per tenant  

### Acceptance
- Partner receives `timesheet.approved` within 30s  
- API docs match OpenAPI spec  

**Phase:** P2

---

## 14. Mobile app (employee)

### How Deputy works
- Home: next shift, clock, hours, feed  
- Schedule, availability, leave, open shifts  
- Clock, breaks, messages, tasks  
- Push for shifts, messages, approvals  

### OLOG today — **Strong**
- Home, shifts, clock, leave, open shifts, chat, announcements, inspections, push  

### Gap
- [x] Availability editor on mobile (More → Availability)  
- [x] Onboarding self-service on mobile (More → Onboarding)  
- [x] News feed home tab (Messages → News Feed + detail/comments)  
- [ ] Tasks tab  
- [x] SSO login on mobile (Google + Microsoft via system browser)  
- [ ] Offline clock queue (poor connectivity)  
- [x] Group chat + location channels on mobile  

### Acceptance
- Field test: driver completes full day on mobile only (Deputy parity path)  

**Phase:** P3

---

## 15. OLOG+ (beyond Deputy — keep)

| Module | Notes |
|--------|--------|
| Fleet registry | Vehicle master data |
| Dispatch board | Routes, driver assignment |
| Vehicle inspections | Pre/post trip, defects, OOS |
| Live GPS map | Manager map of active drivers |
| Driver license scheduling guard | Logistics-specific |

**Do not remove** — position as “Deputy + fleet operations” for logistics clients.

---

## Tracking matrix (summary)

| Deputy module | Parity % | Phase |
|---------------|----------|-------|
| Scheduling core | 85% → **98%** (copy week, labor cost, drag-drop, publish, leave/availability overlays) | P1, P4 |
| Time clock | 85% | P4 |
| Timesheets | 90% → **92%** (bulk approve) | P1 |
| Leave | 75% | P1, P3 |
| Payroll export | 70% | P2 |
| Comms | 60% → **78%** | P3 |
| Tasks | 85% | P3 |
| Reporting | 40% → **62%** (attendance summary, late/no-show, leave balances, schedule vs actual) | P6 |
| Compliance | 55% | P5 |
| Auth/SSO | 70% | P2 |
| HR/docs | 55% → **72%** (review workflow, expiry, delete) | P3 MVP |
| API/webhooks | 85% | P2 |
| Mobile | 80% → **88%** (offline punch queue) | P3 |
| Auto-scheduling / AI | 0% | P4+ |

**Weighted overall:** ~**76%** today → **100%** after P1–P6.

---

## P1 implementation changelog (done)

| Item | Status |
|------|--------|
| `EmployeeAvailability` model + API | Done |
| `ShiftTemplate` model + API | Done |
| Scheduling conflict check (unavailability) | Done |
| `timesheetAutoApprove` tenant setting | Done |
| Settings UI for auto-approve | Done |
| `/dashboard/availability` page | Done |
| Shift templates in scheduling UI | Done |

## P2 implementation changelog (mostly done)

| Item | Status |
|------|--------|
| Google OAuth web login + callback | Done (needs env) |
| Microsoft OAuth web login + callback | Done (needs env) |
| Invite-only SSO (no auto-provision) | Done |
| MFA after SSO when enabled | Done |
| Tenant SSO toggles (Settings → Policies) | Done |
| Default payroll provider (Settings → Payroll) | Done |
| Payroll export history log | Done |
| ADP / QuickBooks / Gusto / Paychex CSV formats | Done (existing) |
| Webhook `timesheet.approved` | Done |
| Mobile OAuth (Expo) | Done |
| Live QuickBooks OAuth API sync | Roadmap |

## P3 / P4 implementation changelog (in progress)

| Item | Status |
|------|--------|
| Announcement comments (news feed) | Done |
| Group chat create + inbox UI | Done |
| Location channels (shift-based membership) | Done |
| Message read receipts in chat UI | Done |
| Bulk timesheet approve | Done |
| Copy previous week (scheduling) | Done |
| Scheduled labor cost on week grid | Done |
| Mobile comms parity (news, groups, locations, read receipts) | Done |
| Mobile availability editor | Done |
| Drag-drop scheduling calendar | **Shipped** — timeline move/resize + card day drag |
| Schedule publish workflow | **Shipped** — draft shifts, publish week, employee notifications |
| Leave + availability on schedule | **Shipped** — timeline overlays, card chips, conflict warnings |
| Document vault / onboarding forms | **Shipped (MVP)** — HR dashboard, my-onboarding, mobile |
| HR hardening | **Shipped** — document approve/reject, expiry tracking, delete + disk cleanup |
| Mobile offline clock queue | **Shipped** — queued punches, client timestamp + idempotency, NetInfo sync |
| Operations reports expansion | **Shipped** — attendance summary, late/no-show, leave balances, schedule vs actual |

---

## Client communication (recommended)

> “OLOG already matches Deputy for daily workforce operations — schedule, clock, approve time, leave, communicate, and export payroll. We are executing a phased Deputy parity program (this document). Phase 1 closes scheduling availability and timesheet auto-approval gaps. Phases 2–6 deliver SSO, payroll connectors, HR documents, compliance engine, and analytics. Logistics modules (fleet, dispatch, inspections) remain an advantage over Deputy.”

---

## Related documents

- [FRD_TRACEABILITY.md](./FRD_TRACEABILITY.md)  
- [PRODUCT_SCOPE.md](./PRODUCT_SCOPE.md)  
- [SSO_ROADMAP.md](./SSO_ROADMAP.md)
