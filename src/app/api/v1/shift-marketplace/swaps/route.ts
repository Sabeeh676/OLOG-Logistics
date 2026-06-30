import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  MARKETPLACE_READ_ROLES,
  MARKETPLACE_CLAIM_ROLES,
} from "@/lib/auth/marketplace-auth";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createShiftSwapSchema } from "@/lib/validations";
import { notifyShiftSwapSubmitted } from "@/lib/push/marketplace";

export async function GET() {
  try {
    await requireApiRoles(MARKETPLACE_READ_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const swaps = await prisma.shiftSwap.findMany({
      where: { tenantId },
      include: {
        requesterShift: true,
        targetShift: true,
        requester: true,
        targetEmployee: true,
      },
      orderBy: { createdAt: "desc" },
    });

    return jsonOk(
      swaps.map((swap) => ({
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
      }))
    );
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(MARKETPLACE_CLAIM_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const employee = await requireEmployeeForSession(tenantId, session.user);
    const body = createShiftSwapSchema.parse(await request.json());

    const requesterShift = await prisma.shift.findFirst({
      where: { id: body.requesterShiftId, tenantId, employeeId: employee.id },
    });

    if (!requesterShift) {
      throw new ApiError(400, "You can only request swaps for your own assigned shifts.");
    }

    let targetEmployeeId = body.targetEmployeeId ?? null;

    if (body.targetShiftId) {
      const targetShift = await prisma.shift.findFirst({
        where: {
          id: body.targetShiftId,
          tenantId,
          status: "ASSIGNED",
          employeeId: { not: employee.id },
        },
        select: { id: true, employeeId: true },
      });

      if (!targetShift?.employeeId) {
        throw new ApiError(400, "Target shift must be assigned to another employee.");
      }

      targetEmployeeId = targetShift.employeeId;
    }

    const swap = await prisma.shiftSwap.create({
      data: withTenant(tenantId, {
        requesterShiftId: body.requesterShiftId,
        targetShiftId: body.targetShiftId,
        requesterId: employee.id,
        targetEmployeeId,
        notes: body.notes,
        status: "PENDING_APPROVAL",
      }),
    });

    void notifyShiftSwapSubmitted(tenantId, swap.id).catch((error) => {
      console.error("[notify:shift-swap-submitted]", error);
    });

    return jsonCreated(swap);
  } catch (error) {
    return handleApiError(error);
  }
}
