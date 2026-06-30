import Constants from "expo-constants";

type ExpoExtra = {
  apiUrl?: string;
  isProduction?: boolean;
};

const extra = Constants.expoConfig?.extra as ExpoExtra | undefined;

/** True when the mobile build targets production (no demo login shortcuts). */
export const IS_PRODUCTION =
  process.env.EXPO_PUBLIC_IS_PRODUCTION === "true" ||
  extra?.isProduction === true;
