import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES } from "@/lib/audit/types";
import { getRequestAuditMeta } from "@/lib/audit/request-meta";
import { recordAuditLog } from "@/lib/audit/service";
import { requireApiSession } from "@/lib/auth/api-auth";
import { requireCoordinatorSession } from "@/lib/auth/dispatcher-auth";
import { notifyShiftAssigned, notifyShiftRemoved, notifyShiftUpdated } from "@/lib/notifications/workforce";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { ensureWorkforceSchedulingSchema } from "@/lib/db/ensure-workforce-schema";
import { isShiftPublished, unpublishFieldsOnEdit } from "@/lib/shifts/publish";
import {
  deriveShiftStatus,
  parseShiftDateTime,
  serializeShift,
} from "@/lib/shifts/types";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";
import { updateShiftSchema } from "@/lib/validations/shifts";

type RouteContext = { params: Promise<{ id: string }> };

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

export async function GET(_request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const shift = await prisma.shift.findFirst({
      where: { id, tenantId },
      include: shiftInclude,
    });

    if (!shift) {
      throw new ApiError(404, "Shift not found");
    }

    return jsonOk(serializeShift(shift));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const session = await requireApiSession();
    const auditMeta = getRequestAuditMeta(request);
    const tenantId = await resolveTenantId();
    const { id } = await context.params;
    await ensureWorkforceSchedulingSchema();
    const body = updateShiftSchema.parse(await request.json());

    const existing = await prisma.shift.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Shift not found");
    }

    const assignedEmployeeId =
      body.assignedEmployeeId !== undefined
        ? body.assignedEmployeeId
        : existing.employeeId;

    const startTime = body.startTime
      ? parseShiftDateTime(body.startTime)
      : existing.startTime;
    const endTime = body.endTime ? parseShiftDateTime(body.endTime) : existing.endTime;

    if (endTime <= startTime) {
      throw new ApiError(400, "End time must be after start time.");
    }

    if (assignedEmployeeId) {
      await assertEmployeeAssignableToShift(tenantId, assignedEmployeeId, {
        startTime,
        endTime,
        breakMinutes: body.breakMinutes ?? existing.breakMinutes,
        shiftId: id,
      }, {
        acknowledgments: body.schedulingAcknowledgments,
        acknowledgedByUserId: session.user.id,
        excludeShiftId: id,
      });
    }

    const status = deriveShiftStatus(
      assignedEmployeeId,
      body.status ?? (existing.status as "UNASSIGNED" | "ASSIGNED" | "COMPLETED" | "CANCELLED")
    );

    if (body.locationId) {
      const site = await prisma.location.findFirst({
        where: { id: body.locationId, tenantId, isActive: true },
      });
      if (!site) {
        throw new ApiError(400, "Location not found for this company.");
      }
    }

    const isNewAssignment =
      assignedEmployeeId != null && assignedEmployeeId !== existing.employeeId;

    const timesChanged =
      existing.startTime.getTime() !== startTime.getTime() ||
      existing.endTime.getTime() !== endTime.getTime();

    const unpublishFields = await unpublishFieldsOnEdit(tenantId, existing);

    const shift = await prisma.$transaction(async (tx) => {
      if (isNewAssignment) {
        await tx.openShiftClaim.updateMany({
          where: {
            tenantId,
            shiftId: id,
            status: "PENDING",
          },
          data: { status: "REJECTED" },
        });
      }

      return tx.shift.update({
        where: { id },
        data: {
          startTime: body.startTime ? startTime : undefined,
          endTime: body.endTime ? endTime : undefined,
          employeeId:
            body.assignedEmployeeId === null
              ? null
              : body.assignedEmployeeId ?? undefined,
          locationId:
            body.locationId === null ? null : body.locationId ?? undefined,
          locationName: body.location,
          notes: body.notes,
          shiftType: body.shiftType,
          breakMinutes: body.breakMinutes,
          isOpen:
            isNewAssignment && assignedEmployeeId ? false : body.isOpen,
          status: body.status ?? status,
          ...(timesChanged ? { workScheduleId: null } : {}),
          ...unpublishFields,
        },
        include: shiftInclude,
      });
    });

    const newAssignee = shift.employeeId;
    if (newAssignee && newAssignee !== existing.employeeId && isShiftPublished(shift)) {
      void notifyShiftAssigned({
        tenantId,
        employeeId: newAssignee,
        shiftId: shift.id,
        startTime: shift.startTime,
        endTime: shift.endTime,
        locationName: shift.locationName,
      }).catch((error) => {
        console.error("[notify:shift-assigned]", error);
      });
    }

    const wasPublished = isShiftPublished(existing);
    const isStillPublished = isShiftPublished(shift);
    const assigneeUnchanged = existing.employeeId === shift.employeeId;
    const detailsChanged =
      existing.startTime.getTime() !== shift.startTime.getTime() ||
      existing.endTime.getTime() !== shift.endTime.getTime() ||
      existing.locationName !== shift.locationName ||
      existing.notes !== shift.notes ||
      existing.breakMinutes !== shift.breakMinutes;

    if (
      wasPublished &&
      isStillPublished &&
      assigneeUnchanged &&
      detailsChanged &&
      shift.employeeId &&
      isShiftPublished(shift)
    ) {
      void notifyShiftUpdated({
        tenantId,
        employeeId: shift.employeeId,
        shiftId: shift.id,
        startTime: shift.startTime,
        endTime: shift.endTime,
        locationName: shift.locationName,
      }).catch((error) => {
        console.error("[notify:shift-updated]", error);
      });
    }

    const wasCancelled =
      existing.status !== "CANCELLED" && shift.status === "CANCELLED";
    const wasUnassigned =
      existing.employeeId != null &&
      shift.employeeId == null &&
      shift.status !== "CANCELLED";

    if (existing.employeeId && (wasCancelled || wasUnassigned)) {
      void notifyShiftRemoved({
        tenantId,
        employeeId: existing.employeeId,
        shiftId: existing.id,
        startTime: existing.startTime,
        endTime: existing.endTime,
        locationName: existing.locationName,
        reason: wasCancelled ? "cancelled" : "unassigned",
      }).catch((error) => {
        console.error("[notify:shift-removed]", error);
      });
    }

    recordAuditLog({
      tenantId,
      userId: session.user.id,
      action: AUDIT_ACTIONS.SHIFT_UPDATED,
      entityType: AUDIT_ENTITY_TYPES.SHIFT,
      entityId: shift.id,
      ipAndDevice: auditMeta.ipAndDevice,
      beforeData: {
        employeeId: existing.employeeId,
        startTime: existing.startTime.toISOString(),
        endTime: existing.endTime.toISOString(),
        status: existing.status,
        isOpen: existing.isOpen,
        locationName: existing.locationName,
      },
      afterData: {
        employeeId: shift.employeeId,
        startTime: shift.startTime.toISOString(),
        endTime: shift.endTime.toISOString(),
        status: shift.status,
        isOpen: shift.isOpen,
        locationName: shift.locationName,
      },
    });

    return jsonOk(serializeShift(shift));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function DELETE(_request: Request, context: RouteContext) {
  try {
    await requireCoordinatorSession();
    const tenantId = await resolveTenantId();
    const { id } = await context.params;

    const existing = await prisma.shift.findFirst({ where: { id, tenantId } });
    if (!existing) {
      throw new ApiError(404, "Shift not found");
    }

    const shift = await prisma.shift.update({
      where: { id },
      data: { status: "CANCELLED", isOpen: false },
      include: shiftInclude,
    });

    if (existing.employeeId) {
      void notifyShiftRemoved({
        tenantId,
        employeeId: existing.employeeId,
        shiftId: existing.id,
        startTime: existing.startTime,
        endTime: existing.endTime,
        locationName: existing.locationName,
        reason: "cancelled",
      }).catch((error) => {
        console.error("[notify:shift-removed]", error);
      });
    }

    return jsonOk(serializeShift(shift));
  } catch (error) {
    return handleApiError(error);
  }
}
