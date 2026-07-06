import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import type { AuthSession } from "@/lib/auth/types";
import { resolveMobileAccessFlags } from "@/lib/security/mobile-field";
import { getAttendanceSnapshot } from "@/lib/attendance/service";
import type { AttendanceSnapshot } from "@/lib/attendance/types";
import { requireEmployeeForSession } from "@/lib/employees/resolve-employee";
import { getUnifiedNotificationFeed } from "@/lib/notifications/feed";
import { prisma } from "@/lib/prisma";
import { listDriverAssignedShifts } from "@/lib/shifts/driver-shifts";
import { countOpenTasksForEmployee } from "@/lib/tasks/service";
import type { DriverShiftRecord } from "@/lib/shifts/driver-shift";
import { isOnboardingIncomplete } from "@/lib/hr/onboarding-status";

export type MobileHomeSummary = {
  greetingName: string;
  nextShift: DriverShiftRecord | null;
  attendance: AttendanceSnapshot;
  hoursToday: number;
  unreadCount: number;
  openShiftCount: number;
  openTaskCount: number;
  onboardingStatus: string | null;
  onboardingIncomplete: boolean;
  onboardingCompletedCount: number;
  onboardingRequiredCount: number;
  /** @deprecated Use canDispatch / canTeamSchedule from security profiles. */
  isDispatcher: boolean;
  canDispatch: boolean;
  canTeamSchedule: boolean;
};

function isSameLocalDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

function computeHoursToday(punches: AttendanceSnapshot["punches"]): number {
  const now = new Date();
  const todayPunches = punches
    .filter((p) => isSameLocalDay(new Date(p.punchedAt), now))
    .sort(
      (a, b) =>
        new Date(a.punchedAt).getTime() - new Date(b.punchedAt).getTime()
    );

  let workingMs = 0;
  let clockInAt: Date | null = null;
  let breakStartAt: Date | null = null;

  for (const punch of todayPunches) {
    const at = new Date(punch.punchedAt);
    if (punch.type === "CLOCK_IN") {
      clockInAt = at;
      breakStartAt = null;
    } else if (punch.type === "BREAK_START" && clockInAt) {
      workingMs += at.getTime() - clockInAt.getTime();
      clockInAt = null;
      breakStartAt = at;
    } else if (punch.type === "BREAK_END") {
      clockInAt = at;
      breakStartAt = null;
    } else if (punch.type === "CLOCK_OUT" && clockInAt) {
      workingMs += at.getTime() - clockInAt.getTime();
      clockInAt = null;
      breakStartAt = null;
    }
  }

  if (clockInAt) {
    workingMs += now.getTime() - clockInAt.getTime();
  }

  return Math.round((workingMs / 3_600_000) * 100) / 100;
}

function pickNextShift(shifts: DriverShiftRecord[]): DriverShiftRecord | null {
  const now = Date.now();
  const upcoming = shifts
    .filter((s) => s.status === "ASSIGNED")
    .sort(
      (a, b) =>
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

  const inProgress = upcoming.find(
    (s) =>
      new Date(s.startTime).getTime() <= now &&
      new Date(s.endTime).getTime() >= now
  );
  if (inProgress) return inProgress;

  const next = upcoming.find((s) => new Date(s.startTime).getTime() >= now);
  if (next) return next;

  const today = new Date();
  return (
    upcoming.find((s) => isSameLocalDay(new Date(s.startTime), today)) ?? null
  );
}

/** Aggregated home screen data for the mobile field app (Phase 2). */
export async function getMobileHomeSummary(
  tenantId: string,
  session: AuthSession
): Promise<MobileHomeSummary> {
  const user = await enrichSessionUser(session.user);
  const employee = await requireEmployeeForSession(tenantId, user);

  const [shifts, attendance, feed, openShiftCount, openTaskCount, onboardingProfile] =
    await Promise.all([
    listDriverAssignedShifts(tenantId, employee.id),
    getAttendanceSnapshot(tenantId, employee.id),
    getUnifiedNotificationFeed({
      tenantId,
      userId: session.user.id,
      role: session.user.role,
    }),
    prisma.shift.count({
      where: { tenantId, isOpen: true, status: "UNASSIGNED" },
    }),
    countOpenTasksForEmployee(tenantId, employee.id),
    prisma.employee.findFirst({
      where: { id: employee.id, tenantId },
      select: {
        onboardingStatus: true,
        onboardingItems: {
          where: { requirement: { isActive: true, isRequired: true } },
          select: { status: true },
        },
      },
    }),
  ]);

  const onboardingStatus = onboardingProfile?.onboardingStatus ?? null;
  const onboardingRequiredCount = onboardingProfile?.onboardingItems.length ?? 0;
  const onboardingCompletedCount =
    onboardingProfile?.onboardingItems.filter((item) =>
      ["COMPLETED", "WAIVED"].includes(item.status)
    ).length ?? 0;

  const mobileAccess = resolveMobileAccessFlags(user);

  return {
    greetingName: session.user.name,
    nextShift: pickNextShift(shifts),
    attendance,
    hoursToday: computeHoursToday(attendance.punches),
    unreadCount: feed.unreadCount,
    openShiftCount,
    openTaskCount,
    onboardingStatus,
    onboardingIncomplete: isOnboardingIncomplete(onboardingStatus),
    onboardingCompletedCount,
    onboardingRequiredCount,
    isDispatcher: mobileAccess.isCoordinator,
    canDispatch: mobileAccess.canDispatch,
    canTeamSchedule: mobileAccess.canTeamSchedule,
  };
}
