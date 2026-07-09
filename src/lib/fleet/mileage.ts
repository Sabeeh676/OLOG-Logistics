import { ApiError } from "@/lib/api/errors";
import type { InspectionType } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";

type VehicleMileageFields = {
  id: string;
  currentMileage: number | null;
  baselineMileage: number | null;
  baselineMileageAt: Date | null;
  inServiceAt: Date | null;
};

export function assertInspectionMileage(input: {
  inspectionType: InspectionType;
  mileage: number | undefined;
}): number | undefined {
  if (input.inspectionType === "NEW_VEHICLE" || input.inspectionType === "PRE_TRIP") {
    if (input.mileage == null) {
      throw new ApiError(
        400,
        input.inspectionType === "NEW_VEHICLE"
          ? "Mileage is required for new vehicle intake."
          : "Mileage is required for pre-trip inspections."
      );
    }
  }

  return input.mileage;
}

export function assertMileageNotRollingBack(input: {
  vehicle: VehicleMileageFields;
  mileage: number;
  inspectionType: InspectionType;
}): void {
  if (input.inspectionType === "NEW_VEHICLE" && input.vehicle.baselineMileage == null) {
    return;
  }

  const lastKnown = input.vehicle.currentMileage ?? input.vehicle.baselineMileage;
  if (lastKnown != null && input.mileage < lastKnown) {
    throw new ApiError(
      400,
      `Mileage (${input.mileage.toLocaleString()}) cannot be lower than the last recorded reading (${lastKnown.toLocaleString()}).`
    );
  }
}

export function buildVehicleMileageUpdate(input: {
  vehicle: VehicleMileageFields;
  mileage: number;
  inspectionType: InspectionType;
  recordedAt: Date;
}): Prisma.VehicleUpdateInput {
  const data: Prisma.VehicleUpdateInput = {
    currentMileage: input.mileage,
    lastMileageAt: input.recordedAt,
  };

  if (input.inspectionType === "NEW_VEHICLE" && input.vehicle.baselineMileage == null) {
    data.baselineMileage = input.mileage;
    data.baselineMileageAt = input.recordedAt;
    data.inServiceAt = input.recordedAt;
  }

  if (input.vehicle.inServiceAt == null) {
    data.inServiceAt = input.recordedAt;
  }

  return data;
}

export function buildInitialVehicleMileageData(
  mileage: number,
  recordedAt: Date = new Date()
): {
  baselineMileage: number;
  currentMileage: number;
  baselineMileageAt: Date;
  inServiceAt: Date;
  lastMileageAt: Date;
} {
  return {
    baselineMileage: mileage,
    currentMileage: mileage,
    baselineMileageAt: recordedAt,
    inServiceAt: recordedAt,
    lastMileageAt: recordedAt,
  };
}
