import { prisma } from "@/lib/prisma";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { readItinerariesPayload, type ItineraryRow } from "@/lib/amazon-imports/itineraries-workbook";
import { formatMealMinutes, normalizeRouteCode, routeCodeInText } from "@/lib/amazon-imports/meal-gap";
import { readLoadOutTimecardPayload } from "@/lib/amazon-imports/load-out-timecard-workbook";
import { readTodayRoutesPayload, type TodayRouteRow } from "@/lib/amazon-imports/routes-workbook";
import { asItemsFromUnknown } from "@/lib/amazon-imports/service";
import { addDaysToDateKey, dateKeyInTimeZone, zonedDateTimeToUtc } from "@/lib/time-zone";

const STATION_TIME_ZONE = "America/New_York";

export type LoadOutRow = {
  driver: string;
  route: string;
  stops: number | null;
  packages: number | null;
  plannedDeparture: string | null;
  durationMinutes: number | null;
  serviceType: string | null;
  progress: string | null;
  stopsComplete: number | null;
  role: string | null;
  wave: string | null;
  timeIn: string | null;
  timeOut: string | null;
  lastStop: string | null;
  returnTime: string | null;
  stopsPerHour: number | null;
  vanType: string | null;
  van: string | null;
  dvicLabel: string | null;
  mealGapLabel: string | null;
  amazonMealLabel: string | null;
  scheduled: boolean;
};

export type LoadOutScheduledRow = {
  name: string;
  role: string | null;
  wave: string | null;
  timeIn: string | null;
  timeOut: string | null;
};

export type LoadOutSyncJob = {
  id: "routes" | "dvic" | "endOfDay" | "mealBreaks";
  title: string;
  hint: string;
  status: string;
  importedAt: string | null;
};

export type LoadOutBanner = {
  text: string;
};

export type LoadOutManualImport = {
  id: "routes" | "itineraries" | "timecard";
  title: string;
  status: string;
  importedAt: string | null;
};

export type LoadOutBoard = {
  importedAt: string | null;
  summary: string | null;
  date: string | null;
  banners: LoadOutBanner[];
  onRoute: number;
  wave1: number;
  wave2: number;
  noRoute: number;
  scheduledNotOnBoard: number;
  rows: LoadOutRow[];
  missing: LoadOutScheduledRow[];
  jobs: LoadOutSyncJob[];
  manualImports: LoadOutManualImport[];
};

function nameKey(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

function roleLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function clockLabel(value: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: STATION_TIME_ZONE,
    hour: "numeric",
    minute: "2-digit",
  }).format(value);
}

function waveLabel(index: number): string {
  return `Wave ${index + 1}`;
}

function vanTypeFromService(serviceType: string | null): string | null {
  if (!serviceType) return null;
  if (/extra large|x-large/i.test(serviceType)) return "X-Large";
  if (/large van|large/i.test(serviceType)) return "Large";
  return serviceType;
}

function routeCodeFromMealItem(label: string, detail: string | null | undefined): string | null {
  const fromDetail = detail?.trim();
  if (fromDetail && /^[A-Z]{1,3}\d{1,4}$/i.test(fromDetail)) {
    return normalizeRouteCode(fromDetail);
  }
  return routeCodeInText(label) ?? (detail ? routeCodeInText(detail) : null);
}

function vanLookupKeys(van: string | null | undefined): string[] {
  if (!van?.trim()) return [];
  const upper = van.trim().toUpperCase();
  const keys = new Set<string>([upper]);
  if (upper.length >= 6) keys.add(upper.slice(-6));
  if (upper.length >= 8) keys.add(upper.slice(-8));
  if (upper.length === 17) {
    keys.add(upper.slice(-6));
    keys.add(upper.slice(-8));
  }
  return [...keys];
}

export async function loadLoadOutBoard(tenantId: string): Promise<LoadOutBoard> {
  const today = dateKeyInTimeZone(new Date(), STATION_TIME_ZONE);
  const dayStart = zonedDateTimeToUtc(today, 0, STATION_TIME_ZONE);
  const dayEnd = zonedDateTimeToUtc(addDaysToDateKey(today, 1), 0, STATION_TIME_ZONE);

  const [routesCapture, itinerariesCapture, timecardCapture, dvicRows, mealCapture, punches, published, assigned] =
    await Promise.all([
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "routes", pageTitle: "Today routes" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, rawText: true, createdAt: true },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "routes", pageTitle: "Today itineraries" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, rawText: true, createdAt: true, itemCount: true },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "routes", pageTitle: "Load out timecard" },
      orderBy: { createdAt: "desc" },
      select: { summary: true, rawText: true, createdAt: true },
    }),
    prisma.amazonImportCapture.findMany({
      where: { tenantId, kind: "dvic" },
      orderBy: { createdAt: "desc" },
      take: 8,
      select: { items: true, createdAt: true, summary: true, pageTitle: true },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "meal_break", pageTitle: "Scan gaps" },
      orderBy: { createdAt: "desc" },
      select: { items: true, createdAt: true, summary: true },
    }),
    prisma.timePunch.findMany({
      where: {
        tenantId,
        punchedAt: { gte: dayStart, lt: dayEnd },
        type: { in: ["CLOCK_IN", "CLOCK_OUT"] },
      },
      select: {
        type: true,
        punchedAt: true,
        employee: { select: { firstName: true, lastName: true } },
      },
      orderBy: { punchedAt: "asc" },
    }),
    prisma.shift.findMany({
      where: {
        tenantId,
        startTime: { gte: dayStart, lt: dayEnd },
        status: { not: "CANCELLED" },
        publishedAt: { not: null },
        employeeId: { not: null },
      },
      select: {
        startTime: true,
        endTime: true,
        employee: { select: { firstName: true, lastName: true, jobRole: true } },
      },
      orderBy: { startTime: "asc" },
    }),
    prisma.shift.findMany({
      where: {
        tenantId,
        startTime: { gte: dayStart, lt: dayEnd },
        status: { not: "CANCELLED" },
        employeeId: { not: null },
      },
      select: {
        startTime: true,
        endTime: true,
        employee: { select: { firstName: true, lastName: true, jobRole: true } },
      },
      orderBy: { startTime: "asc" },
    }),
    ]);

  const shifts = published.length > 0 ? published : assigned;
  const startKeys = [...new Set(shifts.map((shift) => shift.startTime.toISOString()))].sort();
  const waveByStart = new Map(startKeys.map((start, index) => [start, waveLabel(index)]));

  const scheduled = shifts.flatMap((shift) => {
    if (!shift.employee) return [];
    const name = `${shift.employee.firstName} ${shift.employee.lastName}`.trim();
    if (!name) return [];
    return [
      {
        name,
        key: nameKey(name),
        role: roleLabel(shift.employee.jobRole),
        wave: waveByStart.get(shift.startTime.toISOString()) ?? null,
        timeIn: clockLabel(shift.startTime),
        timeOut: clockLabel(shift.endTime),
      },
    ];
  });
  const scheduledByName = new Map(scheduled.map((row) => [row.key, row]));

  const timecardRows = readLoadOutTimecardPayload(timecardCapture?.rawText);
  const timecardByName = new Map(
    (timecardRows?.rows ?? []).map((row) => [nameKey(row.driver), { timeIn: row.timeIn, timeOut: row.timeOut }])
  );
  const punchByName = new Map<string, { timeIn: string | null; timeOut: string | null }>();
  for (const punch of punches) {
    if (!punch.employee) continue;
    const key = nameKey(`${punch.employee.firstName} ${punch.employee.lastName}`);
    const entry = punchByName.get(key) ?? { timeIn: null, timeOut: null };
    if (punch.type === "CLOCK_IN" && !entry.timeIn) entry.timeIn = clockLabel(punch.punchedAt);
    if (punch.type === "CLOCK_OUT") entry.timeOut = clockLabel(punch.punchedAt);
    punchByName.set(key, entry);
  }

  const payload = readTodayRoutesPayload(routesCapture?.rawText);
  const itineraries = readItinerariesPayload(itinerariesCapture?.rawText);
  const itineraryByRoute = new Map((itineraries?.rows ?? []).map((row) => [row.route.toUpperCase(), row]));
  const itineraryByDriver = new Map((itineraries?.rows ?? []).map((row) => [nameKey(row.driver), row]));

  const dvicToday = dvicRows.flatMap((capture) =>
    buildDvicTimeRows(asItemsFromUnknown(capture.items)).filter((row) => !row.date || row.date === today)
  );
  const dvicByDriver = new Map<string, string>();
  const dvicByVan = new Map<string, string>();
  for (const row of dvicToday) {
    const label = `${row.trip} ${row.durationLabel}`.trim();
    if (row.driver) dvicByDriver.set(nameKey(row.driver), label);
    for (const key of vanLookupKeys(row.van)) {
      dvicByVan.set(key, label);
    }
  }

  const mealByRoute = new Map<string, { gap: string | null; amazon: string | null }>();
  for (const item of asItemsFromUnknown(mealCapture?.items)) {
    const route = routeCodeFromMealItem(item.label, item.detail);
    if (!route) continue;
    mealByRoute.set(route, {
      gap: formatMealMinutes(item.mealGapMinutes),
      amazon: formatMealMinutes(item.amazonMealMinutes),
    });
  }

  const sourceRows: TodayRouteRow[] =
    payload?.rows ??
    (itineraries?.rows ?? []).map((row) => ({
      driver: row.driver,
      route: row.route,
      stops: row.stops,
      packages: row.packages,
      plannedDeparture: null,
      durationMinutes: null,
      serviceType: row.serviceType,
      progress: row.progress,
      stopsComplete: null,
    }));
  const onBoard = new Set(sourceRows.map((row) => nameKey(row.driver)));

  const rows: LoadOutRow[] = sourceRows.map((row) => {
    const driverKey = nameKey(row.driver);
    const match = scheduledByName.get(driverKey);
    const timecard = timecardByName.get(driverKey);
    const punch = punchByName.get(driverKey);
    const itinerary: ItineraryRow | undefined =
      itineraryByRoute.get(row.route.toUpperCase()) ?? itineraryByDriver.get(nameKey(row.driver));
    const van = itinerary?.van ?? null;
    let dvic = dvicByDriver.get(nameKey(row.driver)) ?? null;
    if (!dvic && van) {
      for (const key of vanLookupKeys(van)) {
        const hit = dvicByVan.get(key);
        if (hit) {
          dvic = hit;
          break;
        }
      }
    }
    const meal = mealByRoute.get(normalizeRouteCode(row.route));
    return {
      ...row,
      progress: itinerary?.progress ?? row.progress,
      stops: itinerary?.stops ?? row.stops,
      packages: itinerary?.packages ?? row.packages,
      serviceType: itinerary?.serviceType ?? row.serviceType,
      role: match?.role ?? null,
      wave: match?.wave ?? null,
      timeIn: timecard?.timeIn ?? punch?.timeIn ?? match?.timeIn ?? null,
      timeOut: timecard?.timeOut ?? punch?.timeOut ?? match?.timeOut ?? null,
      lastStop: itinerary?.lastStop ?? null,
      returnTime: itinerary?.returnTime ?? null,
      stopsPerHour: itinerary?.stopsPerHour ?? null,
      vanType: itinerary?.vanType ?? vanTypeFromService(itinerary?.serviceType ?? row.serviceType),
      van,
      dvicLabel: dvic,
      mealGapLabel: meal?.gap ?? null,
      amazonMealLabel: meal?.amazon ?? null,
      scheduled: Boolean(match),
    };
  });

  const missing = scheduled
    .filter((row) => !onBoard.has(row.key))
    .map((row) => ({
      name: row.name,
      role: row.role,
      wave: row.wave,
      timeIn: row.timeIn,
      timeOut: row.timeOut,
    }));

  const lastStopCount = rows.filter((row) => row.lastStop).length;
  const mealCount = rows.filter((row) => row.mealGapLabel || row.amazonMealLabel).length;
  const savedMealCount = mealByRoute.size;
  const dvicCount = dvicToday.length;

  const banners: LoadOutBanner[] = [];
  if (routesCapture) banners.push({ text: "Routes ready — review the import preview." });
  if (dvicRows[0]) {
    banners.push({
      text: dvicCount > 0 ? "DVIC sync complete." : "DVIC sync complete — no rows returned.",
    });
  }
  if (savedMealCount > 0 && mealCount === 0) {
    banners.push({
      text: `Meal scans saved for ${savedMealCount} route${savedMealCount === 1 ? "" : "s"} — none match today's route codes. Run Meal breaks sync after routes.`,
    });
  } else if (savedMealCount > mealCount && mealCount > 0) {
    banners.push({
      text: `Meal scans on ${mealCount} of ${savedMealCount} scanned routes match today's board.`,
    });
  }

  return {
    importedAt: routesCapture?.createdAt.toISOString() ?? itinerariesCapture?.createdAt.toISOString() ?? null,
    summary: routesCapture?.summary ?? itinerariesCapture?.summary ?? null,
    date: today,
    banners,
    onRoute: rows.length,
    wave1: rows.filter((row) => row.wave === "Wave 1").length,
    wave2: rows.filter((row) => row.wave === "Wave 2").length,
    noRoute: rows.filter((row) => !row.route).length,
    scheduledNotOnBoard: missing.length,
    rows,
    missing,
    jobs: [
      {
        id: "routes",
        title: "Routes",
        hint: "Pull today's routes from Amazon",
        status: routesCapture ? routesCapture.summary : "No routes file yet.",
        importedAt: routesCapture?.createdAt.toISOString() ?? null,
      },
      {
        id: "dvic",
        title: "DVIC",
        hint: "Today's inspection (DVIC) durations",
        status:
          dvicCount > 0
            ? `${dvicCount} inspection${dvicCount === 1 ? "" : "s"} saved for today.`
            : "No DVIC rows returned for today.",
        importedAt: dvicRows[0]?.createdAt.toISOString() ?? null,
      },
      {
        id: "endOfDay",
        title: "End of day",
        hint: "Last Stop + Stops/Hr from the itineraries file",
        status: itinerariesCapture
          ? lastStopCount > 0
            ? `${itinerariesCapture.itemCount} itineraries. ${lastStopCount} with a last stop.`
            : `${itinerariesCapture.itemCount} itineraries. Last stop is not in this file yet.`
          : "No itineraries file yet.",
        importedAt: itinerariesCapture?.createdAt.toISOString() ?? null,
      },
      {
        id: "mealBreaks",
        title: "Meal breaks",
        hint: "Import packages + score breaks",
        status:
          mealCount > 0
            ? `${mealCount} route${mealCount === 1 ? "" : "s"} with a meal-break reading.`
            : savedMealCount > 0
              ? `${savedMealCount} scan-gap reading${savedMealCount === 1 ? "" : "s"} saved. None match today's board yet.`
              : "No package-scan meal breaks yet.",
        importedAt: mealCapture?.createdAt.toISOString() ?? null,
      },
    ],
    manualImports: [
      {
        id: "routes",
        title: "Routes file",
        status: routesCapture?.summary ?? "No routes file yet.",
        importedAt: routesCapture?.createdAt.toISOString() ?? null,
      },
      {
        id: "itineraries",
        title: "Itineraries file",
        status: itinerariesCapture?.summary ?? "No itineraries file yet.",
        importedAt: itinerariesCapture?.createdAt.toISOString() ?? null,
      },
      {
        id: "timecard",
        title: "Timecard file",
        status: timecardCapture?.summary ?? "No timecard file yet.",
        importedAt: timecardCapture?.createdAt.toISOString() ?? null,
      },
    ],
  };
}

export function formatStopsPerHour(value: number | null): string | null {
  if (value == null || !Number.isFinite(value)) return null;
  return `${value} / hr`;
}
