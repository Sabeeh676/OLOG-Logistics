import {
  computeDayPunchMetrics,
  currentMonthParam,
  formatMinutesAsHours,
  getMonthDateRange,
  toDateKey,
} from "@/lib/attendance/hours";
import { resolvePunctuality, type PunctualityStatus } from "@/lib/attendance/punctuality";
import { serializeTimePunch, type TimePunchRecord } from "@/lib/attendance/types";
import { prisma } from "@/lib/prisma";

export type DailyAttendanceRecord = {
  date: string;
  scheduledShift: {
    id: string;
    startTime: string;
    endTime: string;
    location: string | null;
  } | null;
  clockIn: string | null;
  clockOut: string | null;
  breakMinutes: number;
  minutesWorked: number;
  hoursWorkedLabel: string;
  punctuality: PunctualityStatus;
  latenessMinutes: number | null;
  punchCount: number;
};

export type MonthlyAttendanceSummary = {
  month: string;
  days: DailyAttendanceRecord[];
  totals: {
    scheduledDays: number;
    daysWorked: number;
    totalMinutesWorked: number;
    totalHoursLabel: string;
    onTimeDays: number;
    lateDays: number;
    absentDays: number;
    incompleteDays: number;
  };
};

function pickPrimaryShiftForDay(
  shifts: Array<{
    id: string;
    startTime: Date;
    endTime: Date;
    locationName: string | null;
  }>,
  dateKey: string
) {
  const dayShifts = shifts.filter((shift) => toDateKey(shift.startTime) === dateKey);
  if (dayShifts.length === 0) return null;
  return dayShifts.sort(
    (a, b) => a.startTime.getTime() - b.startTime.getTime()
  )[0];
}

function groupPunchesByDate(punches: TimePunchRecord[]): Map<string, TimePunchRecord[]> {
  const map = new Map<string, TimePunchRecord[]>();
  for (const punch of punches) {
    const key = toDateKey(new Date(punch.punchedAt));
    const list = map.get(key) ?? [];
    list.push(punch);
    map.set(key, list);
  }
  return map;
}

export async function getMonthlyAttendanceSummary(
  tenantId: string,
  employeeId: string,
  month: string = currentMonthParam()
): Promise<MonthlyAttendanceSummary> {
  const { start, end } = getMonthDateRange(month);
  const now = new Date();
  const todayKey = toDateKey(now);

  const [punchesRaw, shifts] = await Promise.all([
    prisma.timePunch.findMany({
      where: {
        tenantId,
        employeeId,
        punchedAt: { gte: start, lte: end },
      },
      orderBy: { punchedAt: "asc" },
    }),
    prisma.shift.findMany({
      where: {
        tenantId,
        employeeId,
        status: { in: ["ASSIGNED", "COMPLETED"] },
        startTime: { gte: start, lte: end },
      },
      select: {
        id: true,
        startTime: true,
        endTime: true,
        locationName: true,
      },
      orderBy: { startTime: "asc" },
    }),
  ]);

  const punches = punchesRaw.map(serializeTimePunch);
  const punchesByDate = groupPunchesByDate(punches);
  const shiftDates = new Set(shifts.map((shift) => toDateKey(shift.startTime)));
  const punchDates = new Set(punchesByDate.keys());
  const allDates = new Set<string>([...shiftDates, ...punchDates]);
  const nowMonthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  if (month === nowMonthKey) {
    allDates.add(todayKey);
  }

  const sortedDates = [...allDates].sort((a, b) => b.localeCompare(a));

  let scheduledDays = 0;
  let daysWorked = 0;
  let totalMinutesWorked = 0;
  let onTimeDays = 0;
  let lateDays = 0;
  let absentDays = 0;
  let incompleteDays = 0;

  const days: DailyAttendanceRecord[] = sortedDates.map((dateKey) => {
    const dayPunches = punchesByDate.get(dateKey) ?? [];
    const isToday = dateKey === todayKey;
    const dayDate = new Date(`${dateKey}T12:00:00`);
    const isFutureDay = dayDate > now && !isToday;

    const shift = pickPrimaryShiftForDay(shifts, dateKey);
    const metrics = computeDayPunchMetrics(dayPunches, {
      now: isToday ? now : undefined,
    });

    const { status, latenessMinutes } = resolvePunctuality({
      scheduledStart: shift?.startTime ?? null,
      scheduledEnd: shift?.endTime ?? null,
      metrics,
      isFutureDay,
      isToday,
      now,
    });

    if (shift) scheduledDays += 1;
    if (metrics.minutesWorked > 0) {
      daysWorked += 1;
      totalMinutesWorked += metrics.minutesWorked;
    }
    if (status === "ON_TIME") onTimeDays += 1;
    if (status === "LATE") lateDays += 1;
    if (status === "ABSENT") absentDays += 1;
    if (status === "INCOMPLETE") incompleteDays += 1;

    return {
      date: dateKey,
      scheduledShift: shift
        ? {
            id: shift.id,
            startTime: shift.startTime.toISOString(),
            endTime: shift.endTime.toISOString(),
            location: shift.locationName,
          }
        : null,
      clockIn: metrics.clockIn?.toISOString() ?? null,
      clockOut: metrics.clockOut?.toISOString() ?? null,
      breakMinutes: metrics.breakMinutes,
      minutesWorked: metrics.minutesWorked,
      hoursWorkedLabel: formatMinutesAsHours(metrics.minutesWorked),
      punctuality: status,
      latenessMinutes,
      punchCount: dayPunches.length,
    };
  });

  return {
    month,
    days,
    totals: {
      scheduledDays,
      daysWorked,
      totalMinutesWorked,
      totalHoursLabel: formatMinutesAsHours(totalMinutesWorked),
      onTimeDays,
      lateDays,
      absentDays,
      incompleteDays,
    },
  };
}

export async function getTodayAttendanceDetail(
  tenantId: string,
  employeeId: string,
  date: string
): Promise<DailyAttendanceRecord> {
  const summary = await getMonthlyAttendanceSummary(
    tenantId,
    employeeId,
    date.slice(0, 7)
  );
  const day = summary.days.find((entry) => entry.date === date);
  if (day) return day;

  return {
    date,
    scheduledShift: null,
    clockIn: null,
    clockOut: null,
    breakMinutes: 0,
    minutesWorked: 0,
    hoursWorkedLabel: "0m",
    punctuality: "OFF_DAY",
    latenessMinutes: null,
    punchCount: 0,
  };
}
