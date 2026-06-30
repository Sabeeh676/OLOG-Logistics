import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles, requireApiSession } from "@/lib/auth/api-auth";
import {
  MARKETPLACE_CLAIM_ROLES,
  MARKETPLACE_READ_ROLES,
} from "@/lib/auth/marketplace-auth";
import { isDriverCompliant } from "@/lib/dispatch/compliance-utils";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { employeeVisibleShiftFilter } from "@/lib/shifts/publish";
import { serializeOpenShift } from "@/lib/shifts/marketplace-types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createShiftClaimSchema } from "@/lib/validations/marketplace";
import { notifyOpenShiftClaimSubmitted } from "@/lib/push/marketplace";

export async function GET() {
  try {
    await requireApiRoles(MARKETPLACE_READ_ROLES);
    const session = await requireApiSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const employee =
      session.user.role === "EMPLOYEE"
        ? await requireEmployeeForSession(tenantId, session.user)
        : null;

    const openShifts = await prisma.shift.findMany({
      where: {
        tenantId,
        isOpen: true,
        status: "UNASSIGNED",
        ...(session.user.role === "EMPLOYEE" ? employeeVisibleShiftFilter : {}),
      },
      include: { openClaims: { select: { employeeId: true, status: true } } },
      orderBy: { startTime: "asc" },
    });

    return jsonOk(
      openShifts.map((shift) =>
        serializeOpenShift(
          {
            ...shift,
            locationName: shift.locationName,
            employeeId: shift.employeeId,
          },
          employee?.id
        )
      )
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
    if (!isDriverCompliant(employee)) {
      throw new ApiError(400, "Your license is not compliant. Cannot claim shifts.");
    }

    const body = createShiftClaimSchema.parse(await request.json());

    const shift = await prisma.shift.findFirst({
      where: { id: body.shiftId, tenantId, isOpen: true, status: "UNASSIGNED" },
    });

    if (!shift) {
      throw new ApiError(404, "Open shift not found or no longer available.");
    }

    const existing = await prisma.openShiftClaim.findFirst({
      where: { tenantId, shiftId: body.shiftId, employeeId: employee.id },
    });

    if (existing?.status === "PENDING" || existing?.status === "APPROVED") {
      throw new ApiError(409, "You already have a claim on this shift.");
    }

    const claim = await prisma.openShiftClaim.create({
      data: withTenant(tenantId, {
        shiftId: body.shiftId,
        employeeId: employee.id,
        notes: body.notes,
        status: "PENDING",
      }),
    });

    void notifyOpenShiftClaimSubmitted(tenantId, claim.id).catch((error) => {
      console.error("[notify:open-shift-claim]", error);
    });

    return jsonCreated(claim);
  } catch (error) {
    return handleApiError(error);
  }
}
