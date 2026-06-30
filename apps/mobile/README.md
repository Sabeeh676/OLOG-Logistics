# OLOG Field Mobile App (§16)

Expo React Native client for field employees: secure login, home dashboard, shifts, open-shift marketplace, messages, timecard, leave, vehicle inspections, and push notifications against the OLOG web API.

## Prerequisites

- Node.js 20+
- Expo Go on a physical device, or Android/iOS simulator
- OLOG backend running (`npm run dev:app` at repo root)
- Provisioned employee account (invite from company admin in production)

## Install & run

```bash
cd apps/mobile
npm install
npm start
```

Press `i` for iOS simulator, `a` for Android emulator, or scan the QR code with Expo Go.

## Production vs development

| Build | Configuration |
|-------|----------------|
| **Local dev** | Default — demo shortcuts allowed when `EXPO_PUBLIC_IS_PRODUCTION` is unset |
| **Production / pilot** | Set `EXPO_PUBLIC_IS_PRODUCTION=true` (or `expo.extra.isProduction: true` in `app.config.ts`) |

Store builds: see [docs/MOBILE_RELEASE.md](../../docs/MOBILE_RELEASE.md) and [assets/production/README.md](./assets/production/README.md).

## API URL configuration

The app must reach your Next.js server:

| Environment | `EXPO_PUBLIC_API_URL` |
|-------------|------------------------|
| iOS simulator | `http://localhost:3000` |
| Android emulator | `http://10.0.2.2:3000` |
| Physical device (dev) | `http://<your-lan-ip>:3000` |
| Production | `https://your-domain.com` |

```bash
# PowerShell — production pilot against live API
$env:EXPO_PUBLIC_IS_PRODUCTION="true"
$env:EXPO_PUBLIC_API_URL="https://app.yourdomain.com"
npm start
```

## Features (Phase 2)

Bottom tabs: **Home**, **Shifts**, **Open**, **Messages**, **More**.

| Area | APIs |
|------|------|
| **Login** | Email/password; **Google/Microsoft SSO** on iOS/Android (`expo-web-browser` + deep link) |
| **Home** | `GET /api/v1/mobile/home` — next shift, attendance, hours today, unread count |
| **Shifts** | `GET /api/v1/shifts/my-shifts`; GPS clock via attendance endpoints |
| **Open shifts** | `GET/POST /api/v1/shift-marketplace/open-shifts` |
| **Messages** | News feed with comments, group chat, location channels, read receipts (`/api/v1/communications/*`) |
| **More → Timecard** | `GET /api/v1/timesheets/my-activity`; break punches |
| **More → Availability** | `GET/POST/DELETE /api/v1/availability/me` — weekly or one-off unavailability |
| **More → Onboarding** | `GET /api/v1/hr/onboarding/me`, document upload, typed signature |
| **More → Leave** | `GET /api/v1/leave/balances`; `POST /api/v1/leave/requests/me` |
| **More → Inspections** | `GET/POST /api/v1/vehicle-inspections`; vehicles from `GET /api/v1/vehicles` |
| **Push** | Expo token registration via `POST /api/v1/mobile/push-tokens` (physical device + EAS project ID for production) |

Authenticated requests send:

- `Authorization: Bearer <token>`
- `x-tenant-id: <tenant-uuid>`

## Testing geofence errors

1. In the web dashboard, enable **Block out-of-bounds clock-in** under Settings.
2. Assign the driver a shift linked to a depot location.
3. Clock in from far away — the app shows the `OUT_OF_BOUNDS` 403 message.

## Local development accounts

For local web/mobile testing only, run `npm run db:seed` at the repo root (blocked when `IS_PRODUCTION=true` on the API). Demo driver: `driver@olog-demo.com` / `Olog@2026!`. See `.env.example` for development setup.
