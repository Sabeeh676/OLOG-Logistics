import { AMAZON_IMPORT_CATALOG } from "@/lib/ops-settings/amazon-import-catalog";
import { createDriveIqCompanyEnabledSyncJobs } from "@/lib/ops-settings/driveiq-daily-sync-preset";

/** Catalog ids from Settings → Company → Daily sync (Chrome plugin jobs). */
export const PLUGIN_SYNC_JOB_IDS = AMAZON_IMPORT_CATALOG.flatMap((group) =>
  group.items.map((item) => item.id)
);

export function createDefaultEnabledSyncJobs(): Record<string, boolean> {
  return createDriveIqCompanyEnabledSyncJobs(PLUGIN_SYNC_JOB_IDS);
}

export function mergeEnabledSyncJobs(
  base: Record<string, boolean>,
  patch: Record<string, unknown> | undefined
): Record<string, boolean> {
  const next = { ...base };
  if (!patch || typeof patch !== "object") return next;
  for (const id of PLUGIN_SYNC_JOB_IDS) {
    const value = patch[id];
    if (typeof value === "boolean") next[id] = value;
  }
  return next;
}

export function isSyncJobEnabled(
  enabledJobs: Record<string, boolean>,
  jobId: string
): boolean {
  if (!(jobId in enabledJobs)) return true;
  return Boolean(enabledJobs[jobId]);
}