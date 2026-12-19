import { readCapacityPlan, type AmazonImportItem } from "@/lib/amazon-imports/read";

export type RouteDayView = {
  label: string;
  date: string | null;
  count: number | null;
  countLabel: string;
  target: number | null;
  overCapacity: boolean;
};

export type RouteBoard = {
  id: string;
  summary: string;
  importedAt: string;
  importedByName: string | null;
  authorizedVans: number | null;
  dated: boolean;
  days: RouteDayView[];
  countsByDate: Record<string, number | null>;
  laterRoutesNote: string | null;
};

export type VanMatchRow = {
  vin: string;
  unitNumber: string | null;
  matched: boolean;
  statusLabel: string;
};

export type VanBoard = {
  id: string;
  summary: string;
  importedAt: string;
  importedByName: string | null;
  rows: VanMatchRow[];
  missingCount: number;
  missingUnitNumbers: string[];
};

export type AmazonOperationsSnapshot = {
  routes: RouteBoard | null;
  vans: VanBoard | null;
};

function weekdayDatePattern(): RegExp {
  return /\b(Sun|Mon|Tue|Wed|Thu|Fri|Sat)(?:day)?\b[^\d]{0,16}(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/gi;
}

export function calendarDateKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function asImportItems(value: unknown): AmazonImportItem[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (!item || typeof item !== "object") return [];
    const row = item as Record<string, unknown>;
    if (typeof row.label !== "string") return [];
    return [{
      label: row.label,
      detail: typeof row.detail === "string" ? row.detail : null,
      van: typeof row.van === "string" ? row.van : null,
      plate: typeof row.plate === "string" ? row.plate : null,
      make: typeof row.make === "string" ? row.make : null,
      model: typeof row.model === "string" ? row.model : null,
      year: typeof row.year === "string" ? row.year : null,
      fleetType: typeof row.fleetType === "string" ? row.fleetType : null,
      status: typeof row.status === "string" ? row.status : null,
      ownership: typeof row.ownership === "string" ? row.ownership : null,
      registration: typeof row.registration === "string" ? row.registration : null,
      date: typeof row.date === "string" ? row.date : null,
      driver: typeof row.driver === "string" ? row.driver : null,
    }];
  });
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

function dateKey(
  month: number,
  day: number,
  yearRaw: string | undefined,
  reference: Date
): string | null {
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  let year = reference.getFullYear();
  if (yearRaw) {
    const parsed = Number(yearRaw);
    year = yearRaw.length === 2 ? 2000 + parsed : parsed;
  }

  const valid = (candidateYear: number) => {
    const date = new Date(Date.UTC(candidateYear, month - 1, day));
    return date.getUTCFullYear() === candidateYear && date.getUTCMonth() === month - 1;
  };
  if (!valid(year)) return null;

  if (!yearRaw) {
    const candidate = Date.UTC(year, month - 1, day);
    const ref = Date.UTC(reference.getFullYear(), reference.getMonth(), reference.getDate());
    const diffDays = (candidate - ref) / 86_400_000;
    if (diffDays > 180 && valid(year - 1)) year -= 1;
    else if (diffDays < -180 && valid(year + 1)) year += 1;
  }

  return `${year}-${pad(month)}-${pad(day)}`;
}

function weekdayDates(
  text: string,
  reference: Date
): Array<{ weekday: string; key: string }> {
  const found: Array<{ weekday: string; key: string }> = [];
  for (const match of text.matchAll(weekdayDatePattern())) {
    const key = dateKey(Number(match[2]), Number(match[3]), match[4], reference);
    if (!key) continue;
    const raw = match[1] ?? "";
    found.push({
      weekday: raw.charAt(0).toUpperCase() + raw.slice(1, 3).toLowerCase(),
      key,
    });
  }
  return found;
}

function nearbyDates(
  text: string,
  needed: number,
  reference: Date
): Array<{ weekday: string | null; key: string }> {
  const at = text.toLowerCase().indexOf("total assigned routes");
  const window = at >= 0 ? text.slice(Math.max(0, at - 500), at + 500) : text;
  const found: Array<{ weekday: string | null; key: string }> = [];
  for (const match of window.matchAll(/(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?/g)) {
    const key = dateKey(Number(match[1]), Number(match[2]), match[3], reference);
    if (!key) continue;
    found.push({ weekday: null, key });
    if (found.length === needed) break;
  }
  return found.length === needed ? found : [];
}

function routeCount(detail: string | null): number | null {
  if (!detail || /no routes/i.test(detail)) return null;
  const match = detail.match(/\d+/);
  return match ? Number(match[0]) : null;
}

function authorizedVans(summary: string, rawText: string | null): number | null {
  const source = `${summary}\n${rawText ?? ""}`;
  const match =
    source.match(/Authorized vehicles:\s*(\d+)/i) ??
    source.match(/(\d+)\s+authorized vans/i);
  return match ? Number(match[1]) : null;
}

export function buildRouteBoard(input: {
  id: string;
  summary: string;
  items: AmazonImportItem[];
  rawText: string | null;
  importedAt: string;
  importedByName: string | null;
}): RouteBoard {
  const plan = input.rawText ? readCapacityPlan(input.rawText) : null;
  if (plan) {
    const countsByDate: Record<string, number | null> = {};
    const scheduled = plan.days.map((day) => (day.scheduled == null ? "-" : String(day.scheduled)));
    const days: RouteDayView[] = plan.days.map((day) => {
      countsByDate[day.date] = day.scheduled;
      const countLabel = day.scheduled == null ? "No routes" : `${day.scheduled} routes`;
      return {
        label: day.weekday,
        date: day.date,
        count: day.scheduled,
        countLabel,
        target: day.target,
        overCapacity: day.target != null && day.scheduled != null && day.scheduled > day.target,
      };
    });
    return {
      id: input.id,
      summary: [plan.weekLabel, plan.authorized ? `${plan.authorized} authorized vans` : null, `scheduled ${scheduled.join(", ")}`]
        .filter(Boolean)
        .join(" · "),
      importedAt: input.importedAt,
      importedByName: input.importedByName,
      authorizedVans: plan.authorized,
      dated: true,
      days,
      countsByDate,
      laterRoutesNote: null,
    };
  }

  const reference = new Date(input.importedAt);
  const referenceDate = Number.isNaN(reference.getTime()) ? new Date() : reference;
  const authorized = authorizedVans(input.summary, input.rawText);
  const drafts = input.items.map((item, index) => ({
    label: item.label.trim() || `Day ${index + 1}`,
    count: routeCount(item.detail),
  }));
  const text = input.rawText ?? "";
  const datedCandidates = weekdayDates(text, referenceDate);
  const dates =
    datedCandidates.length === drafts.length
      ? datedCandidates
      : nearbyDates(text, drafts.length, referenceDate);
  const dated = drafts.length > 0 && dates.length === drafts.length;
  const countsByDate: Record<string, number | null> = {};

  const days: RouteDayView[] = drafts.map((draft, index) => {
    const date = dated ? dates[index] : null;
    if (date) countsByDate[date.key] = draft.count;
    const countLabel = draft.count == null ? "No routes" : `${draft.count} routes`;
    return {
      label: date?.weekday ?? draft.label,
      date: date?.key ?? null,
      count: draft.count,
      countLabel,
      target: null,
      overCapacity:
        authorized != null && draft.count != null && draft.count > authorized,
    };
  });

  return {
    id: input.id,
    summary: input.summary,
    importedAt: input.importedAt,
    importedByName: input.importedByName,
    authorizedVans: authorized,
    dated,
    days,
    countsByDate,
    laterRoutesNote: null,
  };
}

/** Keep the higher count when a later Amazon import adds routes for that day. */
export function raiseRouteCounts(latest: RouteBoard, earlier: RouteBoard[]): RouteBoard {
  const counts = { ...latest.countsByDate };
  const addedLater = new Set<string>();

  for (const board of earlier) {
    for (const [date, previous] of Object.entries(board.countsByDate)) {
      if (previous == null || counts[date] === undefined) continue;
      const original = latest.countsByDate[date];
      if (original != null && original > previous) addedLater.add(date);
      const current = counts[date];
      if (current == null || previous > current) counts[date] = previous;
    }
  }

  const days = latest.days.map((day) => {
    if (!day.date || counts[day.date] == null || counts[day.date] === day.count) return day;
    const count = counts[day.date] ?? day.count;
    return {
      ...day,
      count,
      countLabel: count == null ? "No routes" : `${count} routes`,
      overCapacity:
        day.target != null && count != null
          ? count > day.target
          : latest.authorizedVans != null && count != null && count > latest.authorizedVans,
    };
  });

  return {
    ...latest,
    days,
    countsByDate: counts,
    laterRoutesNote:
      addedLater.size > 0 ? "Includes routes Amazon added later in the day." : null,
  };
}

export function routeTargetsFromText(rawText: string | null): Record<string, number> {
  const targets: Record<string, number> = {};
  for (const line of (rawText ?? "").split(/\n/)) {
    const match = line.trim().match(/^(20\d{2}-\d{2}-\d{2})\s+(\d+)$/);
    if (!match) continue;
    targets[match[1]] = Number(match[2]);
  }
  return targets;
}

export function applyRouteTargets(board: RouteBoard, rawText: string | null): RouteBoard {
  const targets = routeTargetsFromText(rawText);
  if (Object.keys(targets).length === 0) return board;
  const days = board.days.map((day) => {
    const target = day.date && targets[day.date] != null ? targets[day.date] : day.target;
    return {
      ...day,
      target,
      overCapacity:
        target != null && day.count != null
          ? day.count > target
          : day.overCapacity,
    };
  });
  return { ...board, days };
}

function fleetStatusLabel(status: string): string {
  switch (status) {
    case "ACTIVE":
      return "In fleet";
    case "GROUNDED_ACTIVE":
    case "GROUNDED_INACTIVE":
      return "Grounded";
    case "OUT_OF_SERVICE":
      return "Out of service";
    case "MAINTENANCE":
      return "In maintenance";
    default:
      return "In fleet";
  }
}

export function buildVanBoard(input: {
  id: string;
  summary: string;
  items: AmazonImportItem[];
  importedAt: string;
  importedByName: string | null;
  vehicles: Array<{ vin: string; unitNumber: string; status: string }>;
}): VanBoard {
  const byVin = new Map(
    input.vehicles.map((vehicle) => [vehicle.vin.trim().toUpperCase(), vehicle])
  );
  const seen = new Set<string>();
  const rows: VanMatchRow[] = [];

  for (const item of input.items) {
    const vin = item.label.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin) || seen.has(vin)) continue;
    seen.add(vin);
    const vehicle = byVin.get(vin);
    rows.push({
      vin,
      unitNumber: vehicle?.unitNumber ?? null,
      matched: Boolean(vehicle),
      statusLabel: vehicle ? fleetStatusLabel(vehicle.status) : "Not in fleet",
    });
  }

  const missing = input.vehicles
    .filter((vehicle) => !seen.has(vehicle.vin.trim().toUpperCase()))
    .map((vehicle) => vehicle.unitNumber)
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  return {
    id: input.id,
    summary: input.summary,
    importedAt: input.importedAt,
    importedByName: input.importedByName,
    rows,
    missingCount: rows.length > 0 ? missing.length : 0,
    missingUnitNumbers: rows.length > 0 ? missing.slice(0, 40) : [],
  };
}
