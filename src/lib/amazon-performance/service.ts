import { Prisma } from "@/generated/prisma/client";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import { parseAmazonPerformanceText } from "@/lib/amazon-performance/parse";
import type {
  AmazonPerformanceMetric,
  AmazonPerformanceSnapshotRecord,
} from "@/lib/amazon-performance/types";

function asMetrics(value: unknown): AmazonPerformanceMetric[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const row = item as Record<string, unknown>;
      if (typeof row.key !== "string" || typeof row.label !== "string") {
        return null;
      }
      return {
        key: row.key,
        label: row.label,
        standing: typeof row.standing === "string" ? row.standing : null,
        score: typeof row.score === "number" ? row.score : null,
      } satisfies AmazonPerformanceMetric;
    })
    .filter((item): item is AmazonPerformanceMetric => Boolean(item));
}

function serializeSnapshot(row: {
  id: string;
  tenantId: string;
  weekKey: string;
  weekLabel: string | null;
  weekStart: Date | null;
  weekEnd: Date | null;
  overallScore: number | null;
  overallStanding: string | null;
  safetyStanding: string | null;
  qualityStanding: string | null;
  reliabilityStanding: string | null;
  metrics: Prisma.JsonValue;
  rawText?: string | null;
  sourceUrl: string;
  pageTitle: string | null;
  createdAt: Date;
  importedBy: { email: string; employee: { firstName: string; lastName: string } | null } | null;
}): AmazonPerformanceSnapshotRecord {
  const importer = row.importedBy;
  const importedByName = importer?.employee
    ? `${importer.employee.firstName} ${importer.employee.lastName}`.trim()
    : importer?.email ?? null;

  const fresh =
    row.rawText && row.rawText.includes("Overall Standing")
      ? parseAmazonPerformanceText(row.rawText)
      : null;

  return {
    id: row.id,
    tenantId: row.tenantId,
    weekKey: row.weekKey,
    weekLabel: fresh?.weekLabel ?? row.weekLabel,
    weekStart: row.weekStart?.toISOString() ?? null,
    weekEnd: row.weekEnd?.toISOString() ?? null,
    overallScore: fresh?.overallScore ?? row.overallScore,
    overallStanding: fresh?.overallStanding ?? row.overallStanding,
    safetyStanding: fresh?.safetyStanding ?? row.safetyStanding,
    qualityStanding: fresh?.qualityStanding ?? row.qualityStanding,
    reliabilityStanding: fresh?.reliabilityStanding ?? row.reliabilityStanding,
    metrics: fresh?.metrics ?? asMetrics(row.metrics),
    sourceUrl: row.sourceUrl,
    pageTitle: row.pageTitle,
    importedAt: row.createdAt.toISOString(),
    importedByName,
  };
}

const snapshotInclude = {
  importedBy: {
    select: {
      email: true,
      employee: { select: { firstName: true, lastName: true } },
    },
  },
} as const;

export async function importAmazonPerformanceSnapshot(input: {
  tenantId: string;
  importedByUserId: string;
  sourceUrl: string;
  pageTitle?: string | null;
  rawText: string;
}): Promise<AmazonPerformanceSnapshotRecord> {
  const parsed = parseAmazonPerformanceText(input.rawText);
  const metrics = parsed.metrics as unknown as Prisma.InputJsonValue;

  const snapshot = await prisma.amazonPerformanceSnapshot.upsert({
    where: {
      tenantId_weekKey: {
        tenantId: input.tenantId,
        weekKey: parsed.weekKey,
      },
    },
    create: withTenant(input.tenantId, {
      weekKey: parsed.weekKey,
      weekLabel: parsed.weekLabel,
      overallScore: parsed.overallScore,
      overallStanding: parsed.overallStanding,
      safetyStanding: parsed.safetyStanding,
      qualityStanding: parsed.qualityStanding,
      reliabilityStanding: parsed.reliabilityStanding,
      metrics,
      sourceUrl: input.sourceUrl,
      pageTitle: input.pageTitle ?? null,
      rawText: input.rawText.slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    }),
    update: {
      weekLabel: parsed.weekLabel,
      overallScore: parsed.overallScore,
      overallStanding: parsed.overallStanding,
      safetyStanding: parsed.safetyStanding,
      qualityStanding: parsed.qualityStanding,
      reliabilityStanding: parsed.reliabilityStanding,
      metrics,
      sourceUrl: input.sourceUrl,
      pageTitle: input.pageTitle ?? null,
      rawText: input.rawText.slice(0, 80_000),
      importedByUserId: input.importedByUserId,
    },
    include: snapshotInclude,
  });

  return serializeSnapshot(snapshot);
}

export async function listAmazonPerformanceSnapshots(
  tenantId: string,
  limit = 12
): Promise<AmazonPerformanceSnapshotRecord[]> {
  const rows = await prisma.amazonPerformanceSnapshot.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: Math.min(Math.max(limit, 1), 50),
    include: snapshotInclude,
  });
  return rows.map(serializeSnapshot);
}

export async function getLatestAmazonPerformanceSnapshot(
  tenantId: string
): Promise<AmazonPerformanceSnapshotRecord | null> {
  const row = await prisma.amazonPerformanceSnapshot.findFirst({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    include: snapshotInclude,
  });
  return row ? serializeSnapshot(row) : null;
}
