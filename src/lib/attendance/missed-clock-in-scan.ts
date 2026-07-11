import { formatFullName } from "@/lib/employees/types";
import { queueNotification } from "@/lib/notifications/inapp";
import { queueEmail } from "@/lib/notifications/email";
import { queueUserPush } from "@/lib/push/notify-user";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";

const GRACE_MINUTES = 15;
const SCAN_WINDOW_MINUTES = 60;

export type MissedClockInScanResult = {
  tenantsScanned: number;
  shiftsChecked: number;
  alertsSent: number;
};

function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

function endOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(23, 59, 59, 999);
  return d;
}

async function notifySupervisorMissedClockIn(input: {
  tenantId: string;
  employeeId: string;
  driverName: string;
  shiftStart: Date;
  locationName: string | null;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId },
    select: {
      supervisor: {
        select: {
          firstName: true,
          lastName: true,
          email: true,
          userId: true,
          user: { select: { id: true, email: true, isActive: true } },
        },
      },
    },
  });

  const supervisorUserId =
    employee?.supervisor?.user?.isActive && employee.supervisor.user.id
      ? employee.supervisor.user.id
      : employee?.supervisor?.userId ?? null;

  const supervisorEmail =
    employee?.supervisor?.user?.isActive && employee.supervisor.user.email
      ? employee.supervisor.user.email
      : employee?.supervisor?.email ?? null;

  const site = input.locationName ?? "assigned shift site";
  const shiftTime = input.shiftStart.toLocaleString();
  const title = "Missed clock-in alert";
  const message = `${input.driverName} has not clocked in for their ${shiftTime} shift at ${site} (${GRACE_MINUTES}+ minutes late).`;
  const timecardUrl = `${env.app.url}/dashboard/timecard`;

  if (supervisorUserId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: supervisorUserId,
      title,
      message,
      href: "/dashboard/timesheets/corrections",
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: supervisorUserId,
      title,
      body: message,
      data: { screen: "HomeTab" },
    });
  }

  if (supervisorEmail) {
    const supervisorName = employee?.supervisor
      ? formatFullName(
          employee.supervisor.firstName,
          employee.supervisor.lastName
        )
      : "Supervisor";

    queueEmail({
      to: supervisorEmail,
      subject: `${title} — ${input.driverName}`,
      text: [
        `Hi ${supervisorName},`,
        "",
        message,
        "",
        `Review timecard corrections: ${timecardUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${supervisorName},</p>
        <p><strong>${input.driverName}</strong> has not clocked in for their scheduled shift.</p>
        <ul>
          <li><strong>Shift start:</strong> ${shiftTime}</li>
          <li><strong>Site:</strong> ${site}</li>
          <li><strong>Grace period:</strong> ${GRACE_MINUTES} minutes</li>
        </ul>
        <p><a href="${timecardUrl}">Review corrections</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }
}

export async function scanTenantMissedClockIns(
  tenantId: string,
  now = new Date()
): Promise<{ shiftsChecked: number; alertsSent: number }> {
  const graceDeadline = new Date(now.getTime() - GRACE_MINUTES * 60 * 1000);
  const windowStart = new Date(
    now.getTime() - SCAN_WINDOW_MINUTES * 60 * 1000
  );

  const shifts = await prisma.shift.findMany({
    where: {
      tenantId,
      status: "ASSIGNED",
      employeeId: { not: null },
      missedClockInNotifiedAt: null,
      startTime: {
        lte: graceDeadline,
        gte: windowStart,
      },
    },
    include: {
      employee: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          isActive: true,
        },
      },
    },
  });

  let alertsSent = 0;

  for (const shift of shifts) {
    if (!shift.employeeId || !shift.employee?.isActive) continue;

    const dayStart = startOfDay(shift.startTime);
    const dayEnd = endOfDay(shift.startTime);

    const onLeave = await prisma.leaveRequest.findFirst({
      where: {
        tenantId,
        employeeId: shift.employeeId,
        status: "APPROVED",
        startDate: { lte: dayEnd },
        endDate: { gte: dayStart },
      },
    });

    if (onLeave) continue;

    const clockIn = await prisma.timePunch.findFirst({
      where: {
        tenantId,
        employeeId: shift.employeeId,
        type: "CLOCK_IN",
        punchedAt: { gte: dayStart, lte: now },
      },
      orderBy: { punchedAt: "asc" },
    });

    if (clockIn) continue;

    const driverName = formatFullName(
      shift.employee.firstName,
      shift.employee.lastName
    );

    await notifySupervisorMissedClockIn({
      tenantId,
      employeeId: shift.employeeId,
      driverName,
      shiftStart: shift.startTime,
      locationName: shift.locationName,
    });

    await prisma.shift.update({
      where: { id: shift.id },
      data: { missedClockInNotifiedAt: now },
    });

    alertsSent += 1;
  }

  return { shiftsChecked: shifts.length, alertsSent };
}

export async function scanAllTenantsMissedClockIns(
  now = new Date()
): Promise<MissedClockInScanResult> {
  const tenants = await prisma.tenant.findMany({
    where: { isActive: true },
    select: { id: true },
  });

  let shiftsChecked = 0;
  let alertsSent = 0;

  for (const tenant of tenants) {
    const result = await scanTenantMissedClockIns(tenant.id, now);
    shiftsChecked += result.shiftsChecked;
    alertsSent += result.alertsSent;
  }

  return {
    tenantsScanned: tenants.length,
    shiftsChecked,
    alertsSent,
  };
}
