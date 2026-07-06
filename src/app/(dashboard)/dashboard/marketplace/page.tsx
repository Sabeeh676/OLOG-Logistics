import { redirect } from "next/navigation";
import { MarketplaceModule } from "@/components/marketplace/marketplace-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { MARKETPLACE_APPROVE_ROLES } from "@/lib/auth/marketplace-auth";
import type { UserRole } from "@/lib/auth/types";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { serializeOpenShift } from "@/lib/shifts/marketplace-types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { employeeVisibleShiftFilter } from "@/lib/shifts/publish";
import { serializeShift, toAssignableShiftEmployee } from "@/lib/shifts/types";

const MANAGER_MARKETPLACE_ROLES: UserRole[] = ["COMPANY_ADMIN"];
const DIRECT_ASSIGN_ROLES: UserRole[] = ["COMPANY_ADMIN", "SUPERVISOR"];

export default async function MarketplacePage() {
  const session = await enforceRouteAccess("/dashboard/marketplace");
  const tenantId = session.user.tenantId;
  const role = session.user.role;
  const canApprove = MARKETPLACE_APPROVE_ROLES.includes(role);
  const isManagerView = MANAGER_MARKETPLACE_ROLES.includes(role);
  const canDirectAssign = DIRECT_ASSIGN_ROLES.includes(role);
  const showEmployeeActions = !isManagerView;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);

  const employee = showEmployeeActions
    ? await resolveEmployeeForSession(tenantId, session.user)
    : null;

  const [openShifts, myShifts, claims, swaps, teamShifts, employees] =
    await Promise.all([
      prisma.shift.findMany({
        where: { tenantId, isOpen: true, status: "UNASSIGNED" },
        include: { openClaims: { select: { employeeId: true, status: true } } },
        orderBy: { startTime: "asc" },
      }),
      employee
        ? prisma.shift.findMany({
            where: { tenantId, employeeId: employee.id, status: "ASSIGNED" },
            orderBy: { startTime: "asc" },
          })
        : Promise.resolve([]),
      prisma.openShiftClaim.findMany({
        where: { tenantId, ...(canApprove ? { status: "PENDING" } : {}) },
        include: {
          employee: {
            select: { id: true, firstName: true, lastName: true, employeeCode: true },
          },
          shift: {
            select: {
              id: true,
              startTime: true,
              endTime: true,
              locationName: true,
              status: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.shiftSwap.findMany({
        where: { tenantId },
        include: {
          requesterShift: true,
          targetShift: true,
          requester: true,
          targetEmployee: true,
        },
        orderBy: { createdAt: "desc" },
      }),
      employee
        ? prisma.shift.findMany({
            where: {
              tenantId,
              status: "ASSIGNED",
              employeeId: { not: employee.id },
              startTime: { gte: new Date() },
              ...employeeVisibleShiftFilter,
            },
            include: {
              employee: {
                select: {
                  id: true,
                  firstName: true,
                  lastName: true,
                  employeeCode: true,
                },
              },
            },
            orderBy: { startTime: "asc" },
            take: 50,
          })
        : Promise.resolve([]),
      canDirectAssign
        ? prisma.employee.findMany({
            where: { tenantId, isActive: true },
            select: {
              id: true,
              firstName: true,
              lastName: true,
              employeeCode: true,
              isActive: true,
              licenseExpiration: true,
            },
            orderBy: [{ lastName: "asc" }, { firstName: "asc" }],
          })
        : Promise.resolve([]),
    ]);

  return (
    <MarketplaceModule
      canApprove={canApprove}
      canDirectAssign={canDirectAssign}
      showEmployeeActions={showEmployeeActions}
      isManagerView={isManagerView}
      employees={employees.map(toAssignableShiftEmployee)}
      initialOpenShifts={openShifts.map((shift) =>
        serializeOpenShift(
          { ...shift, locationName: shift.locationName, employeeId: shift.employeeId },
          employee?.id
        )
      )}
      initialMyShifts={myShifts.map(serializeShift)}
      initialTeamShifts={teamShifts.map(serializeShift)}
      initialClaims={claims.map((claim) => ({
        id: claim.id,
        shiftId: claim.shiftId,
        employeeId: claim.employeeId,
        status: claim.status,
        notes: claim.notes,
        createdAt: claim.createdAt.toISOString(),
        employee: claim.employee,
        shift: {
          id: claim.shift.id,
          startTime: claim.shift.startTime.toISOString(),
          endTime: claim.shift.endTime.toISOString(),
          location: claim.shift.locationName,
          status: claim.shift.status,
        },
      }))}
      initialSwaps={swaps.map((swap) => ({
        id: swap.id,
        status: swap.status,
        notes: swap.notes,
        createdAt: swap.createdAt.toISOString(),
        requester: {
          id: swap.requester.id,
          firstName: swap.requester.firstName,
          lastName: swap.requester.lastName,
          employeeCode: swap.requester.employeeCode,
        },
        targetEmployee: swap.targetEmployee
          ? {
              id: swap.targetEmployee.id,
              firstName: swap.targetEmployee.firstName,
              lastName: swap.targetEmployee.lastName,
              employeeCode: swap.targetEmployee.employeeCode,
            }
          : null,
        requesterShift: {
          id: swap.requesterShift.id,
          startTime: swap.requesterShift.startTime.toISOString(),
          endTime: swap.requesterShift.endTime.toISOString(),
          location: swap.requesterShift.locationName,
        },
        targetShift: swap.targetShift
          ? {
              id: swap.targetShift.id,
              startTime: swap.targetShift.startTime.toISOString(),
              endTime: swap.targetShift.endTime.toISOString(),
              location: swap.targetShift.locationName,
            }
          : null,
      }))}
    />
  );
}
