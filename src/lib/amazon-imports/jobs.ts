import { prisma } from "@/lib/prisma";
import { formatAppDate } from "@/lib/format/date";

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
    match: (row) => row.kind === "performance",
  },
  {
    title: "Daily performance",
    empty: "No daily station page yet.",
    match: (row) => row.kind === "daily",
  },
  {
    title: "Routes",
    empty: "No route count yet.",
    match: (row) => row.kind === "routes",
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
    match: (row) => row.kind === "meal_break",
  },
  {
    title: "Safety",
    empty: "No safety page yet.",
    match: (row) => row.kind === "report" && /safety/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
  },
  {
    title: "Quality",
    empty: "No quality page yet.",
    match: (row) => row.kind === "report" && /quality/i.test(`${row.pageTitle ?? ""} ${row.summary.slice(0, 48)}`),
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
    title: "Rate card",
    empty: "No rate card yet.",
    match: (row) => row.kind === "rate_card",
  },
];

export async function loadAmazonJobs(tenantId: string): Promise<AmazonJobCard[]> {
  const rows = await prisma.amazonImportCapture.findMany({
    where: { tenantId },
    orderBy: { createdAt: "desc" },
    take: 80,
    select: {
      id: true,
      kind: true,
      summary: true,
      pageTitle: true,
      createdAt: true,
    },
  });

  const used = new Set<string>();
  return JOBS.map((job) => {
    const row = rows.find((candidate) => !used.has(candidate.id) && job.match(candidate));
    if (!row) {
      return { title: job.title, value: "No import yet", hint: job.empty };
    }
    used.add(row.id);
    const denied = /did not give this login access/i.test(row.summary);
    return {
      title: job.title,
      value: denied ? "No Amazon access" : "Imported",
      hint: `${row.summary} Imported ${formatAppDate(row.createdAt)}.`,
    };
  });
}
