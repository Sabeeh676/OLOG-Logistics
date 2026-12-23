import { getOpsSettings, updateOpsSettings } from "@/lib/ops-settings/service";
import type { DashboardStationConfig } from "@/lib/ops-settings/types";
import {
  readEmployeeDocumentFile,
  saveEmployeeDocumentFile,
} from "@/lib/storage/index";

const RATE_CARD_FOLDER = "__dashboard_rate_cards__";

function stationFolder(stationCode: string): string {
  return `${RATE_CARD_FOLDER}_${stationCode}`;
}

function defaultStationConfig(): DashboardStationConfig {
  return {
    brandedBonusEnabled: false,
    rateCardNote: null,
    rateCardConfirmed: false,
    rateCardFileName: null,
    rateCardStoragePath: null,
  };
}

export async function uploadStationRateCardPdf(
  tenantId: string,
  stationCode: string,
  dataUrl: string,
  preferredFileName: string
) {
  const saved = await saveEmployeeDocumentFile(
    tenantId,
    stationFolder(stationCode),
    dataUrl,
    preferredFileName.replace(/\.pdf$/i, "")
  );

  const ops = await getOpsSettings(tenantId);
  const existing = ops.dashboard.stations[stationCode] ?? defaultStationConfig();

  await updateOpsSettings(tenantId, {
    dashboard: {
      ...ops.dashboard,
      stations: {
        ...ops.dashboard.stations,
        [stationCode]: {
          ...existing,
          rateCardFileName: saved.fileName,
          rateCardStoragePath: saved.storagePath,
          rateCardConfirmed: false,
          rateCardNote: null,
        },
      },
    },
  });

  return saved;
}

export async function getStationRateCardFile(
  tenantId: string,
  stationCode: string
): Promise<{ buffer: Buffer; mimeType: string; fileName: string } | null> {
  const ops = await getOpsSettings(tenantId);
  const station = ops.dashboard.stations[stationCode];
  if (!station?.rateCardStoragePath || !station.rateCardFileName) {
    return null;
  }

  const buffer = await readEmployeeDocumentFile(station.rateCardStoragePath);

  return {
    buffer,
    mimeType: "application/pdf",
    fileName: station.rateCardFileName,
  };
}