import { ApiError } from "@/lib/api/errors";
import { findActiveShiftForEmployee } from "@/lib/attendance/active-shift";
import {
  assertValidPunchTransition,
  deriveAttendanceStatus,
  getAllowedPunchActions,
} from "@/lib/attendance/punch-state";
import {
  serializeTimePunch,
  type AttendanceSnapshot,
  type TimePunchRecord,
} from "@/lib/attendance/types";
import type { GeofenceStatus, TimePunchType } from "@/generated/prisma/client";
import { evaluateClockInGeofence } from "@/lib/geofence/validate-punch";
import { notifyOutOfBoundsClockIn } from "@/lib/geofence/notify-out-of-bounds";
import { prisma } from "@/lib/prisma";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import { withTenant } from "@/lib/tenant/context";
import { publishShiftOnClockIn } from "@/lib/scheduling/work-overrides";
import { queueWebhookEvent } from "@/lib/webhooks/dispatch";

const MAX_OFFLINE_PUNCH_AGE_MS = 7 * 24 * 60 * 60 * 1000;

function resolvePunchedAt(clientTimestamp?: string): Date {
  if (!clientTimestamp) return new Date();

  const parsed = new Date(clientTimestamp);
  if (Number.isNaN(parsed.getTime())) return new Date();

  const now = Date.now();
  if (parsed.getTime() > now + 60_000) return new Date();
  if (parsed.getTime() < now - MAX_OFFLINE_PUNCH_AGE_MS) return new Date();

  return parsed;
}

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

export async function getLatestPunch(tenantId: string, employeeId: string) {
  return prisma.timePunch.findFirst({
    where: { tenantId, employeeId },
    orderBy: { punchedAt: "desc" },
  });
}

export async function listPunchesForEmployee(
  tenantId: string,
  employeeId: string,
  options?: { date?: string; limit?: number }
): Promise<TimePunchRecord[]> {
  const limit = options?.limit ?? 50;
  const where: {
    tenantId: string;
    employeeId: string;
    punchedAt?: { gte: Date; lte: Date };
  } = { tenantId, employeeId };

  if (options?.date) {
    const day = new Date(`${options.date}T12:00:00`);
    where.punchedAt = {
      gte: startOfDay(day),
      lte: endOfDay(day),
    };
  }

  const punches = await prisma.timePunch.findMany({
    where,
    orderBy: { punchedAt: "desc" },
    take: limit,
  });

  return punches.map(serializeTimePunch);
}

function todayDateParam(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export async function getAttendanceSnapshot(
  tenantId: string,
  employeeId: string,
  options?: { date?: string }
): Promise<AttendanceSnapshot> {
  const date = options?.date ?? todayDateParam();
  const [lastPunch, punches, activeShift] = await Promise.all([
    getLatestPunch(tenantId, employeeId),
    listPunchesForEmployee(tenantId, employeeId, {
      date,
      limit: 30,
    }),
    findActiveShiftForEmployee(tenantId, employeeId),
  ]);

  const status = deriveAttendanceStatus(lastPunch);

  return {
    status,
    allowedActions: getAllowedPunchActions(status),
    lastPunch: lastPunch ? serializeTimePunch(lastPunch) : null,
    punches,
    activeShift: activeShift
      ? {
          id: activeShift.id,
          startTime: activeShift.startTime.toISOString(),
          endTime: activeShift.endTime.toISOString(),
          location: activeShift.locationName,
        }
      : null,
  };
}

export async function createTimePunch(input: {
  tenantId: string;
  userId: string;
  employeeId: string;
  type: TimePunchType;
  latitude?: number;
  longitude?: number;
  shiftId?: string;
  punchedAt?: string;
  clientRequestId?: string;
}) {
  if (input.clientRequestId) {
    const existing = await prisma.timePunch.findFirst({
      where: {
        tenantId: input.tenantId,
        employeeId: input.employeeId,
        clientRequestId: input.clientRequestId,
      },
    });
    if (existing) {
      return serializeTimePunch(existing);
    }
  }

  const lastPunch = await getLatestPunch(input.tenantId, input.employeeId);
  const status = deriveAttendanceStatus(lastPunch);
  assertValidPunchTransition(status, input.type);

  let shiftId = input.shiftId ?? null;

  if (shiftId) {
    const shift = await prisma.shift.findFirst({
      where: {
        id: shiftId,
        tenantId: input.tenantId,
        employeeId: input.employeeId,
      },
    });
    if (!shift) {
      throw new ApiError(400, "Shift not found or not assigned to you.");
    }
  } else if (input.type === "CLOCK_IN") {
    const activeShift = await findActiveShiftForEmployee(
      input.tenantId,
      input.employeeId
    );
    shiftId = activeShift?.id ?? null;
  } else if (lastPunch?.shiftId) {
    shiftId = lastPunch.shiftId;
  }

  let geofenceStatus: GeofenceStatus | null = null;
  let distanceMeters: number | null = null;

  if (input.type === "CLOCK_IN") {
    const settings = await getTenantSettings(input.tenantId);
    const hasGps =
      input.latitude != null && input.longitude != null;

    if (!settings.allowMobileClockIn && hasGps) {
      throw new ApiError(
        403,
        "Mobile GPS clock-in is disabled by company policy. Contact your administrator."
      );
    }

    const geofence = await evaluateClockInGeofence({
      tenantId: input.tenantId,
      shiftId,
      latitude: input.latitude,
      longitude: input.longitude,
    });

    geofenceStatus = geofence.status;
    distanceMeters = geofence.distanceMeters;

    if (geofence.status === "OUT_OF_BOUNDS") {
      const blocked = settings.blockOutOfBounds;

      void notifyOutOfBoundsClockIn({
        tenantId: input.tenantId,
        employeeId: input.employeeId,
        locationName: geofence.locationName,
        distanceMeters: geofence.distanceMeters,
        allowedRadiusMeters: geofence.allowedRadiusMeters,
        blocked,
      });

      if (blocked) {
        throw new ApiError(
          403,
          "Clock-in blocked: You are outside the allowed depot radius."
        );
      }
    }
  }

  const punch = await prisma.timePunch.create({
    data: withTenant(input.tenantId, {
      userId: input.userId,
      employeeId: input.employeeId,
      shiftId,
      type: input.type,
      punchedAt: resolvePunchedAt(input.punchedAt),
      clientRequestId: input.clientRequestId ?? null,
      latitude: input.latitude ?? null,
      longitude: input.longitude ?? null,
      geofenceStatus,
      distanceMeters,
    }),
  });

  if (input.type === "CLOCK_IN") {
    await publishShiftOnClockIn(input.tenantId, shiftId, input.userId);
  }

  const serialized = serializeTimePunch(punch);

  queueWebhookEvent(input.tenantId, "punch.recorded", {
    punchId: serialized.id,
    employeeId: serialized.employeeId,
    type: serialized.type,
    punchedAt: serialized.punchedAt,
    shiftId: serialized.shiftId,
    geofenceStatus: serialized.geofenceStatus,
  });

  return serialized;
}

export async function getTimePunchById(
  tenantId: string,
  punchId: string,
  employeeId: string
) {
  const punch = await prisma.timePunch.findFirst({
    where: { id: punchId, tenantId, employeeId },
  });

  if (!punch) {
    throw new ApiError(404, "Time punch not found.");
  }

  return serializeTimePunch(punch);
}
