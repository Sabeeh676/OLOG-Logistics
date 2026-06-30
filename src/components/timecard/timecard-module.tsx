"use client";

import { useCallback, useState } from "react";
import type { AttendanceSnapshot } from "@/lib/attendance/types";
import type { MonthlyAttendanceSummary } from "@/lib/attendance/summary";
import type { TimesheetRecord } from "@/lib/timesheets/types";
import { currentMonthParam } from "@/lib/attendance/hours";
import {
  formatHours,
  TIMESHEET_STATUS_LABELS,
  TIMESHEET_STATUS_STYLES,
} from "@/lib/timesheets/types";
import { AttendanceHistory } from "@/components/timecard/attendance-history";
import { TimecardPayPeriod } from "@/components/timecard/timecard-pay-period";
import { TimecardClock } from "@/components/timecard/timecard-clock";
import { TimecardCorrectionForm } from "@/components/timecard/timecard-correction-form";
import { apiClient } from "@/lib/api/client";
import { cn } from "@/lib/utils";

type TimecardModuleProps = {
  employeeName: string;
  initialSnapshot: AttendanceSnapshot;
  initialSummary: MonthlyAttendanceSummary;
  initialTimesheet: TimesheetRecord;
};

export function TimecardModule({
  employeeName,
  initialSnapshot,
  initialSummary,
  initialTimesheet,
}: TimecardModuleProps) {
  const [summary, setSummary] = useState(initialSummary);
  const [timesheet, setTimesheet] = useState(initialTimesheet);

  const refreshSummary = useCallback(async () => {
    const data = await apiClient<MonthlyAttendanceSummary>(
      `/api/v1/attendance/summary?month=${currentMonthParam()}`
    );
    setSummary(data);
  }, []);

  const refreshTimesheet = useCallback(async () => {
    await apiClient<{ timesheet: TimesheetRecord }>(
      "/api/v1/timesheets/generate",
      { method: "POST", body: JSON.stringify({}) }
    );
    const data = await apiClient<{ timesheet: TimesheetRecord }>(
      "/api/v1/timesheets/me"
    );
    setTimesheet(data.timesheet);
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([refreshSummary(), refreshTimesheet()]);
  }, [refreshSummary, refreshTimesheet]);

  return (
    <div className="mx-auto w-full max-w-5xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">Time & Attendance</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {employeeName} · Clock in, track your hours, and submit timesheets for approval
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Hours this week
          </p>
          <p className="mt-1 text-2xl font-bold text-navy">
            {formatHours(timesheet.totalHours)}
          </p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {formatHours(timesheet.regularHours)} regular ·{" "}
            {formatHours(timesheet.overtimeHours)} OT
            {timesheet.holidayHours > 0
              ? ` · ${formatHours(timesheet.holidayHours)} holiday`
              : ""}
          </p>
        </div>

        <div className="rounded-xl border border-border bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            Timesheet status
          </p>
          <p className="mt-2">
            <span
              className={cn(
                "inline-flex rounded-full px-2.5 py-1 text-xs font-semibold",
                TIMESHEET_STATUS_STYLES[timesheet.status]
              )}
            >
              {TIMESHEET_STATUS_LABELS[timesheet.status]}
            </span>
          </p>
        </div>

        <div className="rounded-xl border border-border bg-white px-4 py-3 shadow-sm">
          <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
            On time this month
          </p>
          <p className="mt-1 text-2xl font-bold text-navy">{summary.totals.onTimeDays}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {summary.totals.lateDays} late · {summary.totals.absentDays} absent
          </p>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem),minmax(0,1fr)] lg:items-start">
        <TimecardClock
          initialSnapshot={initialSnapshot}
          onPunchRecorded={() => void refreshAll()}
        />

        <TimecardPayPeriod
          timesheet={timesheet}
          onTimesheetChange={setTimesheet}
          onRefresh={refreshTimesheet}
        />
      </div>

      <AttendanceHistory
        summary={summary}
        showTodaySummary={false}
        defaultHistoryExpanded={false}
        onSummaryChange={setSummary}
      />

      <TimecardCorrectionForm onSubmitted={() => void refreshAll()} />
    </div>
  );
}
