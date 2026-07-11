import { ApiError } from "@/lib/api/errors";
import { serializeTimePunch } from "@/lib/attendance/types";
import type { TimesheetStatus } from "@/generated/prisma/client";
import { formatFullName } from "@/lib/employees/types";
import { prisma } from "@/lib/prisma";
import { generateTimesheetForEmployee } from "@/lib/timesheets/generate";
import {
  getPayPeriodBounds,
  parsePeriodStartParam,
} from "@/lib/timesheets/pay-period";
import type {
  TimesheetDetailRecord,
  TimesheetEntryRecord,
  TimesheetRecord,
} from "@/lib/timesheets/types";

const timesheetInclude = {
  employee: {
    select: {
      id: true,
      firstName: true,
      lastName: true,
      email: true,
    },
  },
  approvedBy: {
    select: {
      id: true,
      email: true,
    },
  },
  entries: {
    include: {
      shift: {
        select: {
          id: true,
          startTime: true,
          endTime: true,
          locationName: true,
        },
      },
    },
    orderBy: { date: "asc" as const },
  },
};

function serializeEntry(entry: {
  id: string;
  timesheetId: string;
  employeeId: string;
  shiftId: string | null;
  date: Date;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  breakMinutes: number;
  shift: {
    id: string;
    startTime: Date;
    endTime: Date;
    locationName: string | null;
  } | null;
}): TimesheetEntryRecord {
  return {
    id: entry.id,
    timesheetId: entry.timesheetId,
    employeeId: entry.employeeId,
    shiftId: entry.shiftId,
    date: entry.date.toISOString().slice(0, 10),
    regularHours: entry.regularHours,
    overtimeHours: entry.overtimeHours,
    doubleTimeHours: entry.doubleTimeHours,
    holidayHours: entry.holidayHours,
    totalHours: entry.totalHours,
    breakMinutes: entry.breakMinutes,
    shift: entry.shift
      ? {
          id: entry.shift.id,
          startTime: entry.shift.startTime.toISOString(),
          endTime: entry.shift.endTime.toISOString(),
          location: entry.shift.locationName,
        }
      : null,
  };
}

export function serializeTimesheet(sheet: {
  id: string;
  tenantId: string;
  employeeId: string;
  periodStart: Date;
  periodEnd: Date;
  regularHours: number;
  overtimeHours: number;
  doubleTimeHours: number;
  holidayHours: number;
  totalHours: number;
  status: TimesheetStatus;
  approvedById: string | null;
  approvedAt: Date | null;
  submittedAt: Date | null;
  exportedAt: Date | null;
  rejectionNote: string | null;
  employee: {
    id: string;
    firstName: string;
    lastName: string;
    email: string;
  };
  approvedBy: { id: string; email: string } | null;
  entries: Array<Parameters<typeof serializeEntry>[0]>;
}): TimesheetRecord {
  return {
    id: sheet.id,
    tenantId: sheet.tenantId,
    employeeId: sheet.employeeId,
    periodStart: sheet.periodStart.toISOString(),
    periodEnd: sheet.periodEnd.toISOString(),
    regularHours: sheet.regularHours,
    overtimeHours: sheet.overtimeHours,
    doubleTimeHours: sheet.doubleTimeHours,
    holidayHours: sheet.holidayHours,
    totalHours: sheet.totalHours,
    status: sheet.status,
    approvedById: sheet.approvedById,
    approvedAt: sheet.approvedAt?.toISOString() ?? null,
    submittedAt: sheet.submittedAt?.toISOString() ?? null,
    exportedAt: sheet.exportedAt?.toISOString() ?? null,
    rejectionNote: sheet.rejectionNote,
    employee: {
      id: sheet.employee.id,
      firstName: sheet.employee.firstName,
      lastName: sheet.employee.lastName,
      email: sheet.employee.email,
    },
    approvedBy: sheet.approvedBy,
    entries: sheet.entries.map(serializeEntry),
  };
}

export async function getOrGenerateEmployeeTimesheet(
  tenantId: string,
  employeeId: string,
  options?: { periodStart?: string }
): Promise<TimesheetRecord> {
  const periodStart = options?.periodStart
    ? parsePeriodStartParam(options.periodStart)
    : undefined;

  await generateTimesheetForEmployee(tenantId, employeeId, { periodStart });

  const bounds = periodStart
    ? getPayPeriodBounds(periodStart)
    : getPayPeriodBounds();

  const sheet = await prisma.timesheet.findUniqueOrThrow({
    where: {
      tenantId_employeeId_periodStart: {
        tenantId,
        employeeId,
        periodStart: bounds.periodStart,
      },
    },
    include: timesheetInclude,
  });

  return serializeTimesheet(sheet);
}

export async function listTeamTimesheets(
  tenantId: string,
  options?: { status?: TimesheetStatus }
): Promise<TimesheetRecord[]> {
  const sheets = await prisma.timesheet.findMany({
    where: {
      tenantId,
      ...(options?.status ? { status: options.status } : {}),
    },
    include: timesheetInclude,
    orderBy: [{ submittedAt: "desc" }, { periodStart: "desc" }],
  });

  return sheets.map(serializeTimesheet);
}

export async function getTimesheetDetail(
  tenantId: string,
  timesheetId: string
): Promise<TimesheetDetailRecord> {
  const sheet = await prisma.timesheet.findFirst({
    where: { id: timesheetId, tenantId },
    include: timesheetInclude,
  });

  if (!sheet) {
    throw new ApiError(404, "Timesheet not found.");
  }

  const punches = await prisma.timePunch.findMany({
    where: {
      tenantId,
      employeeId: sheet.employeeId,
      punchedAt: {
        gte: sheet.periodStart,
        lte: sheet.periodEnd,
      },
    },
    orderBy: { punchedAt: "asc" },
  });

  const punchesByDate: TimesheetDetailRecord["punchesByDate"] = {};
  for (const punch of punches) {
    const key = punch.punchedAt.toISOString().slice(0, 10);
    const bucket = punchesByDate[key] ?? [];
    bucket.push(serializeTimePunch(punch));
    punchesByDate[key] = bucket;
  }

  return {
    ...serializeTimesheet(sheet),
    punchesByDate,
  };
}

export async function submitTimesheet(
  tenantId: string,
  employeeId: string,
  timesheetId: string
): Promise<TimesheetRecord> {
  const sheet = await prisma.timesheet.findFirst({
    where: { id: timesheetId, tenantId, employeeId },
  });

  if (!sheet) {
    throw new ApiError(404, "Timesheet not found.");
  }

  if (sheet.status === "EXPORTED") {
    throw new ApiError(400, "Exported timesheets cannot be modified.");
  }

  if (sheet.status !== "DRAFT" && sheet.status !== "REJECTED") {
    throw new ApiError(400, "Only draft or rejected timesheets can be submitted.");
  }

  if (sheet.totalHours <= 0) {
    throw new ApiError(400, "Cannot submit a timesheet with zero hours.");
  }

  const settings = await prisma.tenantSetting.findUnique({
    where: { tenantId },
    select: { timesheetAutoApprove: true },
  });
  const autoApprove = settings?.timesheetAutoApprove ?? false;

  const updated = await prisma.timesheet.update({
    where: { id: timesheetId },
    data: autoApprove
      ? {
          status: "APPROVED",
          submittedAt: new Date(),
          approvedAt: new Date(),
          rejectionNote: null,
        }
      : {
          status: "SUBMITTED",
          submittedAt: new Date(),
          rejectionNote: null,
        },
    include: timesheetInclude,
  });

  const serialized = serializeTimesheet(updated);

  const { notifyTimesheetSubmitted, notifyTimesheetReviewed } = await import(
    "@/lib/notifications/workforce"
  );
  void notifyTimesheetSubmitted(tenantId, serialized).catch((error) => {
    console.error("[notify:timesheet]", error);
  });

  if (autoApprove) {
    const { queueWebhookEvent } = await import("@/lib/webhooks/dispatch");
    void queueWebhookEvent(tenantId, "timesheet.approved", {
      timesheetId: serialized.id,
      employeeId: serialized.employeeId,
      periodStart: serialized.periodStart,
      periodEnd: serialized.periodEnd,
      totalHours: serialized.totalHours,
      status: serialized.status,
      autoApproved: true,
    });
    void notifyTimesheetReviewed(tenantId, serialized).catch((error) => {
      console.error("[notify:timesheet-reviewed]", error);
    });
  }

  return serialized;
}

export async function reviewTimesheet(
  tenantId: string,
  timesheetId: string,
  reviewerUserId: string,
  input: {
    status: "APPROVED" | "REJECTED";
    rejectionNote?: string;
  }
): Promise<TimesheetRecord> {
  const sheet = await prisma.timesheet.findFirst({
    where: { id: timesheetId, tenantId },
  });

  if (!sheet) {
    throw new ApiError(404, "Timesheet not found.");
  }

  if (sheet.status !== "SUBMITTED") {
    throw new ApiError(400, "Only submitted timesheets can be reviewed.");
  }

  if (input.status === "REJECTED" && !input.rejectionNote?.trim()) {
    throw new ApiError(400, "A rejection note is required.");
  }

  const updated = await prisma.timesheet.update({
    where: { id: timesheetId },
    data: {
      status: input.status,
      approvedById: reviewerUserId,
      approvedAt: new Date(),
      rejectionNote: input.status === "REJECTED" ? input.rejectionNote : null,
    },
    include: timesheetInclude,
  });

  const serialized = serializeTimesheet(updated);

  const { notifyTimesheetReviewed } = await import("@/lib/notifications/workforce");
  void notifyTimesheetReviewed(tenantId, serialized).catch((error) => {
    console.error("[notify:timesheet-reviewed]", error);
  });

  if (input.status === "APPROVED") {
    const { queueWebhookEvent } = await import("@/lib/webhooks/dispatch");
    void queueWebhookEvent(tenantId, "timesheet.approved", {
      timesheetId: serialized.id,
      employeeId: serialized.employeeId,
      periodStart: serialized.periodStart,
      periodEnd: serialized.periodEnd,
      totalHours: serialized.totalHours,
      status: serialized.status,
    });
  }

  return serialized;
}

export function formatTimesheetEmployeeName(sheet: TimesheetRecord): string {
  return formatFullName(sheet.employee.firstName, sheet.employee.lastName);
}
