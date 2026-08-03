import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { notifyShiftAssigned } from "@/lib/notifications/workforce";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { isShiftPublished, resolveShiftPublishFields } from "@/lib/shifts/publish";
import {
  deriveShiftStatus,
  parseShiftDateTime,
  serializeShift,
} from "@/lib/shifts/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId, withTenant } from "@/lib/tenant/context";
import { createShiftSchema } from "@/lib/validations/shifts";
import { queueWebhookEvent } from "@/lib/webhooks/dispatch";

const shiftInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      employeeCode: true,
    },
  },
} as const;

export async function GET(request: Request) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const { searchParams } = new URL(request.url);
    const isOpen = searchParams.get("isOpen");
    const status = searchParams.get("status");
    const weekStart = searchParams.get("weekStart");
    const weekEnd = searchParams.get("weekEnd");

    const shifts = await prisma.shift.findMany({
      where: {
        tenantId,
        ...(isOpen !== null ? { isOpen: isOpen === "true" } : {}),
        ...(status ? { status: status as "UNASSIGNED" | "ASSIGNED" | "COMPLETED" | "CANCELLED" } : {}),
        ...(weekStart && weekEnd
          ? {
              startTime: {
                gte: new Date(weekStart),
                lt: new Date(weekEnd),
              },
            }
          : {}),
      },
      include: shiftInclude,
      orderBy: { startTime: "asc" },
    });

    return jsonOk(shifts.map(serializeShift));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireCoordinatorSession();
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    await ensureWorkforceSchedulingSchema();
    const body = createShiftSchema.parse(await request.json());

    const assignedEmployeeId = body.assignedEmployeeId ?? null;

    const startTime = parseShiftDateTime(body.startTime);
    const endTime = parseShiftDateTime(body.endTime);

    if (endTime <= startTime) {
      throw new ApiError(400, "End time must be after start time.");
    }

    await assertEmployeeAssignableToShift(tenantId, assignedEmployeeId, {
      startTime,
      endTime,
      breakMinutes: body.breakMinutes ?? 0,
    }, {
      acknowledgments: body.schedulingAcknowledgments,
      acknowledgedByUserId: session.user.id,
    });

    const status = deriveShiftStatus(assignedEmployeeId, body.status);

    if (body.locationId) {
      const site = await prisma.location.findFirst({
        where: { id: body.locationId, tenantId, isActive: true },
      });
      if (!site) {
        throw new ApiError(400, "Location not found for this company.");
      }
    }

    const publishFields = await resolveShiftPublishFields(tenantId, {
      hasAssignee: Boolean(assignedEmployeeId),
      publishedByUserId: session.user.id,
    });

    const shift = await prisma.shift.create({
      data: withTenant(tenantId, {
        employeeId: assignedEmployeeId ?? undefined,
        locationId: body.locationId ?? undefined,
        startTime,
        endTime,
        locationName: body.location,
        notes: body.notes,
        shiftType: body.shiftType,
        breakMinutes: body.breakMinutes ?? 0,
        isOpen: body.isOpen ?? !assignedEmployeeId,
        status,
        publishedAt: publishFields.publishedAt,
        publishedByUserId: publishFields.publishedByUserId,
      }),
      include: shiftInclude,
    });

    if (assignedEmployeeId && isShiftPublished(shift)) {
      void notifyShiftAssigned({
        tenantId,
        employeeId: assignedEmployeeId,
        shiftId: shift.id,
        startTime: shift.startTime,
        endTime: shift.endTime,
        locationName: shift.locationName,
      }).catch((error) => {
        console.error("[notify:shift-assigned]", error);
      });
    }

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SHIFT_CREATED,
      entityType: AUDIT_ENTITY_TYPES.SHIFT,
      entityId: shift.id,
      ipAndDevice: auditMeta.ipAndDevice,
      afterData: {
        employeeId: shift.employeeId,
        startTime: shift.startTime.toISOString(),
        endTime: shift.endTime.toISOString(),
        status: shift.status,
        isOpen: shift.isOpen,
        locationName: shift.locationName,
      },
    });

    queueWebhookEvent(tenantId, "shift.created", {
      shiftId: shift.id,
      employeeId: shift.employeeId,
      startTime: shift.startTime.toISOString(),
      endTime: shift.endTime.toISOString(),
      status: shift.status,
      isOpen: shift.isOpen,
      locationName: shift.locationName,
    });

    return jsonCreated(serializeShift(shift));
  } catch (error) {
    return handleApiError(error);
  }
}
