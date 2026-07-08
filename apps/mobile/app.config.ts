import type { ConfigContext, ExpoConfig } from "expo/config";
import { existsSync } from "fs";
import { join } from "path";

const PRODUCTION_ASSETS = join(__dirname, "assets", "production");
const ICON_PATH = join(PRODUCTION_ASSETS, "icon", "icon-1024.png");
const SPLASH_PATH = join(PRODUCTION_ASSETS, "splash", "splash.png");
const ADAPTIVE_FOREGROUND = join(
  PRODUCTION_ASSETS,
  "icon",
  "adaptive-foreground-1024.png"
);

const APP_NAME = "OLOG Connect";

const LOCATION_WHEN_IN_USE =
  `${APP_NAME} uses your location while the app is open to verify depot geofence compliance when you clock in or out of a shift.`;
const LOCATION_ALWAYS =
  `${APP_NAME} may access location in the background during an active shift so supervisors can confirm you remain on-site for timecard and safety compliance. Location is not tracked when you are clocked out.`;

export default ({ config }: ConfigContext): ExpoConfig => {
  const isProduction = process.env.EXPO_PUBLIC_IS_PRODUCTION === "true";
  const apiUrl = process.env.EXPO_PUBLIC_API_URL ?? "http://localhost:3000";
  const allowCleartextHttp = apiUrl.startsWith("http://");
  const version = "1.0.11";

  const splashImage = existsSync(SPLASH_PATH)
    ? "./assets/production/splash/splash.png"
    : undefined;

  const icon = existsSync(ICON_PATH)
    ? "./assets/production/icon/icon-1024.png"
    : undefined;

  const adaptiveForeground = existsSync(ADAPTIVE_FOREGROUND)
    ? "./assets/production/icon/adaptive-foreground-1024.png"
    : undefined;

  const plugins: ExpoConfig["plugins"] = [
    "expo-asset",
    "expo-secure-store",
  ];

  if (allowCleartextHttp) {
    plugins.push([
      "expo-build-properties",
      {
        android: {
          usesCleartextTraffic: true,
        },
      },
    ]);
  }

  plugins.push(
    [
      "expo-camera",
      {
        cameraPermission:
          "Allow camera access to scan vehicle QR codes and VIN barcodes during inspections.",
      },
    ],
    [
      "expo-notifications",
      {
        color: "#ff6b00",
        ...(adaptiveForeground ? { icon: adaptiveForeground } : {}),
      },
    ],
    [
      "expo-location",
      {
        locationAlwaysAndWhenInUsePermission: LOCATION_ALWAYS,
        locationWhenInUsePermission: LOCATION_WHEN_IN_USE,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
      },
    ]
  );

  return {
    ...config,
    name: APP_NAME,
    slug: process.env.EXPO_SLUG ?? "olog-field",
    version,
    orientation: "portrait",
    userInterfaceStyle: "light",
    scheme: "olog-field",
    icon,
    splash: {
      image: splashImage,
      resizeMode: "contain",
      backgroundColor: "#0b1b3d",
    },
    ios: {
      supportsTablet: false,
      bundleIdentifier: process.env.IOS_BUNDLE_ID ?? "com.olog.field",
      buildNumber: process.env.IOS_BUILD_NUMBER ?? "1",
      infoPlist: {
        NSLocationWhenInUseUsageDescription: LOCATION_WHEN_IN_USE,
        NSLocationAlwaysAndWhenInUseUsageDescription: LOCATION_ALWAYS,
        NSCameraUsageDescription:
          "Camera access is used to scan vehicle QR codes and VIN barcodes during inspections.",
        UIBackgroundModes: ["location"],
      },
    },
    android: {
      package: process.env.ANDROID_PACKAGE ?? "com.olog.field",
      versionCode: Number(process.env.ANDROID_VERSION_CODE ?? "12"),
      // Pilot APK uses http://LAN_IP:3000 — Android blocks cleartext HTTP by default.
      ...(allowCleartextHttp ? { usesCleartextTraffic: true } : {}),
      permissions: [
        "ACCESS_COARSE_LOCATION",
        "ACCESS_FINE_LOCATION",
        "ACCESS_BACKGROUND_LOCATION",
        "FOREGROUND_SERVICE",
        "FOREGROUND_SERVICE_LOCATION",
        "CAMERA",
      ],
      adaptiveIcon: {
        foregroundImage: adaptiveForeground,
        backgroundColor: "#0b1b3d",
      },
    },
    extra: {
      apiUrl,
      isProduction,
      eas: {
        projectId:
          process.env.EAS_PROJECT_ID ?? "5d6873bc-795f-4c83-8b61-b0a5af1cc8ce",
      },
    },
    plugins,
  };
};
