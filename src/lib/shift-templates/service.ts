import { ApiError } from "@/lib/api/errors";
import { resolveShiftPublishFields } from "@/lib/shifts/publish";
import { assertEmployeeAssignableToShift } from "@/lib/shifts/compliance";
import { deriveShiftStatus, serializeShift } from "@/lib/shifts/types";
import {
  parseTimeToMinutes,
} from "@/lib/shifts/work-schedule-types";
import { prisma } from "@/lib/prisma";
import { withTenant } from "@/lib/tenant/context";
import {
  serializeShiftTemplate,
  type ShiftTemplateRecord,
} from "@/lib/shift-templates/types";

const templateInclude = {
  location: { select: { name: true } },
  department: { select: { name: true } },
} as const;

function dateAtMinutes(dateStr: string, minutes: number): Date {
  const [year, month, day] = dateStr.split("-").map(Number);
  return new Date(
    year,
    month - 1,
    day,
    Math.floor(minutes / 60),
    minutes % 60,
    0,
    0
  );
}

export async function listShiftTemplates(
  tenantId: string
): Promise<ShiftTemplateRecord[]> {
  const rows = await prisma.shiftTemplate.findMany({
    where: { tenantId, isActive: true },
    include: templateInclude,
    orderBy: { name: "asc" },
  });

  return rows.map(serializeShiftTemplate);
}

export async function createShiftTemplate(
  tenantId: string,
  input: {
    name: string;
    locationId?: string | null;
    departmentId?: string | null;
    startTime: string;
    endTime: string;
    breakMinutes?: number;
    notes?: string;
    color?: string | null;
  }
): Promise<ShiftTemplateRecord> {
  const startMinutes = parseTimeToMinutes(input.startTime);
  const endMinutes = parseTimeToMinutes(input.endTime);

  if (endMinutes <= startMinutes) {
    throw new ApiError(400, "End time must be after start time.");
  }

  const row = await prisma.shiftTemplate.create({
    data: withTenant(tenantId, {
      name: input.name.trim(),
      locationId: input.locationId ?? null,
      departmentId: input.departmentId ?? null,
      startMinutes,
      endMinutes,
      breakMinutes: input.breakMinutes ?? 0,
      notes: input.notes?.trim() || null,
      color: input.color?.trim() || null,
      isActive: true,
    }),
    include: templateInclude,
  });

  return serializeShiftTemplate(row);
}

export async function deleteShiftTemplate(
  tenantId: string,
  id: string
): Promise<void> {
  const existing = await prisma.shiftTemplate.findFirst({
    where: { id, tenantId },
  });

  if (!existing) {
    throw new ApiError(404, "Shift template not found.");
  }

  await prisma.shiftTemplate.update({
    where: { id },
    data: { isActive: false },
  });
}

export async function applyShiftTemplate(
  tenantId: string,
  templateId: string,
  input: {
    date: string;
    assignedEmployeeId?: string | null;
    isOpen?: boolean;
  }
) {
  const template = await prisma.shiftTemplate.findFirst({
    where: { id: templateId, tenantId, isActive: true },
    include: templateInclude,
  });

  if (!template) {
    throw new ApiError(404, "Shift template not found.");
  }

  const assignedEmployeeId = input.assignedEmployeeId ?? null;
  const startTime = dateAtMinutes(input.date, template.startMinutes);
  const endTime = dateAtMinutes(input.date, template.endMinutes);

  await assertEmployeeAssignableToShift(tenantId, assignedEmployeeId, {
    startTime,
    endTime,
  });

  const location = template.locationId
    ? await prisma.location.findFirst({
        where: { id: template.locationId, tenantId },
        select: { name: true },
      })
    : null;

  const shift = await prisma.shift.create({
    data: withTenant(tenantId, {
      employeeId: assignedEmployeeId,
      locationId: template.locationId,
      departmentId: template.departmentId,
      startTime,
      endTime,
      breakMinutes: template.breakMinutes,
      locationName: location?.name ?? null,
      notes: template.notes,
      status: deriveShiftStatus(assignedEmployeeId),
      isOpen: input.isOpen ?? !assignedEmployeeId,
      ...(await resolveShiftPublishFields(tenantId, {
        hasAssignee: Boolean(assignedEmployeeId),
      })),
    }),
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
  });

  return {
    template: serializeShiftTemplate(template),
    shift: serializeShift(shift),
  };
}
