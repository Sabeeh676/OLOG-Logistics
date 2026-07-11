import { formatFullName } from "@/lib/employees/types";
import { queueEmail } from "@/lib/notifications/email";
import { queueNotification } from "@/lib/notifications/inapp";
import { queueUserPush } from "@/lib/push/notify-user";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";

export async function notifyOutOfBoundsClockIn(input: {
  tenantId: string;
  employeeId: string;
  locationName: string | null;
  distanceMeters: number | null;
  allowedRadiusMeters: number;
  blocked: boolean;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: {
      firstName: true,
      lastName: true,
      email: true,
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

  if (!employee) return;

  const driverName = formatFullName(employee.firstName, employee.lastName);
  const site = input.locationName ?? "assigned shift site";
  const variance =
    input.distanceMeters != null
      ? `${input.distanceMeters} meters outside the ${input.allowedRadiusMeters}m allowed radius`
      : "outside the allowed depot radius";
  const action = input.blocked ? "blocked" : "recorded with a warning flag";
  const reportsUrl = `${env.app.url}/dashboard/reports`;

  const supervisorUserId =
    employee.supervisor?.user?.isActive && employee.supervisor.user.id
      ? employee.supervisor.user.id
      : employee.supervisor?.userId ?? null;

  const supervisorEmail =
    employee.supervisor?.user?.isActive && employee.supervisor.user.email
      ? employee.supervisor.user.email
      : employee.supervisor?.email ?? null;

  const title = input.blocked
    ? "Out-of-bounds clock-in blocked"
    : "Out-of-bounds clock-in alert";

  const message = `${driverName} attempted to clock in at ${site} (${variance}). Punch ${action}.`;

  if (supervisorUserId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: supervisorUserId,
      title,
      message,
      href: "/dashboard/reports",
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
    const supervisorName = employee.supervisor
      ? formatFullName(
          employee.supervisor.firstName,
          employee.supervisor.lastName
        )
      : "Supervisor";

    queueEmail({
      to: supervisorEmail,
      subject: `${title} — ${driverName}`,
      text: [
        `Hi ${supervisorName},`,
        "",
        `${driverName} attempted to clock in outside the allowed geofence.`,
        "",
        `Site: ${site}`,
        `Variance: ${variance}`,
        `Result: Punch ${action}.`,
        "",
        `Review attendance: ${reportsUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${supervisorName},</p>
        <p><strong>${driverName}</strong> attempted to clock in outside the allowed geofence.</p>
        <ul>
          <li><strong>Site:</strong> ${site}</li>
          <li><strong>Variance:</strong> ${variance}</li>
          <li><strong>Result:</strong> Punch ${action}.</li>
        </ul>
        <p><a href="${reportsUrl}">Review attendance reports</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }
}
