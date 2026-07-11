import type { LicenseAlertWindow } from "@/lib/compliance/types";
import { LICENSE_ALERT_WINDOW_LABELS } from "@/lib/compliance/types";
import type { DocumentExpiryBucket } from "@/lib/reports/types";
import { DOCUMENT_EXPIRY_BUCKET_LABELS } from "@/lib/reports/types";
import { formatFullName } from "@/lib/employees/types";
import { formatAppDateRange, formatAppShiftTimeRange } from "@/lib/format/date";
import { LEAVE_STATUS_LABELS, LEAVE_TYPE_LABELS } from "@/lib/leave/types";
import type { LeaveRequestRecord } from "@/lib/leave/types";
import { queueEmail } from "@/lib/notifications/email";
import { queueNotification } from "@/lib/notifications/inapp";
import { queueRolePush, queueUserPush } from "@/lib/push/notify-user";
import { prisma } from "@/lib/prisma";
import { env } from "@/lib/env";
import { workItemHref } from "@/lib/work-items/service";
import type { TimesheetRecord } from "@/lib/timesheets/types";
import { formatHours } from "@/lib/timesheets/types";

async function getApproverEmails(tenantId: string): Promise<string[]> {
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      role: { in: ["COMPANY_ADMIN", "SUPERVISOR"] },
    },
    select: { email: true },
  });

  return users.map((user) => user.email);
}

async function getCompanyAdminEmails(tenantId: string): Promise<string[]> {
  const users = await prisma.user.findMany({
    where: {
      tenantId,
      isActive: true,
      role: "COMPANY_ADMIN",
    },
    select: { email: true },
  });

  return users.map((user) => user.email);
}

async function getSupervisorEmailsForEmployee(
  tenantId: string,
  employeeId: string
): Promise<string[]> {
  const employee = await prisma.employee.findFirst({
    where: { id: employeeId, tenantId, isActive: true },
    select: {
      supervisor: {
        select: {
          email: true,
          user: { select: { email: true, isActive: true } },
        },
      },
    },
  });

  const emails = new Set<string>();
  if (employee?.supervisor?.user?.isActive && employee.supervisor.user.email) {
    emails.add(employee.supervisor.user.email);
  } else if (employee?.supervisor?.email) {
    emails.add(employee.supervisor.email);
  }

  return [...emails];
}

export async function notifyShiftAssigned(input: {
  tenantId: string;
  employeeId: string;
  shiftId: string;
  startTime: Date;
  endTime: Date;
  locationName: string | null;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true },
  });

  if (!employee?.email) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const when = formatAppShiftTimeRange(
    input.startTime.toISOString(),
    input.endTime.toISOString()
  );
  const location = input.locationName ? ` at ${input.locationName}` : "";
  const scheduleUrl = `${env.app.url}/dashboard/my-schedule`;

  const employeeUser = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { userId: true },
  });

  queueEmail({
    to: employee.email,
    subject: "New shift assigned — OLOG Logistics",
    text: [
      `Hi ${name},`,
      "",
      `You have been assigned a new shift:`,
      when + location,
      "",
      `View your schedule: ${scheduleUrl}`,
      "",
      "— OLOG Logistics",
    ].join("\n"),
    html: `
      <p>Hi ${name},</p>
      <p>You have been assigned a new shift:</p>
      <p><strong>${when}</strong>${location ? ` · ${input.locationName}` : ""}</p>
      <p><a href="${scheduleUrl}">View your schedule</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  if (employeeUser?.userId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employeeUser.userId,
      title: "New shift assigned",
      message: `You have a new shift: ${when}${location}.`,
      href: workItemHref(`SHIFT:${input.shiftId}`),
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employeeUser.userId,
      title: "New shift assigned",
      body: `${when}${location}`,
      data: { screen: "ShiftsTab" },
    });
  }
}

export async function notifyScheduleWeekPublished(input: {
  tenantId: string;
  employeeId: string;
  shiftIds: string[];
  weekStart: Date;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true, userId: true },
  });

  if (!employee?.email) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const weekEnd = new Date(input.weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekLabel = formatAppDateRange(input.weekStart, weekEnd);
  const count = input.shiftIds.length;
  const scheduleUrl = `${env.app.url}/dashboard/my-schedule`;

  queueEmail({
    to: employee.email,
    subject: "Your schedule has been published — OLOG Logistics",
    text: [
      `Hi ${name},`,
      "",
      `Your schedule for ${weekLabel} has been published with ${count} shift${count === 1 ? "" : "s"}.`,
      "",
      `View your schedule: ${scheduleUrl}`,
      "",
      "— OLOG Logistics",
    ].join("\n"),
    html: `
      <p>Hi ${name},</p>
      <p>Your schedule for <strong>${weekLabel}</strong> has been published with <strong>${count}</strong> shift${count === 1 ? "" : "s"}.</p>
      <p><a href="${scheduleUrl}">View your schedule</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  if (employee.userId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employee.userId,
      title: "Schedule published",
      message: `Your schedule for ${weekLabel} is ready (${count} shift${count === 1 ? "" : "s"}).`,
      href: "/dashboard/my-schedule",
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employee.userId,
      title: "Schedule published",
      body: `${weekLabel}: ${count} shift${count === 1 ? "" : "s"}`,
      data: { screen: "ShiftsTab" },
    });
  }
}

export async function notifyRosterWeekPublished(input: {
  tenantId: string;
  employeeId: string;
  weekStart: Date;
  assignmentCount: number;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true, userId: true },
  });

  if (!employee) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const weekEnd = new Date(input.weekStart);
  weekEnd.setDate(weekEnd.getDate() + 6);
  const weekLabel = formatAppDateRange(input.weekStart, weekEnd);
  const count = input.assignmentCount;
  const rosterUrl = `${env.app.url}/dashboard/my-schedule`;

  if (employee.email) {
    queueEmail({
      to: employee.email,
      subject: "Your weekly roster is published — OLOG Logistics",
      text: [
        `Hi ${name},`,
        "",
        `Your roster for ${weekLabel} has been published (${count} day${count === 1 ? "" : "s"} assigned).`,
        "",
        `View your roster: ${rosterUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${name},</p>
        <p>Your roster for <strong>${weekLabel}</strong> has been published (${count} day${count === 1 ? "" : "s"} assigned).</p>
        <p><a href="${rosterUrl}">View your roster</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  if (employee.userId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employee.userId,
      title: "Roster published",
      message: `Your roster for ${weekLabel} is ready.`,
      href: "/dashboard/my-schedule",
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employee.userId,
      title: "Roster published",
      body: `${weekLabel}: ${count} day${count === 1 ? "" : "s"} assigned`,
      data: { screen: "MyRoster" },
    });
  }
}

export async function notifyLeaveStatusUpdated(
  tenantId: string,
  request: LeaveRequestRecord
): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: request.employeeId, tenantId },
    select: { email: true, firstName: true, lastName: true },
  });

  if (!employee?.email) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const statusLabel = LEAVE_STATUS_LABELS[request.status];
  const typeLabel = LEAVE_TYPE_LABELS[request.leaveType];
  const range = formatAppDateRange(
    new Date(`${request.startDate}T12:00:00`),
    new Date(`${request.endDate}T12:00:00`)
  );
  const leaveUrl = `${env.app.url}/dashboard/leave`;

  const lines = [
    `Hi ${name},`,
    "",
    `Your ${typeLabel} leave request (${range}) has been ${statusLabel.toLowerCase()}.`,
  ];

  if (request.status === "REJECTED" && request.rejectionNote) {
    lines.push("", `Note from your supervisor: ${request.rejectionNote}`);
  }

  lines.push("", `Review details: ${leaveUrl}`, "", "— OLOG Logistics");

  queueEmail({
    to: employee.email,
    subject: `Leave request ${statusLabel.toLowerCase()} — OLOG Logistics`,
    text: lines.join("\n"),
    html: `
      <p>Hi ${name},</p>
      <p>Your <strong>${typeLabel}</strong> leave request (${range}) has been <strong>${statusLabel.toLowerCase()}</strong>.</p>
      ${
        request.status === "REJECTED" && request.rejectionNote
          ? `<p><strong>Note:</strong> ${request.rejectionNote}</p>`
          : ""
      }
      <p><a href="${leaveUrl}">View leave requests</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  if (request.employee?.id) {
    const employeeUser = await prisma.employee.findFirst({
      where: { id: request.employeeId, tenantId, isActive: true },
      select: { userId: true },
    });

    if (employeeUser?.userId) {
      const leaveMessage = `Your leave request was ${statusLabel.toLowerCase()}.${
        request.status === "REJECTED" && request.rejectionNote
          ? ` Note: ${request.rejectionNote}`
          : ""
      }`;

      queueNotification({
        tenantId,
        audience: "USER",
        userId: employeeUser.userId,
        title: "Leave request updated",
        message: leaveMessage,
        href: "/dashboard/leave",
      });

      queueUserPush({
        tenantId,
        userId: employeeUser.userId,
        title:
          request.status === "APPROVED"
            ? "Leave approved"
            : request.status === "REJECTED"
              ? "Leave declined"
              : "Leave request updated",
        body: leaveMessage,
        data: { screen: "Leave" },
      });
    }
  }
}

export async function notifyLicenseExpiring(input: {
  tenantId: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  licenseExpiration: string;
  expirationLabel: string;
  window: LicenseAlertWindow;
  daysUntilExpiration: number;
}): Promise<void> {
  const windowLabel = LICENSE_ALERT_WINDOW_LABELS[input.window];
  const reportsUrl = `${env.app.url}/dashboard/reports`;
  const employeesUrl = `${env.app.url}/employees`;

  const driverSubject =
    input.window === "EXPIRED"
      ? "Action required: commercial license expired — OLOG Logistics"
      : `License expiring soon (${windowLabel}) — OLOG Logistics`;

  const driverText = [
    `Hi ${input.employeeName},`,
    "",
    input.window === "EXPIRED"
      ? `Your commercial driver license expired on ${input.expirationLabel}.`
      : `Your commercial driver license expires on ${input.expirationLabel} (${input.daysUntilExpiration} day(s) remaining).`,
    "",
    "Please renew your license and update your employee profile with your company administrator.",
    "",
    "— OLOG Logistics",
  ].join("\n");

  queueEmail({
    to: input.employeeEmail,
    subject: driverSubject,
    text: driverText,
    html: `
      <p>Hi ${input.employeeName},</p>
      <p>${
        input.window === "EXPIRED"
          ? `Your commercial driver license <strong>expired</strong> on <strong>${input.expirationLabel}</strong>.`
          : `Your commercial driver license expires on <strong>${input.expirationLabel}</strong> (${input.daysUntilExpiration} day(s) remaining).`
      }</p>
      <p>Please renew your license and update your employee profile with your company administrator.</p>
      <p>— OLOG Logistics</p>
    `,
  });

  const adminEmails = await getCompanyAdminEmails(input.tenantId);
  if (adminEmails.length === 0) return;

  queueEmail({
    to: adminEmails,
    subject: `License compliance alert: ${input.employeeName} — ${windowLabel}`,
    text: [
      `Driver license compliance alert for ${input.employeeName}.`,
      `Status: ${windowLabel}`,
      `Expiration: ${input.expirationLabel}`,
      "",
      `Review employees: ${employeesUrl}`,
      `License compliance report: ${reportsUrl}`,
      "",
      "— OLOG Logistics",
    ].join("\n"),
    html: `
      <p><strong>License compliance alert</strong> for ${input.employeeName}.</p>
      <p>Status: <strong>${windowLabel}</strong><br/>Expiration: <strong>${input.expirationLabel}</strong></p>
      <p><a href="${employeesUrl}">Review employees</a> · <a href="${reportsUrl}">License compliance report</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  const employeeUser = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { userId: true },
  });

  if (employeeUser?.userId) {
    const licenseMessage =
      input.window === "EXPIRED"
        ? `Your commercial license expired on ${input.expirationLabel}.`
        : `Your commercial license expires on ${input.expirationLabel} (${input.daysUntilExpiration} day(s)).`;

    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employeeUser.userId,
      title: input.window === "EXPIRED" ? "License expired" : "License expiring soon",
      message: licenseMessage,
      href: "/employees",
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employeeUser.userId,
      title: input.window === "EXPIRED" ? "License expired" : "License expiring soon",
      body: licenseMessage,
      data: { screen: "HomeTab" },
    });
  }

  queueNotification({
    tenantId: input.tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "License compliance alert",
    message: `${input.employeeName}: ${windowLabel}.`,
    href: "/dashboard/reports",
  });

  queueRolePush({
    tenantId: input.tenantId,
    roles: ["COMPANY_ADMIN"],
    title: "License compliance alert",
    body: `${input.employeeName}: ${windowLabel}.`,
    data: { screen: "HomeTab" },
  });
}

export async function notifyDocumentExpiring(input: {
  tenantId: string;
  documentId: string;
  employeeId: string;
  employeeName: string;
  employeeEmail: string;
  documentTitle: string;
  documentCategory: string;
  expiresAt: string;
  expirationLabel: string;
  bucket: DocumentExpiryBucket;
  daysUntilExpiration: number;
}): Promise<void> {
  const windowLabel = DOCUMENT_EXPIRY_BUCKET_LABELS[input.bucket];
  const reportsUrl = `${env.app.url}/dashboard/reports`;
  const hrUrl = `${env.app.url}/dashboard/hr`;

  const employeeSubject =
    input.bucket === "EXPIRED"
      ? `Action required: ${input.documentTitle} expired — OLOG Logistics`
      : `Document expiring soon (${windowLabel}) — OLOG Logistics`;

  const employeeText = [
    `Hi ${input.employeeName},`,
    "",
    input.bucket === "EXPIRED"
      ? `Your document "${input.documentTitle}" expired on ${input.expirationLabel}.`
      : `Your document "${input.documentTitle}" expires on ${input.expirationLabel} (${input.daysUntilExpiration} day(s) remaining).`,
    "",
    "Please upload a renewed document or contact your administrator.",
    "",
    "— OLOG Logistics",
  ].join("\n");

  queueEmail({
    to: input.employeeEmail,
    subject: employeeSubject,
    text: employeeText,
    html: `
      <p>Hi ${input.employeeName},</p>
      <p>${
        input.bucket === "EXPIRED"
          ? `Your document <strong>${input.documentTitle}</strong> expired on <strong>${input.expirationLabel}</strong>.`
          : `Your document <strong>${input.documentTitle}</strong> expires on <strong>${input.expirationLabel}</strong> (${input.daysUntilExpiration} day(s) remaining).`
      }</p>
      <p>Please upload a renewed document or contact your administrator.</p>
      <p>— OLOG Logistics</p>
    `,
  });

  const adminEmails = await getCompanyAdminEmails(input.tenantId);
  if (adminEmails.length > 0) {
    queueEmail({
      to: adminEmails,
      subject: `HR document alert: ${input.employeeName} — ${input.documentTitle}`,
      text: [
        `Document expiry alert for ${input.employeeName}.`,
        `Document: ${input.documentTitle} (${input.documentCategory})`,
        `Status: ${windowLabel}`,
        `Expiration: ${input.expirationLabel}`,
        "",
        `Review HR: ${hrUrl}`,
        `Document expiry report: ${reportsUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p><strong>Document expiry alert</strong> for ${input.employeeName}.</p>
        <p>Document: <strong>${input.documentTitle}</strong> (${input.documentCategory})<br/>
        Status: <strong>${windowLabel}</strong><br/>
        Expiration: <strong>${input.expirationLabel}</strong></p>
        <p><a href="${hrUrl}">Review HR</a> · <a href="${reportsUrl}">Document expiry report</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  const employeeUser = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { userId: true },
  });

  if (employeeUser?.userId) {
    const message =
      input.bucket === "EXPIRED"
        ? `"${input.documentTitle}" expired on ${input.expirationLabel}.`
        : `"${input.documentTitle}" expires on ${input.expirationLabel} (${input.daysUntilExpiration} day(s)).`;

    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employeeUser.userId,
      title: input.bucket === "EXPIRED" ? "Document expired" : "Document expiring soon",
      message,
      href: "/dashboard/hr",
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employeeUser.userId,
      title: input.bucket === "EXPIRED" ? "Document expired" : "Document expiring soon",
      body: message,
      data: { screen: "HomeTab" },
    });
  }

  queueNotification({
    tenantId: input.tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "HR document expiry alert",
    message: `${input.employeeName}: ${input.documentTitle} — ${windowLabel}.`,
    href: "/dashboard/hr",
  });

  queueRolePush({
    tenantId: input.tenantId,
    roles: ["COMPANY_ADMIN"],
    title: "HR document expiry alert",
    body: `${input.employeeName}: ${input.documentTitle} — ${windowLabel}.`,
    data: { screen: "HomeTab" },
  });
}

export async function notifyShiftUpdated(input: {
  tenantId: string;
  employeeId: string;
  shiftId: string;
  startTime: Date;
  endTime: Date;
  locationName: string | null;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true },
  });

  if (!employee?.email) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const when = formatAppShiftTimeRange(
    input.startTime.toISOString(),
    input.endTime.toISOString()
  );
  const location = input.locationName ? ` at ${input.locationName}` : "";
  const scheduleUrl = `${env.app.url}/dashboard/my-schedule`;

  queueEmail({
    to: employee.email,
    subject: "Your shift was updated — OLOG Logistics",
    text: [
      `Hi ${name},`,
      "",
      "An administrator updated one of your assigned shifts:",
      when + location,
      "",
      `View your schedule: ${scheduleUrl}`,
      "",
      "— OLOG Logistics",
    ].join("\n"),
    html: `
      <p>Hi ${name},</p>
      <p>An administrator updated one of your assigned shifts:</p>
      <p><strong>${when}</strong>${location ? ` · ${input.locationName}` : ""}</p>
      <p><a href="${scheduleUrl}">View your schedule</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  const employeeUser = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { userId: true },
  });

  if (employeeUser?.userId) {
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: employeeUser.userId,
      title: "Shift updated",
      message: `An administrator updated your shift: ${when}${location}.`,
      href: workItemHref(`SHIFT:${input.shiftId}`),
    });

    queueUserPush({
      tenantId: input.tenantId,
      userId: employeeUser.userId,
      title: "Shift updated",
      body: `${when}${location}`,
      data: { screen: "ShiftsTab" },
    });
  }
}

/** In-app + push when a driver's shift is cancelled or unassigned (no email). */
export async function notifyShiftRemoved(input: {
  tenantId: string;
  employeeId: string;
  shiftId: string;
  startTime: Date;
  endTime: Date;
  locationName: string | null;
  reason: "cancelled" | "unassigned";
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { userId: true },
  });

  if (!employee?.userId) return;

  const when = formatAppShiftTimeRange(
    input.startTime.toISOString(),
    input.endTime.toISOString()
  );
  const location = input.locationName ? ` at ${input.locationName}` : "";
  const title =
    input.reason === "cancelled" ? "Shift cancelled" : "Shift unassigned";
  const message =
    input.reason === "cancelled"
      ? `Your shift was cancelled: ${when}${location}.`
      : `You were removed from a shift: ${when}${location}.`;

  queueNotification({
    tenantId: input.tenantId,
    audience: "USER",
    userId: employee.userId,
    title,
    message,
    href: "/dashboard/my-schedule",
  });

  queueUserPush({
    tenantId: input.tenantId,
    userId: employee.userId,
    title,
    body: message,
    data: { screen: "ShiftsTab" },
  });
}

export async function notifyDispatchAssigned(input: {
  tenantId: string;
  employeeId: string;
  routeId: string;
  routeNumber: string;
  origin: string;
  destination: string;
  vehicleLabel: string | null;
  deployed: boolean;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true, userId: true },
  });

  if (!employee) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const routeLine = `${input.origin} → ${input.destination}`;
  const vehicleLine = input.vehicleLabel ? ` Vehicle: ${input.vehicleLabel}.` : "";
  const title = input.deployed ? "Dispatch deployed" : "New dispatch assigned";
  const intro = input.deployed
    ? "Your dispatch is now active:"
    : "You have been assigned to a dispatch:";
  const dashboardUrl = `${env.app.url}/dashboard`;

  if (employee.email) {
    queueEmail({
      to: employee.email,
      subject: `${title} — OLOG Logistics`,
      text: [
        `Hi ${name},`,
        "",
        intro,
        `Route ${input.routeNumber}: ${routeLine}.${vehicleLine}`,
        "",
        `Open the app: ${dashboardUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${name},</p>
        <p>${intro}</p>
        <p><strong>Route ${input.routeNumber}</strong><br/>${routeLine}${vehicleLine ? `<br/>${vehicleLine.trim()}` : ""}</p>
        <p><a href="${dashboardUrl}">Open OLOG Logistics</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  if (!employee.userId) return;

  queueNotification({
    tenantId: input.tenantId,
    audience: "USER",
    userId: employee.userId,
    title,
    message: `Route ${input.routeNumber}: ${routeLine}.${vehicleLine}`,
    href: workItemHref(`DISPATCH:${input.routeId}`),
  });

  queueUserPush({
    tenantId: input.tenantId,
    userId: employee.userId,
    title,
    body: `${input.routeNumber}: ${routeLine}`,
    data: { screen: "HomeTab", routeId: input.routeId },
  });
}

export async function notifyDispatchUpdated(input: {
  tenantId: string;
  employeeId: string;
  routeId: string;
  routeNumber: string;
  origin: string;
  destination: string;
  vehicleLabel: string | null;
}): Promise<void> {
  const employee = await prisma.employee.findFirst({
    where: { id: input.employeeId, tenantId: input.tenantId, isActive: true },
    select: { email: true, firstName: true, lastName: true, userId: true },
  });

  if (!employee) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const routeLine = `${input.origin} → ${input.destination}`;
  const vehicleLine = input.vehicleLabel ? ` Vehicle: ${input.vehicleLabel}.` : "";
  const dashboardUrl = `${env.app.url}/dashboard`;

  if (employee.email) {
    queueEmail({
      to: employee.email,
      subject: "Dispatch updated — OLOG Logistics",
      text: [
        `Hi ${name},`,
        "",
        "Your dispatch assignment was updated:",
        `Route ${input.routeNumber}: ${routeLine}.${vehicleLine}`,
        "",
        `Open the app: ${dashboardUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${name},</p>
        <p>Your dispatch assignment was updated:</p>
        <p><strong>Route ${input.routeNumber}</strong><br/>${routeLine}${vehicleLine ? `<br/>${vehicleLine.trim()}` : ""}</p>
        <p><a href="${dashboardUrl}">Open OLOG Logistics</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  if (!employee.userId) return;

  queueNotification({
    tenantId: input.tenantId,
    audience: "USER",
    userId: employee.userId,
    title: "Dispatch updated",
    message: `Route ${input.routeNumber}: ${routeLine}.${vehicleLine}`,
    href: workItemHref(`DISPATCH:${input.routeId}`),
  });

  queueUserPush({
    tenantId: input.tenantId,
    userId: employee.userId,
    title: "Dispatch updated",
    body: `${input.routeNumber}: ${routeLine}`,
    data: { screen: "HomeTab", routeId: input.routeId },
  });
}

export async function notifyLeaveSubmitted(
  tenantId: string,
  request: LeaveRequestRecord
): Promise<void> {
  const supervisorEmails = await getSupervisorEmailsForEmployee(
    tenantId,
    request.employeeId
  );
  const adminEmails = await getCompanyAdminEmails(tenantId);
  const recipients = [...new Set([...supervisorEmails, ...adminEmails])];

  if (recipients.length === 0) return;

  const employee = request.employee;
  const name = formatFullName(employee.firstName, employee.lastName);
  const typeLabel = LEAVE_TYPE_LABELS[request.leaveType];
  const range = formatAppDateRange(
    new Date(`${request.startDate}T12:00:00`),
    new Date(`${request.endDate}T12:00:00`)
  );
  const approvalsUrl = `${env.app.url}/dashboard/leave/approvals`;

  queueEmail({
    to: recipients,
    subject: `New leave request from ${name}`,
    text: [
      `${name} submitted a ${typeLabel} leave request for ${range}.`,
      request.reason ? `Reason: ${request.reason}` : "",
      "",
      `Review pending approvals: ${approvalsUrl}`,
      "",
      "— OLOG Logistics",
    ]
      .filter(Boolean)
      .join("\n"),
    html: `
      <p><strong>${name}</strong> submitted a <strong>${typeLabel}</strong> leave request for <strong>${range}</strong>.</p>
      ${request.reason ? `<p>Reason: ${request.reason}</p>` : ""}
      <p><a href="${approvalsUrl}">Review leave approvals</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "SUPERVISOR",
    title: "New leave request submitted",
    message: `${name} submitted a ${typeLabel} request for ${range}.${
      request.reason ? ` Reason: ${request.reason}` : ""
    }`,
    href: "/dashboard/leave/approvals",
  });

  queueRolePush({
    tenantId,
    roles: ["SUPERVISOR", "COMPANY_ADMIN"],
    title: "New leave request",
    body: `${name} submitted ${typeLabel} leave for ${range}`,
    data: { screen: "HomeTab" },
  });
}

export async function notifyTimesheetSubmitted(
  tenantId: string,
  timesheet: TimesheetRecord
): Promise<void> {
  const approverEmails = await getApproverEmails(tenantId);
  if (approverEmails.length === 0) return;

  const employee = timesheet.employee;
  const name = formatFullName(employee.firstName, employee.lastName);
  const period = formatAppDateRange(
    new Date(`${timesheet.periodStart}T12:00:00`),
    new Date(`${timesheet.periodEnd}T12:00:00`)
  );
  const approvalsUrl = `${env.app.url}/dashboard/timesheets`;

  queueEmail({
    to: approverEmails,
    subject: `Timesheet submitted for approval — ${name}`,
    text: [
      `${name} submitted a timesheet for ${period}.`,
      `Total hours: ${formatHours(timesheet.totalHours)}`,
      "",
      `Review pending approvals: ${approvalsUrl}`,
      "",
      "— OLOG Logistics",
    ].join("\n"),
    html: `
      <p><strong>${name}</strong> submitted a timesheet for <strong>${period}</strong>.</p>
      <p>Total hours: <strong>${formatHours(timesheet.totalHours)}</strong></p>
      <p><a href="${approvalsUrl}">Review timesheet approvals</a></p>
      <p>— OLOG Logistics</p>
    `,
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "SUPERVISOR",
    title: "Timesheet awaiting approval",
    message: `${name} submitted a timesheet for ${period} (${formatHours(timesheet.totalHours)} total).`,
    href: "/dashboard/timesheets",
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "Timesheet awaiting approval",
    message: `${name} submitted a timesheet for ${period} (${formatHours(timesheet.totalHours)} total).`,
    href: "/dashboard/timesheets",
  });

  queueRolePush({
    tenantId,
    roles: ["SUPERVISOR", "COMPANY_ADMIN"],
    title: "Timesheet awaiting approval",
    body: `${name} submitted ${period} (${formatHours(timesheet.totalHours)} hrs)`,
    data: { screen: "HomeTab" },
  });
}

export async function notifyTimesheetReviewed(
  tenantId: string,
  timesheet: TimesheetRecord
): Promise<void> {
  if (timesheet.status !== "APPROVED" && timesheet.status !== "REJECTED") {
    return;
  }

  const employee = await prisma.employee.findFirst({
    where: { id: timesheet.employeeId, tenantId, isActive: true },
    select: {
      email: true,
      firstName: true,
      lastName: true,
      userId: true,
    },
  });

  if (!employee) return;

  const name = formatFullName(employee.firstName, employee.lastName);
  const period = formatAppDateRange(
    new Date(`${timesheet.periodStart}T12:00:00`),
    new Date(`${timesheet.periodEnd}T12:00:00`)
  );
  const approved = timesheet.status === "APPROVED";
  const statusLabel = approved ? "approved" : "rejected";
  const title = approved ? "Timesheet approved" : "Timesheet rejected";
  const note =
    !approved && timesheet.rejectionNote?.trim()
      ? timesheet.rejectionNote.trim()
      : null;
  const message = note
    ? `Your timesheet for ${period} was ${statusLabel}. Note: ${note}`
    : `Your timesheet for ${period} was ${statusLabel}.`;
  const timesheetUrl = `${env.app.url}/dashboard/timecard`;

  if (employee.email) {
    queueEmail({
      to: employee.email,
      subject: `${title} — OLOG Logistics`,
      text: [
        `Hi ${name},`,
        "",
        message,
        `Total hours: ${formatHours(timesheet.totalHours)}`,
        "",
        `Open timecard: ${timesheetUrl}`,
        "",
        "— OLOG Logistics",
      ].join("\n"),
      html: `
        <p>Hi ${name},</p>
        <p>${message}</p>
        <p>Total hours: <strong>${formatHours(timesheet.totalHours)}</strong></p>
        <p><a href="${timesheetUrl}">Open your timecard</a></p>
        <p>— OLOG Logistics</p>
      `,
    });
  }

  if (!employee.userId) return;

  queueNotification({
    tenantId,
    audience: "USER",
    userId: employee.userId,
    title,
    message,
    href: "/dashboard/timecard",
  });

  queueUserPush({
    tenantId,
    userId: employee.userId,
    title,
    body: message,
    data: { screen: "Timecard" },
  });
}
