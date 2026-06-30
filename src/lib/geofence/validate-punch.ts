import type { GeofenceStatus } from "@/generated/prisma/client";
import { haversineDistanceMeters } from "@/lib/geofence/haversine";
import { prisma } from "@/lib/prisma";

export type GeofenceEvaluation = {
  status: GeofenceStatus;
  distanceMeters: number | null;
  locationName: string | null;
  allowedRadiusMeters: number;
};

export async function evaluateClockInGeofence(input: {
  tenantId: string;
  shiftId: string | null;
  latitude?: number;
  longitude?: number;
}): Promise<GeofenceEvaluation> {
  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId: input.tenantId },
    select: { clockInRadius: true },
  });
  const allowedRadiusMeters = settings?.clockInRadius ?? 150;

  if (!input.shiftId) {
    return {
      status: "NOT_APPLICABLE",
      distanceMeters: null,
      locationName: null,
      allowedRadiusMeters,
    };
  }

  const shift = await prisma.shift.findFirst({
    where: { id: input.shiftId, tenantId: input.tenantId },
    select: {
      locationName: true,
      location: {
        select: {
          name: true,
          latitude: true,
          longitude: true,
          geofenceRadiusMeters: true,
        },
      },
    },
  });

  let location = shift?.location ?? null;
  if (!location && shift?.locationName) {
    location = await prisma.location.findFirst({
      where: {
        tenantId: input.tenantId,
        name: shift.locationName,
        isActive: true,
      },
      select: {
        name: true,
        latitude: true,
        longitude: true,
        geofenceRadiusMeters: true,
      },
    });
  }
  if (!location) {
    return {
      status: "NOT_APPLICABLE",
      distanceMeters: null,
      locationName: null,
      allowedRadiusMeters,
    };
  }

  if (location.latitude == null || location.longitude == null) {
    return {
      status: "LOCATION_UNKNOWN",
      distanceMeters: null,
      locationName: location.name,
      allowedRadiusMeters:
        location.geofenceRadiusMeters ?? allowedRadiusMeters,
    };
  }

  if (input.latitude == null || input.longitude == null) {
    return {
      status: "LOCATION_UNKNOWN",
      distanceMeters: null,
      locationName: location.name,
      allowedRadiusMeters:
        location.geofenceRadiusMeters ?? allowedRadiusMeters,
    };
  }

  const radius =
    location.geofenceRadiusMeters ?? allowedRadiusMeters;
  const distanceMeters = haversineDistanceMeters(
    input.latitude,
    input.longitude,
    location.latitude,
    location.longitude
  );

  return {
    status: distanceMeters <= radius ? "IN_BOUNDS" : "OUT_OF_BOUNDS",
    distanceMeters: Math.round(distanceMeters),
    locationName: location.name,
    allowedRadiusMeters: radius,
  };
}
