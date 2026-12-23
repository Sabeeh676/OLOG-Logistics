import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { isLikelyAmazonLogisticsUrl } from "@/lib/amazon-performance/parse";
import { importAmazonPerformanceSnapshot } from "@/lib/amazon-performance/service";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { readDvicWorkbook } from "@/lib/amazon-imports/dvic-workbook";
import {
  buildInvoiceReconSummary,
  type InvoiceReconBundleMeta,
  type InvoiceReconFileSlot,
  SLOT_LABELS,
} from "@/lib/amazon-imports/invoice-recon";
import {
  buildFleetInvoicesSummary,
  FLEET_INVOICE_SLOT_LABELS,
  type FleetInvoiceSlot,
  type FleetInvoicesBundleMeta,
} from "@/lib/amazon-imports/fleet-invoices";
import { encodeCaptureBlob } from "@/lib/amazon-imports/amazon-binary";
import {
  fleetEfrFromFleetPaymentFeed,
  feedsSnapshotSummary,
} from "@/lib/amazon-imports/feeds";
import {
  readAmazonPage,
  readReport,
  type AmazonImportItem,
  type AmazonImportKind,
} from "@/lib/amazon-imports/read";
import { withTenant } from "@/lib/tenant/context";

export type AmazonImportCaptureRecord = {
  id: string;
  kind: AmazonImportKind;
  label: string;
  summary: string;
  itemCount: number;
  items: AmazonImportItem[];
  sourceUrl: string;
  pageTitle: string | null;
  importedAt: string;
  importedByName: string | null;
};

export function asItemsFromUnknown(value: unknown): AmazonImportItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.label !== "string") return [];
    return [{
      label: row.label,
      detail: typeof row.detail === "string" ? row.detail : null,
      driver: typeof row.driver === "string" ? row.driver : null,
      date: typeof row.date === "string" ? row.date : null,
      fleetType: typeof row.fleetType === "string" ? row.fleetType : null,
      seconds: typeof row.seconds === "number" && Number.isFinite(row.seconds) ? row.seconds : null,
      van: typeof row.van === "string" && row.van.trim() ? row.van.trim() : null,
      plate: typeof row.plate === "string" && row.plate.trim() ? row.plate.trim() : null,
      make: typeof row.make === "string" && row.make.trim() ? row.make.trim() : null,
      model: typeof row.model === "string" && row.model.trim() ? row.model.trim() : null,
      year: typeof row.year === "string" && row.year.trim() ? row.year.trim() : null,
      status: typeof row.status === "string" && row.status.trim() ? row.status.trim() : null,
      ownership: typeof row.ownership === "string" && row.ownership.trim() ? row.ownership.trim() : null,
      registration:
        typeof row.registration === "string" && row.registration.trim() ? row.registration.trim() : null,
      mealGapMinutes:
        typeof row.mealGapMinutes === "number" && Number.isFinite(row.mealGapMinutes)
          ? row.mealGapMinutes
          : null,
      amazonMealMinutes:
        typeof row.amazonMealMinutes === "number" && Number.isFinite(row.amazonMealMinutes)
          ? row.amazonMealMinutes
          : null,
      safetyStanding: typeof row.safetyStanding === "string" ? row.safetyStanding : null,
      qualityStanding: typeof row.qualityStanding === "string" ? row.qualityStanding : null,
    }];
  });
}

function serialize(row: {
  id: string;
  kind: string;
  summary: string;
  itemCount: number;
  items: Prisma.JsonValue;
  sourceUrl: string;
  pageTitle: string | null;
  createdAt: Date;
  importedBy: { email: string; employee: { firstName: string; lastName: string } | null } | null;
}): AmazonImportCaptureRecord {
  const importer = row.importedBy;
  const importedByName = importer?.employee
    ? `${importer.employee.firstName} ${importer.employee.lastName}`.trim()
    : importer?.email ?? null;

  return {
    id: row.id,
    kind: row.kind as AmazonImportKind,
    label: row.kind,
    summary: row.summary,
    itemCount: row.itemCount,
    items: asItemsFromUnknown(row.items),
    sourceUrl: row.sourceUrl,
    pageTitle: row.pageTitle,
    importedAt: row.createdAt.toISOString(),
    importedByName,
  };
}

const includeImporter = {
  importedBy: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

export async function importAmazonPage(input: {
  tenantId: string;
  importedByUserId: string;
  sourceUrl: string;
  pageTitle?: string | null;
  rawText: string;
}): Promise<AmazonImportCaptureRecord> {
  if (!isLikelyAmazonLogisticsUrl(input.sourceUrl)) {
    throw new ApiError(400, "This import only accepts pages from logistics.amazon.com.");
  }

  const read = readAmazonPage(input);
  if (!read) {
    throw new ApiError(
      400,
      "Open an Amazon station page, then import again."
    );
  }

  if (read.kind === "performance") {
    await importAmazonPerformanceSnapshot({
      tenantId: input.tenantId,
      importedByUserId: input.importedByUserId,
      sourceUrl: input.sourceUrl,
      pageTitle: input.pageTitle,
      rawText: input.rawText,
    });
  }

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: read.kind,
      sourceUrl: input.sourceUrl,
      pageTitle: input.pageTitle ?? null,
      summary: read.summary,
      itemCount: read.items.length,
      items: read.items as unknown as Prisma.InputJsonValue,
      rawText: input.rawText.slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: read.kind,
    label: read.label,
  };
}

const FEED_LABELS: Record<string, string> = {
  capacity_plan: "Capacity plan",
  weekly_roster: "Weekly roster",
  safety_da_daily: "Daily safety",
  fleet_payment: "Fleet payment",
};

export async function importAmazonFeeds(input: {
  tenantId: string;
  importedByUserId: string;
  station: string;
  boardDate: string;
  feeds: Record<string, unknown>;
  errors?: Record<string, string>;
  skipped?: string[];
}): Promise<AmazonImportCaptureRecord> {
  const keys = Object.keys(input.feeds || {});
  if (!keys.length) {
    throw new ApiError(400, "No Amazon feed data was included.");
  }

  const payload = {
    station: input.station,
    date: input.boardDate,
    feeds: input.feeds,
    errors: input.errors || {},
    skipped: input.skipped || [],
  };
  const payloadText = JSON.stringify(payload);
  const detailSummary = feedsSnapshotSummary(payloadText);
  const summary =
    detailSummary ??
    `Saved ${keys.length} Amazon data feed${keys.length === 1 ? "" : "s"} for ${input.station} (${input.boardDate}).`;

  const items: AmazonImportItem[] = keys.map((key) => ({
    label: FEED_LABELS[key] || key,
    detail: input.errors?.[key] || null,
  }));

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "feeds",
      sourceUrl: "https://logistics.amazon.com/scheduling/home/api/v2/route-plan",
      pageTitle: `Amazon feeds (${input.station})`,
      summary,
      itemCount: keys.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: payloadText.slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  const efrWeek = input.feeds.fleet_payment
    ? fleetEfrFromFleetPaymentFeed(input.feeds.fleet_payment)
    : null;
  if (efrWeek) {
    await importFleetEfr({
      tenantId: input.tenantId,
      importedByUserId: input.importedByUserId,
      week: efrWeek,
    });
  }

  return {
    ...serialize(capture),
    kind: "feeds",
    label: `Amazon feeds (${input.station})`,
  };
}

export async function importDvicWorkbook(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  let parsed;
  try {
    parsed = await readDvicWorkbook(input.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read this DVIC file.";
    throw new ApiError(400, message);
  }

  const dvicRows = buildDvicTimeRows(parsed.items);
  const rushed = dvicRows.filter((row) => row.rushed).length;
  const pre = dvicRows.filter((row) => /pre/i.test(row.trip)).length;
  const post = dvicRows.filter((row) => /post/i.test(row.trip)).length;
  const withVan = dvicRows.filter((row) => row.van).length;
  const count = parsed.items.length;
  const pageTitle = input.fileName.replace(/[\\/]/g, " ").trim().slice(0, 180) || "DVIC spreadsheet";
  const summary = `Uploaded ${count} inspection time${count === 1 ? "" : "s"}. ${pre} pre-trip, ${post} post-trip, ${withVan} tied to a van. ${rushed} rushed.`;

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "dvic",
      sourceUrl: "https://logistics.amazon.com/reports/dvic",
      pageTitle,
      summary,
      itemCount: count,
      items: parsed.items as unknown as Prisma.InputJsonValue,
      rawText: null,
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "dvic",
    label: "DVIC",
  };
}

export async function importDvicTimes(input: {
  tenantId: string;
  importedByUserId: string;
  items: AmazonImportItem[];
}): Promise<AmazonImportCaptureRecord> {
  const items = input.items.slice(0, 2000);
  const dvicRows = buildDvicTimeRows(items);
  const rushed = dvicRows.filter((row) => row.rushed).length;
  const pre = dvicRows.filter((row) => /pre/i.test(row.trip)).length;
  const post = dvicRows.filter((row) => /post/i.test(row.trip)).length;
  const withVan = dvicRows.filter((row) => row.van).length;
  const summary = `Saved ${items.length} inspection time${items.length === 1 ? "" : "s"} from each van. ${pre} pre-trip, ${post} post-trip, ${withVan} tied to a van. ${rushed} rushed.`;

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "dvic",
      sourceUrl: "https://logistics.amazon.com/fleet-management/#vehicles",
      pageTitle: "DVIC by van",
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: null,
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "dvic",
    label: "DVIC",
  };
}

export async function importFleetRoster(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  const { readFleetRosterFile } = await import("@/lib/amazon-imports/fleet-workbook");
  let items;
  try {
    items = await readFleetRosterFile(input.fileName, input.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the van roster.";
    throw new ApiError(400, message);
  }

  const summary = `Saved ${items.length} van${items.length === 1 ? "" : "s"} from the Amazon roster.`;
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "fleet",
      sourceUrl: "https://logistics.amazon.com/fleet-management/#vehicles",
      pageTitle: "Van roster",
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: null,
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "fleet",
    label: "Vans",
  };
}

export type FleetEfrWeek = {
  weekStart: string;
  weekNo: number;
  efr: number | null;
  base: number | null;
  allowance: number | null;
  supplemental: number | null;
  weeklyMaxBranded: number | null;
  plannedVehicles: number | null;
  operableBranded: number | null;
  maxWeeklyRoutes: number | null;
  eligibleForEfr: number | null;
  efrReported: number | null;
};

function wholeCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100000
    ? value
    : null;
}

export function readFleetEfr(value: unknown): FleetEfrWeek | null {
  if (!value || typeof value !== "object") return null;
  const row = value as Record<string, unknown>;
  if (typeof row.weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.weekStart)) return null;
  const weekNo = wholeCount(row.weekNo);
  if (weekNo == null) return null;
  return {
    weekStart: row.weekStart,
    weekNo,
    efr: wholeCount(row.efr),
    base: wholeCount(row.base),
    allowance: wholeCount(row.allowance),
    supplemental: wholeCount(row.supplemental),
    weeklyMaxBranded: wholeCount(row.weeklyMaxBranded),
    plannedVehicles: wholeCount(row.plannedVehicles),
    operableBranded: wholeCount(row.operableBranded),
    maxWeeklyRoutes: wholeCount(row.maxWeeklyRoutes),
    eligibleForEfr: wholeCount(row.eligibleForEfr),
    efrReported: wholeCount(row.efrReported),
  };
}

async function savePerformanceWeekCapture(input: {
  tenantId: string;
  importedByUserId: string;
  parsed: {
    kind: string;
    week: string;
    weekLabel: string;
    summary: string;
    items: AmazonImportItem[];
  };
}): Promise<AmazonImportCaptureRecord> {
  const { performanceWeekPageTitle } = await import("@/lib/amazon-performance/week-files");
  const pageTitle = performanceWeekPageTitle(
    input.parsed.kind as Parameters<typeof performanceWeekPageTitle>[0]
  );
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "performance",
      sourceUrl: "https://logistics.amazon.com/performance",
      pageTitle,
      summary: input.parsed.summary,
      itemCount: input.parsed.items.length,
      items: input.parsed.items as unknown as Prisma.InputJsonValue,
      rawText: JSON.stringify({
        week: input.parsed.week,
        weekLabel: input.parsed.weekLabel,
        kind: input.parsed.kind,
      }),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "performance",
    label: "Performance",
  };
}

export async function importTodayRoutesFile(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  const { itemsFromTodayRoutes, readTodayRoutesFile } = await import(
    "@/lib/amazon-imports/routes-workbook"
  );
  let parsed;
  try {
    parsed = await readTodayRoutesFile(input.fileName, input.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the routes file.";
    throw new ApiError(400, message);
  }

  const items = itemsFromTodayRoutes(parsed.rows);
  const day = parsed.date ? ` for ${parsed.date}` : "";
  const summary = `Saved ${items.length} route${items.length === 1 ? "" : "s"} from today's Amazon routes file${day}.`;
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "routes",
      sourceUrl: "https://logistics.amazon.com/operations/execution/dv/routes",
      pageTitle: "Today routes",
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: JSON.stringify(parsed),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "routes",
    label: "Routes",
  };
}

export async function importItinerariesFile(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  const { itemsFromItineraries, readItinerariesFile } = await import(
    "@/lib/amazon-imports/itineraries-workbook"
  );
  let parsed;
  try {
    parsed = await readItinerariesFile(input.fileName, input.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the itineraries file.";
    throw new ApiError(400, message);
  }

  const items = itemsFromItineraries(parsed.rows);
  const day = parsed.date ? ` for ${parsed.date}` : "";
  const withLastStop = parsed.rows.filter((row) => row.lastStop).length;
  const summary = `Saved ${items.length} itinerar${items.length === 1 ? "y" : "ies"} from today's Amazon itineraries file${day}. ${withLastStop} with a last stop.`;
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "routes",
      sourceUrl: "https://logistics.amazon.com/operations/execution/itineraries",
      pageTitle: "Today itineraries",
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: JSON.stringify(parsed),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "routes",
    label: "Routes",
  };
}

export async function importLoadOutTimecardFile(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  const { parseLoadOutTimecardFile } = await import("@/lib/amazon-imports/load-out-timecard-workbook");
  let parsed;
  try {
    parsed = await parseLoadOutTimecardFile(input.data, input.fileName);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read the timecard file.";
    throw new ApiError(400, message);
  }
  if (parsed.rows.length === 0) {
    throw new ApiError(400, "No punch times were found in that file.");
  }

  const summary = `Saved ${parsed.rows.length} punch row${parsed.rows.length === 1 ? "" : "s"} for Load Out timecard.`;
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "routes",
      sourceUrl: "load-out-timecard",
      pageTitle: "Load out timecard",
      summary,
      itemCount: parsed.rows.length,
      items: [],
      rawText: JSON.stringify(parsed),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "routes",
    label: "Load out timecard",
  };
}

export async function importPerformanceWeekFile(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
  weekHint?: string | null;
}): Promise<AmazonImportCaptureRecord> {
  const { readPerformanceWeekFile, tableTextFromPerformanceFile } = await import(
    "@/lib/amazon-performance/week-files"
  );
  const text = await tableTextFromPerformanceFile(input.fileName, input.data);
  let snapshot: Awaited<ReturnType<typeof importAmazonPerformanceSnapshot>> | null = null;
  if (/Overall Standing/i.test(text)) {
    snapshot = await importAmazonPerformanceSnapshot({
      tenantId: input.tenantId,
      importedByUserId: input.importedByUserId,
      sourceUrl: "https://logistics.amazon.com/performance",
      pageTitle: input.fileName,
      rawText: text,
    });
  }

  let parsed;
  try {
    parsed = readPerformanceWeekFile(input.fileName, text, input.weekHint);
  } catch (error) {
    if (snapshot) {
      const weekLabel = snapshot.weekLabel ?? input.weekHint ?? "Week";
      const capture = await prisma.amazonImportCapture.create({
        data: withTenant(input.tenantId, {
          kind: "performance",
          sourceUrl: "https://logistics.amazon.com/performance",
          pageTitle: "Weekly company scorecard",
          summary: `${weekLabel}: overall ${snapshot.overallScore ?? "—"} · ${snapshot.overallStanding ?? "—"}.`,
          itemCount: 0,
          items: [],
          rawText: JSON.stringify({
            week: snapshot.weekKey,
            weekLabel: snapshot.weekLabel,
            kind: "company_scorecard",
          }),
          importedByUserId: input.importedByUserId,
        }),
        include: includeImporter,
      });
      return {
        ...serialize(capture),
        kind: "performance",
        label: "Performance",
      };
    }
    const message = error instanceof Error ? error.message : "Could not read this performance file.";
    throw new ApiError(400, message);
  }

  const capture = await savePerformanceWeekCapture({
    tenantId: input.tenantId,
    importedByUserId: input.importedByUserId,
    parsed,
  });
  if (parsed.extra) {
    await savePerformanceWeekCapture({
      tenantId: input.tenantId,
      importedByUserId: input.importedByUserId,
      parsed: parsed.extra,
    });
  }
  return capture;
}

export async function importFleetEfr(input: {
  tenantId: string;
  importedByUserId: string;
  week: FleetEfrWeek;
}): Promise<AmazonImportCaptureRecord> {
  const summary = `Week ${input.week.weekNo}: EFR ${input.week.efr ?? "—"}, base ${input.week.base ?? "—"}.`;
  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "fleet",
      sourceUrl: "https://logistics.amazon.com/fleet-management",
      pageTitle: "Weekly EFR",
      summary,
      itemCount: 0,
      items: [],
      rawText: JSON.stringify(input.week),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "fleet",
    label: "Vans",
  };
}

export async function importReportFile(input: {
  tenantId: string;
  importedByUserId: string;
  fileName: string;
  data: Buffer;
}): Promise<AmazonImportCaptureRecord> {
  const { readReportFile } = await import("@/lib/amazon-imports/report-file");
  let rawText = "";
  try {
    rawText = await readReportFile(input.fileName, input.data);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Could not read this report file.";
    throw new ApiError(400, message);
  }

  const pageTitle = input.fileName.replace(/[\\/]/g, " ").trim().slice(0, 180) || "Amazon report file";
  const read = rawText ? readReport(rawText, pageTitle) : null;
  const summary = rawText
    ? read?.summary || `${pageTitle}: saved.`
    : `${pageTitle}: the file was saved. The text inside was not readable yet.`;

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "report",
      sourceUrl: "https://logistics.amazon.com/performance?pageId=dsp_supp_reports",
      pageTitle,
      summary,
      itemCount: read?.items.length ?? 0,
      items: (read?.items ?? []) as unknown as Prisma.InputJsonValue,
      rawText: rawText || null,
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "report",
    label: "Amazon report",
  };
}

const RECON_SLOTS: InvoiceReconFileSlot[] = ["wst", "capacity", "revenue", "fantastic"];

export async function importInvoiceReconBundle(input: {
  tenantId: string;
  importedByUserId: string;
  meta: InvoiceReconBundleMeta;
  binaries: Partial<
    Record<InvoiceReconFileSlot, { fileName: string; data: Buffer; mime: string }>
  >;
}): Promise<AmazonImportCaptureRecord> {
  const meta = { ...input.meta, fileCaptureIds: {} as Record<string, string> };

  for (const slot of RECON_SLOTS) {
    const bin = input.binaries[slot];
    const status = meta.files[slot]?.status;
    if (!bin || status !== "ok") continue;
    if (slot === "wst") {
      const b64 = bin.data.length <= 500_000 ? bin.data.toString("base64") : "";
      const child = await prisma.amazonImportCapture.create({
        data: withTenant(input.tenantId, {
          kind: "report",
          sourceUrl: "https://logistics.amazon.com/harmony/api/v2/worksheets/dspWeeklyReport.zip",
          pageTitle: `WST ${meta.sunday}`,
          summary: `Saved WST zip (${bin.data.length} bytes) for ${meta.stationCode}.`,
          itemCount: 1,
          items: [{ label: "WST zip", detail: bin.fileName }] as unknown as Prisma.InputJsonValue,
          rawText: b64
            ? encodeCaptureBlob(bin.mime || "application/zip", b64).slice(0, 80_000)
            : null,
          importedByUserId: input.importedByUserId,
        }),
      });
      meta.fileCaptureIds[slot] = child.id;
      continue;
    }
    try {
      const imported = await importReportFile({
        tenantId: input.tenantId,
        importedByUserId: input.importedByUserId,
        fileName: bin.fileName,
        data: bin.data,
      });
      meta.fileCaptureIds[slot] = imported.id;
    } catch {
      meta.files[slot] = {
        ...meta.files[slot],
        status: "failed",
        text: meta.files[slot]?.text || `Could not save ${SLOT_LABELS[slot]}.`,
      };
    }
  }

  const summary = buildInvoiceReconSummary(meta);
  const items: AmazonImportItem[] = RECON_SLOTS.map((slot) => ({
    label: SLOT_LABELS[slot],
    detail:
      meta.files[slot]?.status === "ok"
        ? meta.files[slot]?.name || "Saved"
        : meta.files[slot]?.text || meta.files[slot]?.status || "—",
  }));

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "invoice_recon",
      sourceUrl: "https://logistics.amazon.com/harmony/v2/",
      pageTitle: `Invoice recon (${meta.stationCode})`,
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: JSON.stringify(meta).slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "invoice_recon",
    label: `Invoice recon (${meta.stationCode})`,
  };
}

const FLEET_INVOICE_SLOTS: FleetInvoiceSlot[] = ["prepayment", "reconciliation"];

export async function importFleetInvoicesBundle(input: {
  tenantId: string;
  importedByUserId: string;
  meta: FleetInvoicesBundleMeta;
  binaries: Partial<Record<FleetInvoiceSlot, { fileName: string; data: Buffer; mime: string }>>;
}): Promise<AmazonImportCaptureRecord> {
  const meta = { ...input.meta, fileCaptureIds: {} as Record<string, string> };

  for (const slot of FLEET_INVOICE_SLOTS) {
    const bin = input.binaries[slot];
    const status = meta.files[slot]?.status;
    if (!bin || status !== "ok") continue;
    try {
      const imported = await importReportFile({
        tenantId: input.tenantId,
        importedByUserId: input.importedByUserId,
        fileName: bin.fileName,
        data: bin.data,
      });
      meta.fileCaptureIds[slot] = imported.id;
    } catch {
      meta.files[slot] = {
        ...meta.files[slot],
        status: "failed",
        text: meta.files[slot]?.text || `Could not save ${FLEET_INVOICE_SLOT_LABELS[slot]}.`,
      };
    }
  }

  const summary = buildFleetInvoicesSummary(meta);
  const items: AmazonImportItem[] = FLEET_INVOICE_SLOTS.map((slot) => ({
    label: FLEET_INVOICE_SLOT_LABELS[slot],
    detail:
      meta.files[slot]?.status === "ok"
        ? meta.files[slot]?.name || "Saved"
        : meta.files[slot]?.text || meta.files[slot]?.status || "—",
  }));

  const capture = await prisma.amazonImportCapture.create({
    data: withTenant(input.tenantId, {
      kind: "fleet_invoices",
      sourceUrl: "https://logistics.amazon.com/flexpayments/invoices",
      pageTitle: `Fleet invoices (${meta.stationCode})`,
      summary,
      itemCount: items.length,
      items: items as unknown as Prisma.InputJsonValue,
      rawText: JSON.stringify(meta).slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    }),
    include: includeImporter,
  });

  return {
    ...serialize(capture),
    kind: "fleet_invoices",
    label: `Fleet invoices (${meta.stationCode})`,
  };
}

export async function listAmazonImportCaptures(
  tenantId: string,
  options: { limit?: number; kind?: AmazonImportKind } = {}
): Promise<AmazonImportCaptureRecord[]> {
  const limit = options.limit ?? 12;
  const rows = await prisma.amazonImportCapture.findMany({
    where: {
      tenantId,
      ...(options.kind ? { kind: options.kind } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 30),
    include: includeImporter,
  });

  return rows.map((row) => ({
    ...serialize(row),
    label: labelForKind(row.kind),
  }));
}

function labelForKind(kind: string): string {
  switch (kind) {
    case "performance":
      return "Weekly performance";
    case "daily":
      return "Daily performance";
    case "routes":
      return "Routes";
    case "fleet":
      return "Vans";
    case "dvic":
      return "DVIC";
    case "meal_break":
      return "Lunch breaks";
    case "report":
      return "Amazon report";
    case "fleet_invoices":
      return "Fleet invoices";
    case "invoice":
      return "Invoices";
    case "rate_card":
      return "Rate card";
    default:
      return kind;
  }
}
