import { getOpsSettings, updateOpsSettings } from "@/lib/ops-settings/service";
import type {
  CoachingVideoLocale,
  CoachingVideoSlotRecord,
} from "@/lib/ops-settings/types";
import {
  readEmployeeDocumentFile,
  saveEmployeeDocumentFile,
} from "@/lib/storage/index";

const STORAGE_FOLDER = "__coaching_videos__";

function patchSlotFile(
  slot: CoachingVideoSlotRecord,
  locale: CoachingVideoLocale,
  file: { fileName: string; storagePath: string } | null
): CoachingVideoSlotRecord {
  if (locale === "en") {
    return {
      ...slot,
      enFileName: file?.fileName ?? null,
      enStoragePath: file?.storagePath ?? null,
    };
  }
  return {
    ...slot,
    esFileName: file?.fileName ?? null,
    esStoragePath: file?.storagePath ?? null,
  };
}

export async function uploadCoachingVideo(
  tenantId: string,
  slotId: string,
  locale: CoachingVideoLocale,
  dataUrl: string,
  preferredFileName: string
) {
  const saved = await saveEmployeeDocumentFile(
    tenantId,
    `${STORAGE_FOLDER}_${slotId}_${locale}`,
    dataUrl,
    preferredFileName
  );

  const ops = await getOpsSettings(tenantId);
  const slots = ops.performanceCoaching.coachingVideos.slots.map((row) =>
    row.id === slotId
      ? patchSlotFile(row, locale, {
          fileName: saved.fileName,
          storagePath: saved.storagePath,
        })
      : row
  );

  await updateOpsSettings(tenantId, {
    performanceCoaching: {
      ...ops.performanceCoaching,
      coachingVideos: {
        ...ops.performanceCoaching.coachingVideos,
        slots,
      },
    },
  });

  return saved;
}

export async function getCoachingVideoFile(
  tenantId: string,
  slotId: string,
  locale: CoachingVideoLocale
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  const ops = await getOpsSettings(tenantId);
  const slot = ops.performanceCoaching.coachingVideos.slots.find((row) => row.id === slotId);
  if (!slot) return null;

  const path = locale === "en" ? slot.enStoragePath : slot.esStoragePath;
  const fileName = locale === "en" ? slot.enFileName : slot.esFileName;
  if (!path || !fileName) return null;

  const buffer = await readEmployeeDocumentFile(path);
  const lower = fileName.toLowerCase();
  const mimeType = lower.endsWith(".mp4")
    ? "video/mp4"
    : lower.endsWith(".webm")
      ? "video/webm"
      : lower.endsWith(".mov")
        ? "video/quicktime"
        : "application/octet-stream";

  return { buffer, mimeType, fileName };
}