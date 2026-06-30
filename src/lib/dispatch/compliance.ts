import { ApiError } from "@/lib/api/errors";
import {
  isDriverCompliant,
  isVehicleDispatchCompliant,
} from "@/lib/dispatch/compliance-utils";
import { assertRouteDriverAssignable } from "@/lib/dispatch/route-drivers";
import { prisma } from "@/lib/prisma";

export { isDriverCompliant, isVehicleDispatchCompliant } from "@/lib/dispatch/compliance-utils";

export async function assertDriverAssignable(
  tenantId: string,
  driverId: string | null | undefined
): Promise<void> {
  try {
    await assertRouteDriverAssignable(tenantId, driverId);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Invalid driver assignment.";
    const status = message.includes("not found") ? 404 : 400;
    throw new ApiError(status, message);
  }
}

export async function assertVehicleAssignable(
  tenantId: string,
  vehicleId: string | null | undefined
): Promise<void> {
  if (!vehicleId) return;

  const vehicle = await prisma.vehicle.findFirst({
    where: { id: vehicleId, tenantId },
    select: {
      isActive: true,
      status: true,
      insuranceExpiration: true,
      unitNumber: true,
    },
  });

  if (!vehicle) {
    throw new ApiError(404, "Vehicle not found for this company.");
  }

  if (!isVehicleDispatchCompliant(vehicle)) {
    throw new ApiError(
      400,
      "Cannot assign a vehicle with expired insurance or inactive/out-of-service status."
    );
  }
}
