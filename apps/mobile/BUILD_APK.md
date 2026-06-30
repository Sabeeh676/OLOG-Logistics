# Build an Android APK (OLOG Connect)

The mobile app uses **Expo EAS Build** to produce a installable `.apk` (preview profile). You need a free [Expo](https://expo.dev) account — no Android Studio required on your PC.

## One-time setup (~5 minutes)

```powershell
cd apps\mobile
npm install
npx eas login
npx eas init
```

`eas init` links the app to your Expo account and sets `EAS_PROJECT_ID` in the Expo dashboard.

## Point the APK at your API

Edit `eas.json` → `build.pilot.env.EXPO_PUBLIC_API_URL` to the URL phones can reach:

| Scenario | `EXPO_PUBLIC_API_URL` |
|----------|------------------------|
| Phone on same Wi‑Fi as your PC (pilot dev) | `http://YOUR_PC_LAN_IP:3000` (e.g. `http://192.168.1.42:3000`) |
| Deployed server | `https://app.yourdomain.com` |

Find your LAN IP: `ipconfig` → IPv4 Address.

Make sure the backend is running and reachable (`npm run pilot:dev` at repo root).

## Build the APK

```powershell
cd apps\mobile
npm run build:apk:pilot
```

Or for a generic internal APK (set API URL in [Expo secrets](https://expo.dev) as `EXPO_PUBLIC_API_URL`):

```powershell
npm run build:apk
```

EAS builds in the cloud (~10–20 min). When finished, open the build page in the terminal output or [expo.dev](https://expo.dev) → your project → **Builds** → **Download** the `.apk`.

## Install on a phone

1. Copy the APK to the device (USB, email, or direct download on the phone).
2. Enable **Install unknown apps** for your browser/files app (Android settings).
3. Open the APK and install.
4. Grant **location** permission (required for clock-in geofence).

## Test login

Use a provisioned **employee / driver** account (`EMPLOYEE` role). Company administrators and supervisors must use the web portal — OLOG Connect blocks non-field roles at login.

## Troubleshooting

| Issue | Fix |
|-------|-----|
| `Not logged in` | Run `npx eas login` |
| `EAS_PROJECT_ID` missing | Run `npx eas init` |
| `Network request failed` on login | Not wrong password — phone can't reach the API. Run `npm run pilot:dev` (binds `0.0.0.0:3000`), phone on same Wi‑Fi, correct LAN IP in `eas.json`, allow Windows Firewall on port 3000. Rebuild APK after changing API URL (needs `usesCleartextTraffic` for `http://`). |
| App can't reach API | Use LAN IP, not `localhost`; phone must be on same network |
| Build fails on icons | Run `npm run generate:assets` |

For Play Store release (AAB, not APK): `npm run build:production:android` — see [docs/MOBILE_RELEASE.md](../../docs/MOBILE_RELEASE.md).
