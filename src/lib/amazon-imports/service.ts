import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { ApiError } from "@/lib/api/errors";
import { isLikelyAmazonLogisticsUrl } from "@/lib/amazon-performance/parse";
import { importAmazonPerformanceSnapshot } from "@/lib/amazon-performance/service";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { readDvicWorkbook } from "@/lib/amazon-imports/dvic-workbook";
import {
  readAmazonPage,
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
      mealGapMinutes:
        typeof row.mealGapMinutes === "number" && Number.isFinite(row.mealGapMinutes)
          ? row.mealGapMinutes
          : null,
      amazonMealMinutes:
        typeof row.amazonMealMinutes === "number" && Number.isFinite(row.amazonMealMinutes)
          ? row.amazonMealMinutes
          : null,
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
    case "invoice":
      return "Invoices";
    case "rate_card":
      return "Rate card";
    default:
      return kind;
  }
}
