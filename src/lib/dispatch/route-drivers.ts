import type { SchedulableJobRole } from "@/generated/prisma/client";
import { isDriverCompliant } from "@/lib/dispatch/compliance-utils";
import { formatFullName } from "@/lib/employees/types";
import {
  toAssignableDriver,
  toAssignableVehicle,
} from "@/lib/dispatch/types";
import { prisma } from "@/lib/prisma";

/** Employees who may be assigned as the driver on a dispatch route. */
export const ROUTE_DRIVER_JOB_ROLES: SchedulableJobRole[] = [
  "DRIVER",
  "LEAD_DRIVER",
];

export async function listRouteAssignableDrivers(tenantId: string) {
  const employees = await prisma.employee.findMany({
    where: {
      tenantId,
      isActive: true,
      jobRole: { in: ROUTE_DRIVER_JOB_ROLES },
    },
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
      isActive: true,
      licenseExpiration: true,
      jobRole: true,
    },
    orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
  });

  return employees.map(toAssignableDriver);
}

export async function listRouteAssignableVehicles(tenantId: string) {
  const vehicles = await prisma.vehicle.findMany({
    where: { tenantId },
    select: {
      id: true,
      unitNumber: true,
      make: true,
      model: true,
      licensePlate: true,
      isActive: true,
      status: true,
      insuranceExpiration: true,
    },
    orderBy: [{ isActive: "desc" }, { unitNumber: "asc" }],
  });

  return vehicles.map(toAssignableVehicle);
}

export async function assertRouteDriverAssignable(
  tenantId: string,
  driverId: string | null | undefined
): Promise<void> {
  if (!driverId) return;

  const driver = await prisma.employee.findFirst({
    where: { id: driverId, tenantId },
    select: {
      isActive: true,
      licenseExpiration: true,
      firstName: true,
      lastName: true,
      jobRole: true,
    },
  });

  if (!driver) {
    throw new Error("Driver not found for this company.");
  }

  if (
    !driver.jobRole ||
    !ROUTE_DRIVER_JOB_ROLES.includes(driver.jobRole as SchedulableJobRole)
  ) {
    throw new Error(
      "Only Driver or Lead Driver employees can be assigned to a route."
    );
  }

  if (!isDriverCompliant(driver)) {
    throw new Error(
      "Cannot assign a driver with an expired license or inactive status."
    );
  }
}

export function formatEmployeeLabel(employee: {
  firstName: string;
  lastName: string;
  employeeCode: string;
}): string {
  return `${formatFullName(employee.firstName, employee.lastName)} (${employee.employeeCode})`;
}
