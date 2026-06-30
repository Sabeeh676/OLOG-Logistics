import Link from "next/link";
import type { OperationsDashboardDetails } from "@/lib/dashboard/metrics";
import { formatAppDate, formatAppTime } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type OperationsDashboardPanelProps = {
  details: OperationsDashboardDetails;
  metrics: {
    employeesOnDuty: number;
    lateArrivalsToday: number;
    openShifts: number;
    pendingLeaveRequests: number;
  };
};

type PanelSectionProps = {
  title: string;
  href: string;
  count: number;
  emptyMessage: string;
  variant?: "default" | "warning";
  children: React.ReactNode;
};

function PanelSection({
  title,
  href,
  count,
  emptyMessage,
  variant = "default",
  children,
}: PanelSectionProps) {
  return (
    <section
      className={cn(
        "rounded-xl border bg-white p-4 shadow-sm",
        variant === "warning" ? "border-amber-300 bg-amber-50/40" : "border-border"
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-navy">{title}</h3>
          <p className="text-xs text-muted-foreground">{count} total</p>
        </div>
        <Link
          href={href}
          className="text-xs font-medium text-orange hover:text-orange-hover"
        >
          View all
        </Link>
      </div>
      <div className="mt-3">{count === 0 ? (
        <p className="text-sm text-muted-foreground">{emptyMessage}</p>
      ) : (
        children
      )}</div>
    </section>
  );
}

export function OperationsDashboardPanel({
  details,
  metrics,
}: OperationsDashboardPanelProps) {
  return (
    <div className="space-y-3">
      <div>
        <h3 className="text-lg font-semibold text-navy">Operations today</h3>
        <p className="mt-1 text-sm text-muted-foreground">
          Live workforce snapshot — who is on duty, who is late, and what needs action.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <PanelSection
          title="On duty now"
          href="/dashboard/live-gps"
          count={metrics.employeesOnDuty}
          emptyMessage="No one is clocked in right now."
        >
          <ul className="space-y-2">
            {details.onDuty.map((row) => (
              <li
                key={row.employeeId}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-white px-3 py-2 text-sm"
              >
                <span className="font-medium text-navy">{row.name}</span>
                <span className="text-right text-xs text-muted-foreground">
                  <span
                    className={cn(
                      "mr-2 inline-block rounded-full px-2 py-0.5 font-medium",
                      row.status === "ON_BREAK"
                        ? "bg-slate-100 text-slate-700"
                        : "bg-emerald-50 text-emerald-700"
                    )}
                  >
                    {row.status === "ON_BREAK" ? "On break" : "Clocked in"}
                  </span>
                  since {formatAppTime(row.since)}
                </span>
              </li>
            ))}
          </ul>
        </PanelSection>

        <PanelSection
          title="Late arrivals today"
          href="/dashboard/timecard"
          count={metrics.lateArrivalsToday}
          emptyMessage="Everyone clocked in on time today."
          variant={metrics.lateArrivalsToday > 0 ? "warning" : "default"}
        >
          <ul className="space-y-2">
            {details.lateToday.map((row) => (
              <li
                key={row.employeeId}
                className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-sm"
              >
                <span className="font-medium text-navy">{row.name}</span>
                <span className="text-right text-xs text-muted-foreground">
                  Scheduled {formatAppTime(row.scheduledStart)} · arrived{" "}
                  {formatAppTime(row.clockInAt)}
                  <span className="ml-1 font-medium text-amber-700">
                    (+{row.minutesLate}m)
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </PanelSection>

        <PanelSection
          title="Open shifts"
          href="/dashboard/marketplace"
          count={metrics.openShifts}
          emptyMessage="No open shifts posted."
        >
          <ul className="space-y-2">
            {details.openShifts.map((shift) => (
              <li
                key={shift.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-border/70 bg-white px-3 py-2 text-sm"
              >
                <span className="font-medium text-navy">
                  {formatAppDate(shift.startTime)}
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  {formatAppTime(shift.startTime)} – {formatAppTime(shift.endTime)}
                  {shift.locationName ? ` · ${shift.locationName}` : ""}
                </span>
              </li>
            ))}
          </ul>
        </PanelSection>

        <PanelSection
          title="Pending leave"
          href="/dashboard/leave/approvals"
          count={metrics.pendingLeaveRequests}
          emptyMessage="No leave requests awaiting approval."
          variant={metrics.pendingLeaveRequests > 0 ? "warning" : "default"}
        >
          <ul className="space-y-2">
            {details.pendingLeave.map((request) => (
              <li
                key={request.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white px-3 py-2 text-sm"
              >
                <span className="font-medium text-navy">{request.employeeName}</span>
                <span className="text-right text-xs text-muted-foreground">
                  {request.leaveType} · {formatAppDate(request.startDate)}
                  {request.startDate !== request.endDate
                    ? ` – ${formatAppDate(request.endDate)}`
                    : ""}
                </span>
              </li>
            ))}
          </ul>
        </PanelSection>
      </div>
    </div>
  );
}
