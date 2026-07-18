import {
  formatWorkedAssignedPair,
  type EmployeeHoursSummary,
} from "@/lib/scheduling/employee-hours-summary.shared";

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
        <span className="font-medium text-sky-700">{week}</span>
      </p>
      <p>
        <span className="text-muted-foreground">Last 7d: </span>
        <span className="font-medium text-sky-700">{last7}</span>
      </p>
    </div>
  );
}
