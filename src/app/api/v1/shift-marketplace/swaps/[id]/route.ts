import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { MARKETPLACE_APPROVE_ROLES } from "@/lib/auth/marketplace-auth";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateShiftSwapStatusSchema } from "@/lib/validations";
import { assertPaydayWeekHoursAfterSwap } from "@/lib/shifts/hours-compliance";
import { notifyShiftSwapResolved } from "@/lib/push/marketplace";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(MARKETPLACE_APPROVE_ROLES);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    const body = updateShiftSwapStatusSchema.parse(await request.json());

    const existing = await prisma.shiftSwap.findFirst({
      where: { id, tenantId },
      include: { requesterShift: true, targetShift: true },
    });

    if (!existing) {
      throw new ApiError(404, "Shift swap not found");
    }

    if (body.status === "APPROVED") {
      const requesterShift = existing.requesterShift;
      const targetShift = existing.targetShift;

      if (!targetShift?.employeeId) {
        throw new ApiError(400, "Target shift must have an assigned employee to swap.");
      }

      await assertPaydayWeekHoursAfterSwap({
        tenantId,
        employeeId: targetShift.employeeId,
        incomingShift: {
          startTime: requesterShift.startTime,
          endTime: requesterShift.endTime,
          breakMinutes: requesterShift.breakMinutes,
        },
        outgoingShiftId: targetShift.id,
      });

      await assertPaydayWeekHoursAfterSwap({
        tenantId,
        employeeId: requesterShift.employeeId!,
        incomingShift: {
          startTime: targetShift.startTime,
          endTime: targetShift.endTime,
          breakMinutes: targetShift.breakMinutes,
        },
        outgoingShiftId: requesterShift.id,
      });

      await prisma.$transaction([
        prisma.shiftSwap.update({
          where: { id },
          data: {
            status: "APPROVED",
            approvedAt: new Date(),
          },
        }),
        prisma.shift.update({
          where: { id: requesterShift.id },
          data: { employeeId: targetShift.employeeId },
        }),
        prisma.shift.update({
          where: { id: targetShift.id },
          data: { employeeId: requesterShift.employeeId },
        }),
      ]);
    } else {
      await prisma.shiftSwap.update({
        where: { id },
        data: { status: body.status },
      });
    }

    const swap = await prisma.shiftSwap.findFirst({
      where: { id, tenantId },
      include: {
        requesterShift: true,
        targetShift: true,
        requester: true,
        targetEmployee: true,
      },
    });

    void notifyShiftSwapResolved(tenantId, id).catch((error) => {
      console.error("[notify:shift-swap-resolved]", error);
    });

    return jsonOk(swap);
  } catch (error) {
    return handleApiError(error);
  }
}
