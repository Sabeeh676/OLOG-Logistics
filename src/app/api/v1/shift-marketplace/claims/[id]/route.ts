import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { MARKETPLACE_APPROVE_ROLES } from "@/lib/auth/marketplace-auth";
import { isDriverCompliant } from "@/lib/dispatch/compliance-utils";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateShiftClaimSchema } from "@/lib/validations/marketplace";
import { notifyOpenShiftClaimResolved } from "@/lib/push/marketplace";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(MARKETPLACE_APPROVE_ROLES);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    const body = updateShiftClaimSchema.parse(await request.json());

    const claim = await prisma.openShiftClaim.findFirst({
      where: { id, tenantId },
      include: { shift: true, employee: true },
    });

    if (!claim) {
      throw new ApiError(404, "Shift claim not found");
    }

    if (claim.status !== "PENDING") {
      throw new ApiError(400, "Only pending claims can be updated.");
    }

    if (body.status === "APPROVED") {
      if (!isDriverCompliant(claim.employee)) {
        throw new ApiError(400, "Employee license is not compliant for assignment.");
      }

      const otherPendingClaims = await prisma.openShiftClaim.findMany({
        where: {
          tenantId,
          shiftId: claim.shiftId,
          id: { not: id },
          status: "PENDING",
        },
        select: { id: true },
      });

      await prisma.$transaction([
        prisma.openShiftClaim.update({
          where: { id },
          data: { status: "APPROVED" },
        }),
        prisma.openShiftClaim.updateMany({
          where: {
            tenantId,
            shiftId: claim.shiftId,
            id: { not: id },
            status: "PENDING",
          },
          data: { status: "REJECTED" },
        }),
        prisma.shift.update({
          where: { id: claim.shiftId },
          data: {
            employeeId: claim.employeeId,
            status: "ASSIGNED",
            isOpen: false,
          },
        }),
      ]);

      void notifyOpenShiftClaimResolved({
        tenantId,
        claimId: id,
        rejectedClaimIds: otherPendingClaims.map((row) => row.id),
      }).catch((error) => {
        console.error("[notify:open-shift-claim-resolved]", error);
      });
    } else {
      await prisma.openShiftClaim.update({
        where: { id },
        data: { status: body.status },
      });

      void notifyOpenShiftClaimResolved({
        tenantId,
        claimId: id,
      }).catch((error) => {
        console.error("[notify:open-shift-claim-resolved]", error);
      });
    }

    const updated = await prisma.openShiftClaim.findFirst({
      where: { id, tenantId },
      include: {
        employee: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
          },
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
    });

    return jsonOk(updated);
  } catch (error) {
    return handleApiError(error);
  }
}
