# OLOG Driver — iOS & Android Release Guide

Build and publish the driver mobile app to **Google Play** and **Apple App Store** using Expo Application Services (EAS).

---

## Overview

| Item | Value |
|------|-------|
| Framework | Expo SDK 52 / React Native |
| Config | `app.config.ts` |
| Build service | [Expo EAS Build](https://docs.expo.dev/build/introduction/) |
| Production API | Set `EXPO_PUBLIC_API_URL` to your deployed web URL |

Native iOS and Android apps do **not** require CORS configuration — they call the REST API directly.

---

## One-time setup

### 1. Install tools

```bash
npm install -g eas-cli
cd apps/mobile
npm install
```

### 2. Expo account

```bash
eas login
eas init
```

This creates/links an EAS project and writes `EAS_PROJECT_ID` to your Expo dashboard.

### 3. Configure production API URL

In [expo.dev](https://expo.dev) → your project → **Secrets**, add:

| Secret | Example |
|--------|---------|
| `EXPO_PUBLIC_API_URL` | `https://app.yourdomain.com` |
| `EXPO_PUBLIC_IS_PRODUCTION` | `true` |

Or set in `eas.json` under `build.production.env` (already `true` for production profile).

### 4. Bundle identifiers

Before store submission, change defaults in EAS env or `app.config.ts`:

- iOS: `com.yourcompany.ologfield`
- Android: `com.yourcompany.ologfield`

Register these in Apple Developer Portal and Google Play Console.

### 5. Generate store assets (icons + splash)

Brand PNGs ship from SVG masters. Regenerate after design changes:

```bash
cd apps/mobile
npm install
npm run generate:assets
```

Outputs:

- `assets/production/icon/icon-1024.png`
- `assets/production/icon/adaptive-foreground-1024.png`
- `assets/production/splash/splash.png`

Replace `*-master.svg` files with final designer artwork before client handoff if needed.

---

## Build commands

### Internal testing

```bash
# Android APK (easy sideload / internal track)
npm run build:preview:android

# iOS — internal distribution (registered devices or TestFlight)
npm run build:preview:ios
```

### Store production

```bash
npm run build:production:android   # AAB for Play Store
npm run build:production:ios       # IPA for App Store Connect
```

Monitor builds at `https://expo.dev/accounts/<account>/projects/olog-driver/builds`

---

## Store submission

### Google Play

1. Create app in Play Console
2. Create service account + JSON key → save as `google-play-service-account.json` (gitignored)
3. Update `eas.json` → `submit.production.android`
4. Run: `eas submit --platform android --profile production`

### Apple App Store

1. Enroll in Apple Developer Program
2. Create App Store Connect app record
3. Update `eas.json` → `submit.production.ios` with Apple ID and ASC App ID
4. Run: `eas submit --platform ios --profile production`

---

## App Store requirements checklist

- [ ] Privacy policy URL (host on your website)
- [ ] Location permission justification (already in `Info.plist` via config)
- [ ] App icons — run `npm run generate:assets` in `apps/mobile` (or replace PNGs manually)
- [ ] Screenshots for each device class
- [ ] Production API URL tested end-to-end
- [ ] `EXPO_PUBLIC_IS_PRODUCTION=true` (no demo login in release builds)

---

## Testing before release

1. Deploy web API to production (see [CLIENT_HANDOFF.md](./CLIENT_HANDOFF.md))
2. Provision a tenant and driver account via web admin
3. Build preview APK/IPA
4. Install on physical device (GPS required for clock-in)
5. Verify: login → My Shifts → clock in at depot geofence

---

## Troubleshooting

| Issue | Fix |
|-------|-----|
| Cannot reach API | Confirm `EXPO_PUBLIC_API_URL` has no trailing slash; API is HTTPS |
| Login 401 | Driver must be provisioned + activated via web invite |
| Login 403 | OLOG Connect is **field employees only** (`EMPLOYEE` role). Admins use the web portal. |
| Geofence 403 | Assign shift with depot location; enable location permission |
| Build fails on icons | Add `assets/icon.png` or remove icon key from config temporarily |
