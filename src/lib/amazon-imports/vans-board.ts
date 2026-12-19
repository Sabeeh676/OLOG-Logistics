import { prisma } from "@/lib/prisma";
import { asImportItems } from "@/lib/amazon-imports/operations";
import { buildDvicTimeRows } from "@/lib/amazon-imports/dvic";
import { asItemsFromUnknown, readFleetEfr, type FleetEfrWeek } from "@/lib/amazon-imports/service";
import { dateKeyInTimeZone } from "@/lib/time-zone";

export type VanAssetRow = {
  vin: string;
  van: string;
  type: string;
  plate: string;
  makeModel: string;
  status: string;
  registration: string;
  registrationAlert: boolean;
  ownership: string;
  matched: boolean;
  unitNumber: string | null;
};

export type VanCount = {
  label: string;
  count: number;
};

export type VanChecklistDay = {
  date: string;
  label: string;
};

export type VanChecklistRow = {
  van: string;
  days: Array<{ date: string; pre: boolean; post: boolean }>;
};

export type VansBoard = {
  importedAt: string | null;
  summary: string | null;
  total: number;
  active: number;
  grounded: number;
  registrationAlerts: number;
  rows: VanAssetRow[];
  byType: VanCount[];
  byOwnership: VanCount[];
  efr: FleetEfrWeek | null;
  efrImportedAt: string | null;
  checklistDays: VanChecklistDay[];
  checklist: VanChecklistRow[];
  preShiftComplete: number;
  postShiftComplete: number;
  vansInspected: number;
};

function importerName(row: {
  importedBy: { email: string; employee: { firstName: string; lastName: string } | null } | null;
}): string | null {
  const importer = row.importedBy;
  if (importer?.employee) {
    return `${importer.employee.firstName} ${importer.employee.lastName}`.trim();
  }
  return importer?.email ?? null;
}

function makeModel(item: { make?: string | null; model?: string | null; year?: string | null }): string {
  const name = [item.make, item.model].filter(Boolean).join(" ").trim();
  if (!name) return "—";
  return item.year ? `${name} (${item.year})` : name;
}

function registrationState(value: string | null | undefined, today: string): { label: string; alert: boolean } {
  if (!value) return { label: "—", alert: false };
  const expiry = value.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(expiry)) return { label: value, alert: false };
  if (expiry < today) return { label: "Expired", alert: true };
  const days = Math.round((Date.parse(`${expiry}T12:00:00Z`) - Date.parse(`${today}T12:00:00Z`)) / 86400000);
  if (days <= 90) return { label: "Expiring", alert: true };
  return { label: "OK", alert: false };
}

function countBy(rows: VanAssetRow[], key: "type" | "ownership"): VanCount[] {
  const counts = new Map<string, number>();
  for (const row of rows) {
    const label = row[key] || "Unknown";
    counts.set(label, (counts.get(label) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function weekdayLabel(date: string): string {
  const parsed = new Date(`${date}T12:00:00Z`);
  return parsed.toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export async function loadVansBoard(tenantId: string): Promise<VansBoard> {
  const [roster, efrRow, dvicRow, vehicles] = await Promise.all([
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "fleet", itemCount: { gt: 0 } },
      orderBy: { createdAt: "desc" },
      include: {
        importedBy: { select: { email: true, employee: { select: { firstName: true, lastName: true } } } },
      },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "fleet", pageTitle: "Weekly EFR" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.amazonImportCapture.findFirst({
      where: { tenantId, kind: "dvic" },
      orderBy: { createdAt: "desc" },
    }),
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      select: { vin: true, unitNumber: true },
    }),
  ]);

  const today = dateKeyInTimeZone(new Date(), "America/New_York");
  const byVin = new Map(vehicles.map((vehicle) => [vehicle.vin.trim().toUpperCase(), vehicle.unitNumber]));
  const items = roster ? asImportItems(roster.items) : [];
  const rows: VanAssetRow[] = items.flatMap((item) => {
    const vin = item.label.trim().toUpperCase();
    if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(vin)) return [];
    const registration = registrationState(item.registration || item.date, today);
    const unitNumber = byVin.get(vin) ?? null;
    return [{
      vin,
      van: item.van?.trim() || unitNumber || vin,
      type: item.fleetType?.trim() || "—",
      plate: item.plate?.trim() || "—",
      makeModel: makeModel(item),
      status: item.status?.trim() || "Active",
      registration: registration.label,
      registrationAlert: registration.alert,
      ownership: item.ownership?.trim() || "Unknown",
      matched: Boolean(unitNumber),
      unitNumber,
    }];
  });

  const dvicItems = dvicRow ? asItemsFromUnknown(dvicRow.items) : [];
  const dvicRows = buildDvicTimeRows(dvicItems);
  const daySet = new Set<string>();
  for (const row of dvicRows) {
    if (row.date && /^\d{4}-\d{2}-\d{2}$/.test(row.date)) daySet.add(row.date);
  }
  const checklistDays = [...daySet].sort().slice(-7).map((date) => ({ date, label: weekdayLabel(date) }));
  const vans = [...new Set(rows.map((row) => row.van))];
  const checklist: VanChecklistRow[] = vans.map((van) => ({
    van,
    days: checklistDays.map((day) => {
      const hits = dvicRows.filter((row) => row.van === van && row.date === day.date);
      return {
        date: day.date,
        pre: hits.some((row) => /pre/i.test(row.trip)),
        post: hits.some((row) => /post/i.test(row.trip)),
      };
    }),
  }));
  const latestDay = checklistDays[checklistDays.length - 1]?.date;
  const latest = latestDay ? dvicRows.filter((row) => row.date === latestDay) : [];
  const inspected = new Set(latest.map((row) => row.van).filter(Boolean));
  const pre = latest.filter((row) => /pre/i.test(row.trip)).length;
  const post = latest.filter((row) => /post/i.test(row.trip)).length;

  let efr: FleetEfrWeek | null = null;
  if (efrRow?.rawText) {
    try {
      efr = readFleetEfr(JSON.parse(efrRow.rawText));
    } catch {
      efr = null;
    }
  }

  return {
    importedAt: roster?.createdAt.toISOString() ?? null,
    summary: roster
      ? `${roster.summary}${importerName(roster) ? ` Imported by ${importerName(roster)}.` : ""}`
      : null,
    total: rows.length,
    active: rows.filter((row) => row.status === "Active").length,
    grounded: rows.filter((row) => row.status === "Grounded").length,
    registrationAlerts: rows.filter((row) => row.registrationAlert).length,
    rows,
    byType: countBy(rows, "type"),
    byOwnership: countBy(rows, "ownership"),
    efr,
    efrImportedAt: efrRow?.createdAt.toISOString() ?? null,
    checklistDays,
    checklist,
    preShiftComplete: latest.length ? Math.round((pre / Math.max(rows.length, 1)) * 100) : 0,
    postShiftComplete: latest.length ? Math.round((post / Math.max(rows.length, 1)) * 100) : 0,
    vansInspected: inspected.size,
  };
}
