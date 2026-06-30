import {
  loadPunchQueue,
  updateQueuedPunch,
  type QueuedPunch,
} from "@/attendance/punch-queue";
import { submitQueuedPunch } from "@/attendance/submit-punch";
import { ApiRequestError } from "@/api/client";

export type FlushQueueResult = {
  synced: number;
  failed: number;
  remaining: number;
};

function isPermanentSyncError(error: unknown): boolean {
  if (error instanceof ApiRequestError) {
    if (error.code === "OUT_OF_BOUNDS") return true;
    if (error.status >= 400 && error.status < 500 && error.status !== 408) {
      return true;
    }
  }
  return false;
}

export async function flushPunchQueue(
  token: string,
  tenantId: string
): Promise<FlushQueueResult> {
  const queue = await loadPunchQueue();
  if (queue.length === 0) {
    return { synced: 0, failed: 0, remaining: 0 };
  }

  let synced = 0;
  let failed = 0;

  for (const punch of queue) {
    try {
      await submitQueuedPunch(punch, token, tenantId);
      synced += 1;
    } catch (error) {
      failed += 1;
      const message =
        error instanceof Error ? error.message : "Sync failed.";

      if (isPermanentSyncError(error)) {
        await updateQueuedPunch(punch.id, {
          attempts: punch.attempts + 1,
          lastError: message,
        });
        continue;
      }

      await updateQueuedPunch(punch.id, {
        attempts: punch.attempts + 1,
        lastError: message,
      });
      break;
    }
  }

  const remaining = (await loadPunchQueue()).length;
  return { synced, failed, remaining };
}

export async function listQueuedPunches(): Promise<QueuedPunch[]> {
  return loadPunchQueue();
}
