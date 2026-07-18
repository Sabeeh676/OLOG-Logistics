import {
  formatWorkedAssignedPair,
  type EmployeeHoursSummary,
} from "@/lib/scheduling/employee-hours-summary.shared";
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

  const week = formatWorkedAssignedPair(
    summary.weekWorkedMinutes,
    summary.weekAssignedMinutes
  );
  const last7 = formatWorkedAssignedPair(
    summary.last7WorkedMinutes,
    summary.last7AssignedMinutes
  );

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
      title="Worked hours / assigned hours"
    >
      <p>
        <span className="text-muted-foreground">Week: </span>
        <span
          className={cn(
            "font-medium",
            atOrOver40 ? "text-amber-800" : "text-sky-700"
          )}
        >
          {week}
        </span>
      </p>
      <p>
        <span className="text-muted-foreground">Last 7d: </span>
        <span
          className={cn(
            "font-medium",
            atOrOver60 ? "text-red-700" : "text-sky-700"
          )}
        >
          {last7}
        </span>
      </p>
      {atOrOver40 && (
        <p
          className={cn(
            "font-semibold text-amber-800",
            compact ? "text-[9px]" : "text-[10px]"
          )}
        >
          ≥{PAYDAY_WEEK_OT_THRESHOLD_HOURS}h scheduled this week
        </p>
      )}
      {atOrOver60 && (
        <p
          className={cn(
            "font-semibold text-red-700",
            compact ? "text-[9px]" : "text-[10px]"
          )}
        >
          {ROLLING_7_DAY_MAX_HOURS}h rolling max reached — no more hours
        </p>
      )}
    </div>
  );
}
