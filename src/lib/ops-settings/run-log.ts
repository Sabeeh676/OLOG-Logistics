import { formatAppDate } from "@/lib/format/date";
import { prisma } from "@/lib/prisma";

export type AmazonRunLogRow = {
  id: string;
  when: string;
  whenLabel: string;
  importName: string;
  station: string | null;
  amazonAccount: string | null;
  status: "ok" | "warn" | "error";
  detail: string;
};

function labelForCapture(row: {
  kind: string;
  pageTitle: string | null;
  summary: string;
}): string {
  const title = (row.pageTitle ?? "").trim();
  const summary = row.summary;

  if (title === "Today itineraries") return "itineraries";
  if (title === "Today routes") return "Dispatch routes";
  if (title === "Route targets") return "Demand";
  if (row.kind === "dvic") return "DVIC";
  if (row.kind === "daily") return "Daily performance";
  if (row.kind === "performance" && /weekly/i.test(summary)) return "Weekly performance";
  if (row.kind === "performance") return "Weekly performance";
  if (row.kind === "routes" && !title) return "Routes";
  if (row.kind === "meal_break") return "Meal breaks";
  if (row.kind === "fleet") return "Fleet";
  if (row.kind === "feeds") return "Amazon data feeds";
  if (row.kind === "invoice_recon") return "Invoice recon";
  if (title) return title;
  if (row.kind === "report") return "Amazon report";
  return row.kind;
}

function statusForSummary(summary: string): AmazonRunLogRow["status"] {
  if (/did not give|failed|error|timeout/i.test(summary)) return "error";
  if (/did not open|not opened|warn|no access/i.test(summary)) return "warn";
  return "ok";
}

export async function loadAmazonRunLog(
  tenantId: string,
  options?: { limit?: number; dspCode?: string; stationCode?: string }
): Promise<AmazonRunLogRow[]> {
  const limit = options?.limit ?? 40;
  const rows = await prisma.amazonImportCapture.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: limit,
    select: {
      id: true,
      kind: true,
      pageTitle: true,
      summary: true,
      createdAt: true,
    },
  });

  return rows.map((row) => ({
    id: row.id,
    when: row.createdAt.toISOString(),
    whenLabel: formatAppDate(row.createdAt),
    importName: labelForCapture(row),
    station: options?.stationCode ?? null,
    amazonAccount: options?.dspCode ?? null,
    status: statusForSummary(row.summary),
    detail: row.summary.slice(0, 200),
  }));
}