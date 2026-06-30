import { Platform } from "react-native";
import * as SecureStore from "expo-secure-store";

const QUEUE_KEY = "olog-pending-punches";

export type QueuedPunchType =
  | "CLOCK_IN"
  | "CLOCK_OUT"
  | "BREAK_START"
  | "BREAK_END";

export type QueuedPunch = {
  id: string;
  type: QueuedPunchType;
  shiftId?: string;
  latitude?: number;
  longitude?: number;
  punchedAt: string;
  createdAt: string;
  attempts: number;
  lastError?: string;
};

async function readRaw(): Promise<string | null> {
  if (Platform.OS === "web") {
    return localStorage.getItem(QUEUE_KEY);
  }
  return SecureStore.getItemAsync(QUEUE_KEY);
}

async function writeRaw(value: string): Promise<void> {
  if (Platform.OS === "web") {
    localStorage.setItem(QUEUE_KEY, value);
    return;
  }
  await SecureStore.setItemAsync(QUEUE_KEY, value);
}

export async function loadPunchQueue(): Promise<QueuedPunch[]> {
  const raw = await readRaw();
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as QueuedPunch[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function savePunchQueue(queue: QueuedPunch[]): Promise<void> {
  await writeRaw(JSON.stringify(queue));
}

export async function enqueuePunch(
  punch: Omit<QueuedPunch, "createdAt" | "attempts">
): Promise<QueuedPunch> {
  const queue = await loadPunchQueue();
  const entry: QueuedPunch = {
    ...punch,
    createdAt: new Date().toISOString(),
    attempts: 0,
  };
  queue.push(entry);
  await savePunchQueue(queue);
  return entry;
}

export async function removeQueuedPunch(id: string): Promise<void> {
  const queue = await loadPunchQueue();
  await savePunchQueue(queue.filter((item) => item.id !== id));
}

export async function updateQueuedPunch(
  id: string,
  patch: Partial<QueuedPunch>
): Promise<void> {
  const queue = await loadPunchQueue();
  await savePunchQueue(
    queue.map((item) => (item.id === id ? { ...item, ...patch } : item))
  );
}

export async function getPendingPunchCount(): Promise<number> {
  const queue = await loadPunchQueue();
  return queue.length;
}

function createRequestId(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }

  // Fallback must stay UUID-shaped — the API rejects non-UUID clientRequestId values.
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (char) => {
    const random = Math.floor(Math.random() * 16);
    const value = char === "x" ? random : (random & 0x3) | 0x8;
    return value.toString(16);
  });
}

export function newQueuedPunchId(): string {
  return createRequestId();
}
