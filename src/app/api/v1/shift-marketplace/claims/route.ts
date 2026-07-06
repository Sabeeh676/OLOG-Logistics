import { handleApiError } from "@/lib/api/errors";
import { requireMarketplaceReadAccess } from "@/lib/security/api-access";
import { requireApiSession } from "@/lib/auth/api-auth";
import { jsonOk } from "@/lib/api/response";
import { sessionHasPermission } from "@/lib/security/require-permission";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";

/** Pending shift claims awaiting supervisor approval. */
export async function GET() {
  try {
    await requireMarketplaceReadAccess();
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const isApprover = await sessionHasPermission(
      session.user,
      "marketplace.manage"
    );

    const claims = await prisma.openShiftClaim.findMany({
      where: {
        tenantId,
        ...(isApprover ? { status: "PENDING" } : {}),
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
    });

    return jsonOk(
      claims.map((claim) => ({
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
      }))
    );
  } catch (error) {
    return handleApiError(error);
  }
}
