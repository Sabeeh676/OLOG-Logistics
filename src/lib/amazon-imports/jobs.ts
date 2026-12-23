import { prisma } from "@/lib/prisma";
import { formatAppDate } from "@/lib/format/date";
import { readReport } from "@/lib/amazon-imports/read";

export type AmazonJobCard = {
  title: string;
  value: string;
  hint: string;
};

type CaptureRow = {
  id: string;
  kind: string;
  summary: string;
  pageTitle: string | null;
  rawText?: string | null;
  createdAt: Date;
};

const JOBS: Array<{
  title: string;
  empty: string;
  match: (row: CaptureRow) => boolean;
}> = [
  {
    title: "Weekly performance",
    empty: "No weekly scorecard yet.",
    match: (row) =>
      row.kind === "performance" &&
      row.pageTitle !== "Weekly driver scorecard" &&
      row.pageTitle !== "Weekly RTS" &&
      row.pageTitle !== "Weekly feedback" &&
      row.pageTitle !== "Weekly concessions" &&
      row.pageTitle !== "Weekly DSB" &&
      row.pageTitle !== "Weekly Netradyne" &&
      row.pageTitle !== "Weekly POD",
  },
  {
    title: "Daily performance",
    empty: "No daily station page yet.",
    match: (row) => row.kind === "daily",
  },
  {
    title: "Routes",
    empty: "No route count yet.",
    match: (row) =>
      row.kind === "routes" &&
      row.pageTitle !== "Route targets" &&
      row.pageTitle !== "Today routes" &&
      row.pageTitle !== "Today itineraries",
  },
  {
    title: "Load Out",
    empty: "No today routes file yet.",
    match: (row) => row.kind === "routes" && row.pageTitle === "Today routes",
  },
  {
    title: "End of day",
    empty: "No itineraries file yet.",
    match: (row) => row.kind === "routes" && row.pageTitle === "Today itineraries",
  },
  {
    title: "Route targets",
    empty: "No route targets yet.",
    match: (row) => row.kind === "routes" && row.pageTitle === "Route targets",
  },
  {
    title: "Vans",
    empty: "No van list yet.",
    match: (row) => row.kind === "fleet",
  },
  {
    title: "DVIC",
    empty: "No inspection file yet.",
    match: (row) => row.kind === "dvic",
  },
  {
    title: "Meal breaks",
    empty: "No meal-break page yet.",
    match: (row) => row.kind === "meal_break" && /missing/i.test(row.summary),
  },
  {
    title: "Scan gaps",
    empty: "No package-scan meal gaps yet.",
    match: (row) => row.kind === "meal_break" && /scan gap|longest gap/i.test(`${row.pageTitle ?? ""} ${row.summary}`),
  },
  {
    title: "Safety",
    empty: "No safety page yet.",
    match: (row) => row.kind === "report" && /^safety$/i.test(row.pageTitle ?? ""),
  },
  {
    title: "Quality",
    empty: "No quality page yet.",
    match: (row) => row.kind === "report" && /^quality$/i.test(row.pageTitle ?? ""),
  },
  {
    title: "Netradyne",
    empty: "No Netradyne report yet.",
    match: (row) => row.kind === "report" && /netradyne/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "No lap belt",
    empty: "No lap-belt report yet.",
    match: (row) => row.kind === "report" && /lap belt/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Fleet execution",
    empty: "No fleet-execution report yet.",
    match: (row) => row.kind === "report" && /fleet execution/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Fleet condition",
    empty: "No fleet-condition report yet.",
    match: (row) => row.kind === "report" && /fleet condition|wear/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Controllable vans",
    empty: "No controllable-van report yet.",
    match: (row) => row.kind === "report" && /controllable/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Engine off",
    empty: "No engine-off report yet.",
    match: (row) => row.kind === "report" && /engine off/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Escalations",
    empty: "No escalations report yet.",
    match: (row) => row.kind === "report" && /escalat/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Invoices",
    empty: "No invoice page yet.",
    match: (row) => row.kind === "invoice",
  },
  {
    title: "Invoice recon",
    empty: "No invoice recon bundle yet.",
    match: (row) => row.kind === "invoice_recon",
  },
  {
    title: "Rate card",
    empty: "No rate card yet.",
    match: (row) => row.kind === "rate_card",
  },
];

export async function loadAmazonJobs(tenantId: string): Promise<AmazonJobCard[]> {
  const rows = await prisma.amazonImportCapture.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      kind: true,
      summary: true,
      pageTitle: true,
      rawText: true,
      createdAt: true,
    },
  });

  const used = new Set<string>();
  const cards = JOBS.map((job) => {
    const row = rows.find((candidate) => !used.has(candidate.id) && job.match(candidate));
    if (!row) {
      return { title: job.title, value: "No import yet", hint: job.empty };
    }
    used.add(row.id);
    const summary =
      row.rawText && /^(safety|quality)$/i.test(row.pageTitle ?? "")
        ? readReport(row.rawText, row.pageTitle).summary
        : row.summary;
    const denied = /did not give this login access/i.test(summary);
    const unopened =
      /did not open|report list was saved/i.test(summary) ||
      (row.kind === "report" &&
        /Week \d+,/.test(summary) &&
        /20\d{2}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?!\.\d)/.test(summary)) ||
      (row.kind === "report" && /site terms privacy notice/i.test(summary)) ||
      (row.kind === "report" && /showing reports for week/i.test(summary));
    const numbers = /^(daily performance|scan gaps)\b/i.test(summary)
      ? summary
      : summary.replace(/^[^:]+:\s*/, "").trim();
    return {
      title: job.title,
      value: denied ? "No Amazon access" : unopened ? "Not opened" : numbers.slice(0, 80) || "Imported",
      hint: `${summary} Imported ${formatAppDate(row.createdAt)}.`,
    };
  });

  const reports = await prisma.amazonImportCapture.findMany({
    where: { tenantId, kind: "report" },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: { id: true, pageTitle: true, summary: true, createdAt: true },
  });
  const seen = new Set(cards.map((card) => card.title.toLowerCase()));
  for (const report of reports) {
    const title = (report.pageTitle || "").trim();
    if (!title || seen.has(title.toLowerCase()) || used.has(report.id)) continue;
    if (JOBS.some((job) => job.match({ id: report.id, kind: "report", summary: report.summary, pageTitle: title, createdAt: report.createdAt }))) {
      continue;
    }
    seen.add(title.toLowerCase());
    used.add(report.id);
    const unopened =
      /did not open/i.test(report.summary) ||
      (/Week \d+,/.test(report.summary) &&
        /20\d{2}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}(?!\.\d)/.test(report.summary)) ||
      /site terms privacy notice/i.test(report.summary);
    const numbers = report.summary.replace(/^[^:]+:\s*/, "").trim();
    cards.push({
      title,
      value: unopened ? "Not opened" : numbers.slice(0, 80) || "Imported",
      hint: `${report.summary} Imported ${formatAppDate(report.createdAt)}.`,
    });
  }

  return cards;
}
