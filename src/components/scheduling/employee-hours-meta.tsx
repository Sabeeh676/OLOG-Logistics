import { formatMinutesAsHours } from "@/lib/attendance/hours";
import type { EmployeeHoursSummary } from "@/lib/scheduling/employee-hours-summary.shared";
import {
  PAYDAY_WEEK_OT_THRESHOLD_HOURS,
  PAYDAY_WEEK_OT_THRESHOLD_MINUTES,
  ROLLING_7_DAY_MAX_HOURS,
  ROLLING_7_DAY_MAX_MINUTES,
} from "@/lib/shifts/hours-limits";
import { cn } from "@/lib/utils";

type EmployeeHoursMetaProps = {
  summary: EmployeeHoursSummary | null | undefined;
  compact?: boolean;
};

export function EmployeeHoursMeta({
  summary,
  compact = false,
}: EmployeeHoursMetaProps) {
  if (!summary) return null;

  const assignedLabel = formatMinutesAsHours(summary.weekAssignedMinutes);
  const workedLabel = formatMinutesAsHours(summary.weekWorkedMinutes);

  const atOrOver40 =
    summary.weekAssignedMinutes >= PAYDAY_WEEK_OT_THRESHOLD_MINUTES;
  const atOrOver60 =
    summary.last7AssignedMinutes >= ROLLING_7_DAY_MAX_MINUTES;

  return (
    <div
      className={
        compact
          ? "mt-0.5 space-y-0.5 text-[10px] leading-tight"
          : "mt-1 space-y-0.5 text-[11px] leading-tight"
      }
      title={`Worked ${workedLabel} · Assigned ${assignedLabel} this week. Last 7 days assigned: ${formatMinutesAsHours(summary.last7AssignedMinutes)}.`}
    >
      <p className="flex flex-wrap items-baseline gap-x-1.5">
        <span
          className={cn(
            "font-semibold",
            atOrOver60
              ? "text-red-700"
              : atOrOver40
                ? "text-amber-800"
                : "text-navy"
          )}
        >
          {assignedLabel}
        </span>
        <span className="text-muted-foreground">assigned</span>
        <span className="text-muted-foreground">·</span>
        <span className="text-muted-foreground">{workedLabel} worked</span>
      </p>
      {atOrOver40 && (
        <p
          className={cn(
            "font-semibold text-amber-800",
            compact ? "text-[9px]" : "text-[10px]"
          )}
        >
          ≥{PAYDAY_WEEK_OT_THRESHOLD_HOURS}h this week
        </p>
      )}
      {atOrOver60 && (
        <p
          className={cn(
            "font-semibold text-red-700",
            compact ? "text-[9px]" : "text-[10px]"
          )}
        >
          {ROLLING_7_DAY_MAX_HOURS}h rolling max
        </p>
      )}
    </div>
  );
}
