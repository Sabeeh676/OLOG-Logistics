import { ApiError } from "@/lib/api/errors";
import { getLatestPunch } from "@/lib/attendance/service";
import { deriveAttendanceStatus } from "@/lib/attendance/punch-state";
import { formatFullName } from "@/lib/employees/types";
import { listOnShiftEmployeeIds } from "@/lib/gps/on-shift";
import {
  LIVE_GPS_STALE_MINUTES,
  LOCATION_PING_MIN_INTERVAL_MS,
  type LiveDriverRecord,
  type LocationHistoryRecord,
} from "@/lib/gps/types";
import { prisma } from "@/lib/prisma";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import { withTenant } from "@/lib/tenant/context";

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

export async function recordEmployeeLocationPing(input: {
  tenantId: string;
  userId: string;
  employeeId: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  heading?: number | null;
  speed?: number | null;
  shiftId?: string | null;
  recordedAt?: Date;
}): Promise<{ accepted: boolean; throttled?: boolean }> {
  const settings = await getTenantSettings(input.tenantId);
  if (!settings.liveGpsEnabled) {
    throw new ApiError(403, "Live GPS tracking is disabled for this company.");
  }

  const lastPunch = await getLatestPunch(input.tenantId, input.employeeId);
  const status = deriveAttendanceStatus(lastPunch);
  if (status === "CLOCKED_OUT") {
    throw new ApiError(409, "Location tracking is only available while clocked in.");
  }

  const recordedAt = input.recordedAt ?? new Date();

  const recent = await prisma.employeeLocationPing.findFirst({
    where: { tenantId: input.tenantId, employeeId: input.employeeId },
    orderBy: { recordedAt: "desc" },
    select: { recordedAt: true },
  });

  if (
    recent &&
    recordedAt.getTime() - recent.recordedAt.getTime() <
      LOCATION_PING_MIN_INTERVAL_MS
  ) {
    return { accepted: false, throttled: true };
  }

  await prisma.employeeLocationPing.create({
    data: withTenant(input.tenantId, {
      employeeId: input.employeeId,
      userId: input.userId,
      shiftId: input.shiftId ?? lastPunch?.shiftId ?? null,
      latitude: input.latitude,
      longitude: input.longitude,
      accuracy: input.accuracy ?? null,
      heading: input.heading ?? null,
      speed: input.speed ?? null,
      recordedAt,
    }),
  });

  return { accepted: true };
}

export async function getLiveDriverLocations(
  tenantId: string,
  now = new Date()
): Promise<LiveDriverRecord[]> {
  const settings = await getTenantSettings(tenantId);
  if (!settings.liveGpsEnabled) {
    return [];
  }

  const onShift = await listOnShiftEmployeeIds(tenantId, now);
  if (onShift.length === 0) return [];

  const employeeIds = onShift.map((row) => row.employeeId);
  const staleCutoff = new Date(
    now.getTime() - LIVE_GPS_STALE_MINUTES * 60 * 1000
  );

  const [employees, pings, shifts] = await Promise.all([
    prisma.employee.findMany({
      where: { tenantId, id: { in: employeeIds }, isActive: true },
      select: {
        id: true,
        employeeCode: true,
        firstName: true,
        lastName: true,
      },
    }),
    prisma.employeeLocationPing.findMany({
      where: {
        tenantId,
        employeeId: { in: employeeIds },
        recordedAt: { gte: staleCutoff },
      },
      orderBy: { recordedAt: "desc" },
    }),
    prisma.shift.findMany({
      where: {
        tenantId,
        id: {
          in: onShift
            .map((row) => row.shiftId)
            .filter((id): id is string => Boolean(id)),
        },
      },
      select: { id: true, locationName: true },
    }),
  ]);

  const employeeById = new Map(employees.map((row) => [row.id, row]));
  const shiftById = new Map(shifts.map((row) => [row.id, row]));
  const latestPingByEmployee = new Map<string, (typeof pings)[number]>();

  for (const ping of pings) {
    if (!latestPingByEmployee.has(ping.employeeId)) {
      latestPingByEmployee.set(ping.employeeId, ping);
    }
  }

  const results: LiveDriverRecord[] = [];

  for (const row of onShift) {
    const employee = employeeById.get(row.employeeId);
    const ping = latestPingByEmployee.get(row.employeeId);
    if (!employee || !ping) continue;

    const shift = row.shiftId ? shiftById.get(row.shiftId) : null;
    const stale =
      now.getTime() - ping.recordedAt.getTime() >
      LIVE_GPS_STALE_MINUTES * 60 * 1000;

    results.push({
      employeeId: employee.id,
      employeeCode: employee.employeeCode,
      name: formatFullName(employee.firstName, employee.lastName),
      status: row.status === "ON_BREAK" ? "ON_BREAK" : "WORKING",
      shiftId: row.shiftId,
      shiftLocation: shift?.locationName ?? null,
      latitude: ping.latitude,
      longitude: ping.longitude,
      accuracy: ping.accuracy,
      recordedAt: ping.recordedAt.toISOString(),
      stale,
    });
  }

  return results.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getEmployeeLocationHistory(input: {
  tenantId: string;
  employeeId: string;
  date: string;
}): Promise<LocationHistoryRecord | null> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: {
      id: true,
      employeeCode: true,
      firstName: true,
      lastName: true,
    },
  });

  if (!employee) return null;

  const day = new Date(`${input.date}T12:00:00`);
  const pings = await prisma.employeeLocationPing.findMany({
    where: {
      tenantId: input.tenantId,
      employeeId: input.employeeId,
      recordedAt: {
        gte: startOfDay(day),
        lte: endOfDay(day),
      },
    },
    orderBy: { recordedAt: "asc" },
    select: {
      latitude: true,
      longitude: true,
      accuracy: true,
      recordedAt: true,
    },
  });

  return {
    employeeId: employee.id,
    employeeCode: employee.employeeCode,
    name: formatFullName(employee.firstName, employee.lastName),
    points: pings.map((ping) => ({
      latitude: ping.latitude,
      longitude: ping.longitude,
      accuracy: ping.accuracy,
      recordedAt: ping.recordedAt.toISOString(),
    })),
  };
}
