import { formatFullName } from "@/lib/employees/types";
import { formatAppShiftTimeRange } from "@/lib/format/date";
import { queueNotification } from "@/lib/notifications/inapp";
import { prisma } from "@/lib/prisma";
import { queueRolePush, queueUserPush } from "@/lib/push/notify-user";

function formatShiftWhen(
  startTime: Date,
  endTime: Date,
  locationName: string | null
): string {
  const when = formatAppShiftTimeRange(
    startTime.toISOString(),
    endTime.toISOString()
  );
  return locationName ? `${when} at ${locationName}` : when;
}

export async function notifyOpenShiftClaimSubmitted(
  tenantId: string,
  claimId: string
): Promise<void> {
  const claim = await prisma.openShiftClaim.findFirst({
    where: { id: claimId, tenantId },
    include: {
      employee: { select: { firstName: true, lastName: true } },
      shift: { select: { startTime: true, endTime: true, locationName: true } },
    },
  });

  if (!claim) return;

  const name = formatFullName(claim.employee.firstName, claim.employee.lastName);
  const when = formatShiftWhen(
    claim.shift.startTime,
    claim.shift.endTime,
    claim.shift.locationName
  );

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "SUPERVISOR",
    title: "Open shift claim pending",
    message: `${name} claimed an open shift: ${when}.`,
    href: "/dashboard/marketplace",
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "Open shift claim pending",
    message: `${name} claimed an open shift: ${when}.`,
    href: "/dashboard/marketplace",
  });

  queueRolePush({
    tenantId,
    roles: ["SUPERVISOR", "COMPANY_ADMIN"],
    title: "Open shift claim pending",
    body: `${name} claimed ${when}`,
    data: { screen: "OpenTab" },
  });
}

export async function notifyOpenShiftClaimResolved(input: {
  tenantId: string;
  claimId: string;
  rejectedClaimIds?: string[];
}): Promise<void> {
  const claim = await prisma.openShiftClaim.findFirst({
    where: { id: input.claimId, tenantId: input.tenantId },
    include: {
      employee: { select: { userId: true } },
      shift: { select: { startTime: true, endTime: true, locationName: true } },
    },
  });

  if (!claim) return;

  const when = formatShiftWhen(
    claim.shift.startTime,
    claim.shift.endTime,
    claim.shift.locationName
  );

  if (claim.employee.userId) {
    if (claim.status === "APPROVED") {
      const message = `Your claim for ${when} was approved.`;
      queueNotification({
        tenantId: input.tenantId,
        audience: "USER",
        userId: claim.employee.userId,
        title: "Open shift claim approved",
        message,
        href: "/dashboard/my-schedule",
      });
      queueUserPush({
        tenantId: input.tenantId,
        userId: claim.employee.userId,
        title: "Open shift claim approved",
        body: message,
        data: { screen: "ShiftsTab" },
      });
    } else if (claim.status === "REJECTED") {
      const message = `Your claim for ${when} was not approved.`;
      queueNotification({
        tenantId: input.tenantId,
        audience: "USER",
        userId: claim.employee.userId,
        title: "Open shift claim declined",
        message,
        href: "/dashboard/marketplace",
      });
      queueUserPush({
        tenantId: input.tenantId,
        userId: claim.employee.userId,
        title: "Open shift claim declined",
        body: message,
        data: { screen: "OpenTab" },
      });
    }
  }

  if (!input.rejectedClaimIds?.length) return;

  const rejected = await prisma.openShiftClaim.findMany({
    where: {
      tenantId: input.tenantId,
      id: { in: input.rejectedClaimIds },
      status: "REJECTED",
    },
    include: {
      employee: { select: { userId: true } },
    },
  });

  for (const other of rejected) {
    if (!other.employee.userId || other.id === claim.id) continue;
    const message = `Your claim for ${when} was not approved.`;
    queueNotification({
      tenantId: input.tenantId,
      audience: "USER",
      userId: other.employee.userId,
      title: "Open shift claim declined",
      message,
      href: "/dashboard/marketplace",
    });
    queueUserPush({
      tenantId: input.tenantId,
      userId: other.employee.userId,
      title: "Open shift claim declined",
      body: message,
      data: { screen: "OpenTab" },
    });
  }
}

export async function notifyShiftSwapSubmitted(
  tenantId: string,
  swapId: string
): Promise<void> {
  const swap = await prisma.shiftSwap.findFirst({
    where: { id: swapId, tenantId },
    include: {
      requester: { select: { firstName: true, lastName: true } },
      requesterShift: {
        select: { startTime: true, endTime: true, locationName: true },
      },
    },
  });

  if (!swap) return;

  const name = formatFullName(swap.requester.firstName, swap.requester.lastName);
  const when = formatShiftWhen(
    swap.requesterShift.startTime,
    swap.requesterShift.endTime,
    swap.requesterShift.locationName
  );

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "SUPERVISOR",
    title: "Shift swap pending approval",
    message: `${name} requested a shift swap for ${when}.`,
    href: "/dashboard/marketplace",
  });

  queueNotification({
    tenantId,
    audience: "ROLE",
    role: "COMPANY_ADMIN",
    title: "Shift swap pending approval",
    message: `${name} requested a shift swap for ${when}.`,
    href: "/dashboard/marketplace",
  });

  queueRolePush({
    tenantId,
    roles: ["SUPERVISOR", "COMPANY_ADMIN"],
    title: "Shift swap pending",
    body: `${name} requested a swap for ${when}`,
    data: { screen: "OpenTab" },
  });
}

export async function notifyShiftSwapResolved(
  tenantId: string,
  swapId: string
): Promise<void> {
  const swap = await prisma.shiftSwap.findFirst({
    where: { id: swapId, tenantId },
    include: {
      requester: { select: { userId: true, firstName: true, lastName: true } },
      targetEmployee: { select: { userId: true } },
      requesterShift: {
        select: { startTime: true, endTime: true, locationName: true },
      },
    },
  });

  if (!swap) return;

  const when = formatShiftWhen(
    swap.requesterShift.startTime,
    swap.requesterShift.endTime,
    swap.requesterShift.locationName
  );

  const approved = swap.status === "APPROVED";
  const title = approved ? "Shift swap approved" : "Shift swap declined";
  const body = approved
    ? `Your swap request for ${when} was approved.`
    : `Your swap request for ${when} was not approved.`;

  if (swap.requester.userId) {
    queueNotification({
      tenantId,
      audience: "USER",
      userId: swap.requester.userId,
      title,
      message: body,
      href: "/dashboard/my-schedule",
    });
    queueUserPush({
      tenantId,
      userId: swap.requester.userId,
      title,
      body,
      data: { screen: "ShiftsTab" },
    });
  }

  if (approved && swap.targetEmployee?.userId) {
    const targetMessage = "A shift swap affecting your schedule was approved.";
    queueNotification({
      tenantId,
      audience: "USER",
      userId: swap.targetEmployee.userId,
      title: "Shift swap approved",
      message: targetMessage,
      href: "/dashboard/my-schedule",
    });
    queueUserPush({
      tenantId,
      userId: swap.targetEmployee.userId,
      title: "Shift swap approved",
      body: targetMessage,
      data: { screen: "ShiftsTab" },
    });
  }
}
