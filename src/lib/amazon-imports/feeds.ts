import type { RouteBoard, RouteDayView } from "@/lib/amazon-imports/operations";
import type { FleetEfrWeek } from "@/lib/amazon-imports/service";

export type StoredFeedsPayload = {
  station: string;
  date: string;
  feeds: Record<string, unknown>;
  errors: Record<string, string>;
  skipped: string[];
};

export function parseStoredFeeds(rawText: string): StoredFeedsPayload | null {
  try {
    const body = JSON.parse(rawText) as StoredFeedsPayload;
    if (!body || typeof body !== "object" || !body.feeds || typeof body.feeds !== "object") return null;
    if (typeof body.station !== "string" || typeof body.date !== "string") return null;
    return body;
  } catch {
    return null;
  }
}

function wholeCount(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 100_000
    ? value
    : null;
}

/** Map Amazon afs-summary JSON to the same shape the plugin posts as Weekly EFR. */
export function fleetEfrFromAfsSummary(
  afs: unknown,
  week: { weekStart: string; weekNo: number }
): FleetEfrWeek | null {
  if (!afs || typeof afs !== "object") return null;
  const classes = Object.values(afs as Record<string, unknown>).filter(
    (row) => row && typeof row === "object"
  ) as Record<string, unknown>[];
  if (!classes.length) return null;

  function sum(blockName: string | null, field: string): number | null {
    let total = 0;
    for (const row of classes) {
      const block = blockName ? (row[blockName] as Record<string, unknown> | undefined) : row;
      const value = wholeCount(block && (block[field] as unknown));
      if (value == null) return null;
      total += value;
    }
    return total;
  }

  return {
    weekStart: week.weekStart,
    weekNo: week.weekNo,
    efr: sum(null, "totalAFS"),
    base: sum("plannedAFSSummary", "plannedVehicles"),
    allowance: sum("allowanceAFSSummary", "allowanceAFS"),
    supplemental: sum("supplementalAFSSummary", "supplementalAFS"),
    weeklyMaxBranded: sum("plannedAFSSummary", "maxWeeklyBrandedVehicles"),
    plannedVehicles: sum("plannedAFSSummary", "plannedVehicles"),
    operableBranded: sum("supplementalAFSSummary", "operableBrandedVehicles"),
    maxWeeklyRoutes: sum("supplementalAFSSummary", "maxWeeklyExecutedRoutes"),
    eligibleForEfr: sum("supplementalAFSSummary", "afsEligibleVehicles"),
    efrReported: sum(null, "totalAFS"),
  };
}

type FleetPaymentFeed = {
  weeks?: Array<{
    year?: number;
    weekNo?: number;
    weekStart?: string;
    afs?: unknown;
    lmr?: unknown;
  }>;
};

export function fleetEfrFromFleetPaymentFeed(feed: unknown): FleetEfrWeek | null {
  const body = feed as FleetPaymentFeed;
  const weeks = Array.isArray(body?.weeks) ? body.weeks : [];
  for (let i = weeks.length - 1; i >= 0; i -= 1) {
    const row = weeks[i];
    if (!row?.afs || typeof row.weekStart !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(row.weekStart)) {
      continue;
    }
    const weekNo = wholeCount(row.weekNo);
    if (weekNo == null) continue;
    const mapped = fleetEfrFromAfsSummary(row.afs, { weekStart: row.weekStart, weekNo });
    if (mapped) return mapped;
  }
  return null;
}

type CapacityPlanFeed = {
  from?: string;
  to?: string;
  planSummariesByDate?: Record<string, unknown[]>;
};

function scheduledRoutesForDay(rows: unknown[]): number | null {
  if (!Array.isArray(rows)) return null;
  if (rows.length === 0) return 0;

  let sum = 0;
  let foundNumeric = false;
  for (const row of rows) {
    if (!row || typeof row !== "object") continue;
    const record = row as Record<string, unknown>;
    for (const key of [
      "scheduledRoutes",
      "totalScheduledRoutes",
      "routeCount",
      "routes",
      "dspScheduledRoutes",
    ]) {
      const n = wholeCount(record[key]);
      if (n != null) {
        sum += n;
        foundNumeric = true;
        break;
      }
    }
  }
  if (foundNumeric) return sum;
  return rows.length;
}

function weekdayLabel(iso: string): string {
  const parsed = new Date(`${iso}T12:00:00Z`);
  return parsed.toLocaleDateString("en-US", { weekday: "short", timeZone: "UTC" });
}

export function routeBoardFromCapacityFeed(input: {
  id: string;
  importedAt: string;
  importedByName: string | null;
  station: string;
  feed: unknown;
}): RouteBoard | null {
  const plan = input.feed as CapacityPlanFeed;
  const byDate = plan?.planSummariesByDate;
  if (!byDate || typeof byDate !== "object") return null;

  const dates = Object.keys(byDate).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)).sort();
  if (!dates.length) return null;

  const countsByDate: Record<string, number | null> = {};
  const days: RouteDayView[] = dates.map((date) => {
    const rows = byDate[date];
    const count = Array.isArray(rows) ? scheduledRoutesForDay(rows) : null;
    countsByDate[date] = count;
    const countLabel = count == null ? "No routes" : `${count} routes`;
    return {
      label: weekdayLabel(date),
      date,
      count,
      countLabel,
      target: null,
      overCapacity: false,
    };
  });

  const scheduled = days.map((day) => (day.count == null ? "-" : String(day.count)));
  return {
    id: input.id,
    summary: [
      `Capacity plan API (${input.station})`,
      plan.from && plan.to ? `${plan.from} – ${plan.to}` : null,
      `scheduled ${scheduled.join(", ")}`,
    ]
      .filter(Boolean)
      .join(" · "),
    importedAt: input.importedAt,
    importedByName: input.importedByName,
    authorizedVans: null,
    dated: true,
    days,
    countsByDate,
    laterRoutesNote: null,
  };
}

export function buildRouteBoardFromFeedsCapture(input: {
  id: string;
  rawText: string;
  importedAt: string;
  importedByName: string | null;
}): RouteBoard | null {
  const parsed = parseStoredFeeds(input.rawText);
  const feed = parsed?.feeds?.capacity_plan;
  if (!parsed || !feed) return null;
  return routeBoardFromCapacityFeed({
    id: input.id,
    importedAt: input.importedAt,
    importedByName: input.importedByName,
    station: parsed.station,
    feed,
  });
}

export function rosterAssociateCount(feed: unknown): number | null {
  const body = feed as { associates?: unknown[] };
  return Array.isArray(body?.associates) ? body.associates.length : null;
}

export function safetyRowCount(feed: unknown): number | null {
  const body = feed as { rows?: unknown[] };
  return Array.isArray(body?.rows) ? body.rows.length : null;
}

export function feedsSnapshotSummary(rawText: string): string | null {
  const parsed = parseStoredFeeds(rawText);
  if (!parsed) return null;
  const parts: string[] = [];
  if (parsed.feeds.capacity_plan) parts.push("capacity");
  if (parsed.feeds.weekly_roster) {
    const n = rosterAssociateCount(parsed.feeds.weekly_roster);
    parts.push(n != null ? `${n} roster associates` : "roster");
  }
  if (parsed.feeds.safety_da_daily) {
    const n = safetyRowCount(parsed.feeds.safety_da_daily);
    parts.push(n != null ? `${n} safety rows` : "safety");
  }
  if (parsed.feeds.fleet_payment) parts.push("fleet payment");
  if (!parts.length) return null;
  return `${parsed.station}: ${parts.join(", ")}`;
}

/** Prefer higher per-day route counts; keep newer import metadata when tied. */
export function mergeRouteBoards(primary: RouteBoard, secondary: RouteBoard): RouteBoard {
  const counts = { ...primary.countsByDate };
  for (const [date, value] of Object.entries(secondary.countsByDate)) {
    if (value == null) continue;
    const current = counts[date];
    if (current == null || value > current) counts[date] = value;
  }

  const dayByDate = new Map<string, RouteDayView>();
  for (const day of [...primary.days, ...secondary.days]) {
    if (!day.date) continue;
    const existing = dayByDate.get(day.date);
    const count = counts[day.date] ?? day.count;
    const merged: RouteDayView = {
      label: day.label || existing?.label || weekdayLabel(day.date),
      date: day.date,
      count,
      countLabel: count == null ? "No routes" : `${count} routes`,
      target: existing?.target ?? day.target ?? null,
      overCapacity:
        (existing?.target ?? day.target) != null &&
        count != null &&
        count > (existing?.target ?? day.target)!,
    };
    dayByDate.set(day.date, merged);
  }

  const days = [...dayByDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([, day]) => day);

  const useSecondaryMeta =
    new Date(secondary.importedAt).getTime() > new Date(primary.importedAt).getTime();

  return {
    id: useSecondaryMeta ? secondary.id : primary.id,
    summary: [primary.summary, secondary.summary.includes("Capacity plan API") ? "API capacity merged" : null]
      .filter(Boolean)
      .join(" · "),
    importedAt: useSecondaryMeta ? secondary.importedAt : primary.importedAt,
    importedByName: useSecondaryMeta ? secondary.importedByName : primary.importedByName,
    authorizedVans: primary.authorizedVans ?? secondary.authorizedVans,
    dated: true,
    days,
    countsByDate: counts,
    laterRoutesNote: primary.laterRoutesNote ?? secondary.laterRoutesNote,
  };
}