import { prisma } from "@/lib/prisma";
import { asItemsFromUnknown } from "@/lib/amazon-imports/service";

export type PerformanceDriverRow = {
  name: string;
  score: number | null;
  standing: string | null;
  safetyStanding: string | null;
  qualityStanding: string | null;
};

export type PerformanceLeaderRow = {
  name: string;
  count: number;
  breakdown: string;
};

export type PerformanceWeekImport = {
  id: string;
  title: string;
  status: string;
  importedAt: string | null;
};

export type PerformanceWeekBoard = {
  weekLabel: string | null;
  drivers: PerformanceDriverRow[];
  platinum: number;
  belowPlatinum: number;
  gold: number;
  silver: number;
  bronze: number;
  rts: PerformanceLeaderRow[];
  feedback: PerformanceLeaderRow[];
  dsb: PerformanceLeaderRow[];
  concessions: PerformanceLeaderRow[];
  pod: PerformanceLeaderRow[];
  netradyne: PerformanceLeaderRow[];
  rtsImportedAt: string | null;
  driversImportedAt: string | null;
  manualImports: PerformanceWeekImport[];
};

function weekFromRaw(rawText: string | null, summary: string): string | null {
  if (rawText) {
    try {
      const parsed = JSON.parse(rawText) as { weekLabel?: string };
      if (parsed.weekLabel) return parsed.weekLabel;
    } catch {
      /* summary fallback */
    }
  }
  const match = summary.match(/Week\s+\d+/i);
  return match ? match[0] : null;
}

function leaderRows(items: unknown): PerformanceLeaderRow[] {
  return asItemsFromUnknown(items).map((item) => ({
    name: item.label,
    count: typeof item.seconds === "number" ? item.seconds : 0,
    breakdown: item.detail ?? "",
  }));
}

async function latestCapture(tenantId: string, pageTitle: string, weekLabel?: string | null) {
  const rows = await prisma.amazonImportCapture.findMany({
    where: { tenantId, kind: "performance", pageTitle },
    orderBy: { createdAt: "desc" },
    take: 16,
  });
  if (!weekLabel) return rows[0] ?? null;
  return rows.find((row) => weekFromRaw(row.rawText, row.summary) === weekLabel) ?? null;
}

export async function loadPerformanceWeekBoard(tenantId: string): Promise<PerformanceWeekBoard> {
  const driverRow = await latestCapture(tenantId, "Weekly driver scorecard");
  const weekLabel = driverRow ? weekFromRaw(driverRow.rawText, driverRow.summary) : null;
  const [rtsRow, feedbackRow, dsbRow, concessionsRow, podRow, netradyneRow] = await Promise.all([
    latestCapture(tenantId, "Weekly RTS", weekLabel),
    latestCapture(tenantId, "Weekly feedback", weekLabel),
    latestCapture(tenantId, "Weekly DSB", weekLabel),
    latestCapture(tenantId, "Weekly concessions", weekLabel),
    latestCapture(tenantId, "Weekly POD", weekLabel),
    latestCapture(tenantId, "Weekly Netradyne", weekLabel),
  ]);

  const drivers = driverRow
    ? asItemsFromUnknown(driverRow.items).map((item) => ({
        name: item.label,
        score: typeof item.seconds === "number" ? item.seconds : null,
        standing: item.detail,
        safetyStanding: item.safetyStanding ?? null,
        qualityStanding: item.qualityStanding ?? null,
      }))
    : [];
  drivers.sort((a, b) => (b.score ?? -1) - (a.score ?? -1) || a.name.localeCompare(b.name));

  const weekSource = driverRow ?? rtsRow ?? feedbackRow ?? dsbRow ?? concessionsRow ?? podRow ?? netradyneRow;
  const resolvedWeekLabel = weekSource ? weekFromRaw(weekSource.rawText, weekSource.summary) : null;

  const companyRow = await latestCapture(tenantId, "Weekly company scorecard", resolvedWeekLabel);

  const manualImports: PerformanceWeekImport[] = [
    {
      id: "drivers",
      title: "Driver scorecard",
      status: driverRow?.summary ?? "No driver scorecard file yet.",
      importedAt: driverRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "feedback",
      title: "Customer feedback",
      status: feedbackRow?.summary ?? "No feedback file yet.",
      importedAt: feedbackRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "rts",
      title: "RTS",
      status: rtsRow?.summary ?? "No RTS file yet.",
      importedAt: rtsRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "concessions",
      title: "Concessions",
      status: concessionsRow?.summary ?? "No concessions file yet.",
      importedAt: concessionsRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "dsb",
      title: "DSB",
      status: dsbRow?.summary ?? "No DSB rows yet (usually inside the concessions export).",
      importedAt: dsbRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "netradyne",
      title: "Netradyne safety",
      status: netradyneRow?.summary ?? "No safety dashboard file yet.",
      importedAt: netradyneRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "pod",
      title: "POD details",
      status: podRow?.summary ?? "No POD file yet.",
      importedAt: podRow?.createdAt.toISOString() ?? null,
    },
    {
      id: "company",
      title: "Company scorecard",
      status:
        companyRow?.summary ??
        (driverRow
          ? "Company standing comes from the driver overview CSV or scorecard PDF."
          : "No company scorecard snapshot yet."),
      importedAt: companyRow?.createdAt.toISOString() ?? null,
    },
  ];

  return {
    weekLabel: resolvedWeekLabel,
    drivers,
    platinum: drivers.filter((row) => /platinum/i.test(row.standing ?? "")).length,
    belowPlatinum: drivers.filter((row) => row.standing && !/platinum/i.test(row.standing)).length,
    gold: drivers.filter((row) => /gold/i.test(row.standing ?? "")).length,
    silver: drivers.filter((row) => /silver/i.test(row.standing ?? "")).length,
    bronze: drivers.filter((row) => /bronze/i.test(row.standing ?? "")).length,
    rts: rtsRow ? leaderRows(rtsRow.items) : [],
    feedback: feedbackRow ? leaderRows(feedbackRow.items) : [],
    dsb: dsbRow ? leaderRows(dsbRow.items) : [],
    concessions: concessionsRow ? leaderRows(concessionsRow.items) : [],
    pod: podRow ? leaderRows(podRow.items) : [],
    netradyne: netradyneRow ? leaderRows(netradyneRow.items) : [],
    rtsImportedAt: rtsRow?.createdAt.toISOString() ?? null,
    driversImportedAt: driverRow?.createdAt.toISOString() ?? null,
    manualImports,
  };
}
