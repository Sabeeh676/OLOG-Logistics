import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { SessionUser } from "@/types/api";

const TOKEN_KEY = "olog_mobile_token";
const TENANT_KEY = "olog_mobile_tenant_id";
const USER_KEY = "olog_mobile_user";

export type StoredSession = {
  token: string;
  tenantId: string;
  user: SessionUser;
};

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(key, value);
    return;
  }

  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(key);
  }

  return SecureStore.getItemAsync(key);
}

async function removeItem(key: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.removeItem(key);
    return;
  }

  await SecureStore.deleteItemAsync(key);
}

export async function saveSession(session: StoredSession): Promise<void> {
  await setItem(TOKEN_KEY, session.token);
  await setItem(TENANT_KEY, session.tenantId);
  await setItem(USER_KEY, JSON.stringify(session.user));
}

export async function loadSession(): Promise<StoredSession | null> {
  const token = await getItem(TOKEN_KEY);
  const tenantId = await getItem(TENANT_KEY);
  const userRaw = await getItem(USER_KEY);

  if (!token || !tenantId || !userRaw) {
    return null;
  }

  try {
    const user = JSON.parse(userRaw) as SessionUser;
    return { token, tenantId, user };
  } catch {
    return null;
  }
}

export async function clearSession(): Promise<void> {
  await removeItem(TOKEN_KEY);
  await removeItem(TENANT_KEY);
  await removeItem(USER_KEY);
}
