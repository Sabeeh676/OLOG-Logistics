import { prisma } from "@/lib/prisma";
import { getWeekStart } from "@/lib/shifts/types";

function toDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export type AmazonRosterReservation = {
  date: string;
  status: string;
  serviceTypeName: string;
  startMinutes: number | null;
  durationMinutes: number | null;
};

export type AmazonRosterOverlayDay = {
  date: string;
  reservations: AmazonRosterReservation[];
};

export type AmazonRosterOverlay = {
  weekStart: string;
  station: string | null;
  importedAt: string;
  driverName: string | null;
  days: AmazonRosterOverlayDay[];
  matchNote: string | null;
};

type Associate = {
  driverName?: string;
  driverPersonId?: string;
  driverProviderId?: string;
  employeeId?: string;
  reservations?: Array<{
    date?: string;
    status?: string;
    serviceTypeName?: string;
    startTimeInMinutes?: number;
    durationInMinutes?: number;
  }>;
};

function parseFeedsPayload(rawText: string | null): {
  station?: string;
  feeds?: { weekly_roster?: { associates?: Associate[] } };
} | null {
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as {
      station?: string;
      feeds?: { weekly_roster?: { associates?: Associate[] } };
    };
  } catch {
    return null;
  }
}

function normName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, " ");
}

function pickAssociate(
  associates: Associate[],
  employee: { firstName: string; lastName: string; employeeCode: string | null }
): Associate | null {
  const code = (employee.employeeCode || "").trim().toUpperCase();
  const full = normName(`${employee.firstName} ${employee.lastName}`);

  for (const a of associates) {
    if (code && (a.driverProviderId === code || a.employeeId === code || a.driverPersonId === code)) {
      return a;
    }
  }
  for (const a of associates) {
    const name = normName(String(a.driverName || ""));
    if (name && full && (name === full || name.includes(full) || full.includes(name))) return a;
  }
  return null;
}

export async function loadAmazonRosterOverlay(
  tenantId: string,
  employee: {
    firstName: string;
    lastName: string;
    employeeCode: string | null;
  },
  weekStartInput: string
): Promise<AmazonRosterOverlay | null> {
  const anchor = new Date(weekStartInput);
  const weekStart = getWeekStart(anchor);
  const weekEnd = new Date(weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const from = toDateKey(weekStart);
  const to = toDateKey(weekEnd);

  const row = await prisma.amazonImportCapture.findFirst({
    where: { tenantId, kind: "feeds" },
    orderBy: { createdAt: "desc" },
  });
  if (!row?.rawText) return null;

  const payload = parseFeedsPayload(row.rawText);
  const associates = payload?.feeds?.weekly_roster?.associates ?? [];
  if (!associates.length) return null;

  const match = pickAssociate(associates, employee);
  if (!match) {
    return {
      weekStart: from,
      station: payload?.station ?? null,
      importedAt: row.createdAt.toISOString(),
      driverName: null,
      days: [],
      matchNote: "Could not match your OLOG profile to an Amazon roster associate.",
    };
  }

  const byDay = new Map<string, AmazonRosterReservation[]>();
  for (const r of match.reservations ?? []) {
    const date = String(r.date || "").slice(0, 10);
    if (!date || date < from || date > to) continue;
    const list = byDay.get(date) ?? [];
    list.push({
      date,
      status: String(r.status || ""),
      serviceTypeName: String(r.serviceTypeName || ""),
      startMinutes: typeof r.startTimeInMinutes === "number" ? r.startTimeInMinutes : null,
      durationMinutes: typeof r.durationInMinutes === "number" ? r.durationInMinutes : null,
    });
    byDay.set(date, list);
  }

  const days: AmazonRosterOverlayDay[] = [];
  for (let i = 0; i < 7; i += 1) {
    const d = new Date(weekStart);
    d.setDate(d.getDate() + i);
    const key = toDateKey(d);
    days.push({ date: key, reservations: byDay.get(key) ?? [] });
  }

  return {
    weekStart: from,
    station: payload?.station ?? null,
    importedAt: row.createdAt.toISOString(),
    driverName: match.driverName ?? null,
    days,
    matchNote: null,
  };
}