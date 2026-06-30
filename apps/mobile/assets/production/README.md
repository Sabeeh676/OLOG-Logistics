# OLOG Field — Production Store Assets

Place final PNG artwork in the folders below before running `eas build` for TestFlight or Google Play. Expo reads paths from `app.config.ts` when the files exist.

## Folder layout

```
assets/production/
├── README.md                 (this file)
├── icon/
│   ├── icon-1024.png         ← App Store + Play Store master icon
│   ├── adaptive-foreground-1024.png  ← Android adaptive icon foreground
│   └── PLACEHOLDER.svg       ← Safe-area guide (not used in builds)
└── splash/
    ├── splash.png            ← Splash / loading screen
    └── PLACEHOLDER.svg       ← Layout guide (not used in builds)
```

## App icon (`icon/icon-1024.png`)

| Platform | Requirement |
|----------|-------------|
| **Apple App Store** | 1024×1024 px PNG, sRGB, no transparency, no rounded corners (iOS masks automatically) |
| **Google Play** | 512×512 px minimum for store listing; ship 1024×1024 for EAS `icon` |
| **Expo / EAS** | `icon` field in `app.config.ts` — 1024×1024 PNG |

Design notes:

- Keep logo and wordmark inside the center **~80%** safe zone (corners are cropped on Android adaptive icons).
- Use brand navy `#0f2744` and accent orange `#f97316` from the web app.

## Android adaptive icon (`icon/adaptive-foreground-1024.png`)

| Layer | Size | Notes |
|-------|------|--------|
| Foreground | 1024×1024 PNG | Logo on transparent background; key content in center 66% circle |
| Background | Solid color | Configured in `app.config.ts` as `#0f2744` |

Google Play Console also asks for a **512×512** hi-res icon in **Store presence → Main store listing** (export from the 1024 master).

## Splash screen (`splash/splash.png`)

| Setting | Value |
|---------|--------|
| Recommended size | **1284×2778** px (iPhone 14 Pro Max logical) or **1242×2436** minimum |
| Format | PNG, sRGB |
| Background | `#0f2744` (set in `app.config.ts` — image is centered with `resizeMode: "contain"`) |

Apple **does not** require a separate launch storyboard asset when using Expo splash. Google Play uses the same splash via the compiled APK/AAB.

## Versioning (configured in `app.config.ts`)

| Field | Production value |
|-------|------------------|
| `version` | `1.0.0` (user-facing semver) |
| iOS `buildNumber` | Increment per TestFlight upload (`IOS_BUILD_NUMBER` env) |
| Android `versionCode` | Integer increment per Play upload (`ANDROID_VERSION_CODE` env) |

## Bundle identifiers

| Platform | Default | Override env |
|----------|---------|--------------|
| iOS | `com.olog.field` | `IOS_BUNDLE_ID` |
| Android | `com.olog.field` | `ANDROID_PACKAGE` |

## Location permission copy (already in `app.config.ts`)

Store reviewers expect the in-app permission strings to match actual behavior:

- **Foreground GPS** — geofence validation at clock-in / clock-out.
- **Background GPS** — optional during an **active shift** only for on-site compliance; not used when clocked out.

Do not enable background tracking until your privacy policy and workforce policy document it.

## Pre-upload checklist

### Apple TestFlight

1. Add `icon/icon-1024.png` and `splash/splash.png`.
2. `eas build --platform ios --profile production`
3. App Store Connect → create app with bundle ID `com.olog.field`.
4. Upload build, complete **App Privacy** (location: used for workforce time tracking).
5. Add screenshots (6.7", 6.5", 5.5" iPhone sizes).

### Google Play Console

1. Same icon + adaptive foreground PNGs.
2. `eas build --platform android --profile production`
3. Create app → **Production** → upload AAB.
4. **Data safety** form: declare location collection for workforce attendance.
5. Feature graphic: **1024×500** PNG (store listing — not in this folder).
6. Phone screenshots: min 2, 16:9 or 9:16.

## Generating placeholders

Brand PNGs for EAS builds:

```bash
cd apps/mobile
npm run generate:assets
```

This renders `icon-1024.png`, `adaptive-foreground-1024.png`, and `splash.png` from `*-master.svg` sources. Edit the SVG masters (or drop final PNGs) before store submission.
