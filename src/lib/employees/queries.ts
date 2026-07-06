import type { RouteStatus } from "@/generated/prisma/client";

const ACTIVE_ROUTE_STATUSES: RouteStatus[] = ["PENDING", "EN_ROUTE"];

export const employeeUserInclude = {
  user: {
    select: {
      id: true,
      passwordHash: true,
      mustChangePassword: true,
      isActive: true,
    },
  },
} as const;

export const employeeActiveRoutesInclude = {
  routes: {
    where: {
      status: { in: ACTIVE_ROUTE_STATUSES },
    },
    select: {
      id: true,
      routeNumber: true,
      status: true,
      origin: true,
      destination: true,
      vehicle: {
        select: {
          id: true,
          unitNumber: true,
          licensePlate: true,
        },
      },
    },
    orderBy: { updatedAt: "desc" as const },
  },
} as const;

/** Shared Prisma include for employee lists (portal account + active dispatch). */
export const employeeListInclude = {
  ...employeeActiveRoutesInclude,
  ...employeeUserInclude,
} as const;
