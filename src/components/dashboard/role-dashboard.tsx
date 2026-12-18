import Link from "next/link";
import { OperationsDashboardPanel } from "@/components/dashboard/operations-dashboard-panel";
import {
  DASHBOARD_ACTIONS,
  DASHBOARD_SUBTITLES,
  type DashboardStat,
} from "@/lib/auth/permissions";
import { ROLE_LABELS, type SessionUser } from "@/lib/auth/types";
import { OnboardingAlertBanner } from "@/components/hr/onboarding-alert-banner";
import type { StationCard } from "@/lib/amazon-imports/station-board";
import type { OperationsDashboardDetails } from "@/lib/dashboard/metrics";
import { cn } from "@/lib/utils";

type OnboardingAlert = {
  status: string;
  completedCount: number;
  requiredCount: number;
};

type RoleDashboardProps = {
  user: SessionUser;
  stats: DashboardStat[];
  onboardingAlert?: OnboardingAlert | null;
  operationsDetails?: OperationsDashboardDetails | null;
  operationsMetrics?: {
    employeesOnDuty: number;
    lateArrivalsToday: number;
    openShifts: number;
    pendingLeaveRequests: number;
  } | null;
  stationCards?: StationCard[] | null;
};

export function RoleDashboard({
  user,
  stats,
  onboardingAlert,
  operationsDetails,
  operationsMetrics,
  stationCards,
}: RoleDashboardProps) {
  const actions = DASHBOARD_ACTIONS[user.role];
  const subtitle = DASHBOARD_SUBTITLES[user.role];
  const isEmployee = user.role === "EMPLOYEE";
  const isOperationsRole =
    user.role === "COMPANY_ADMIN" || user.role === "SUPERVISOR";
  const isCompanyAdmin = user.role === "COMPANY_ADMIN";

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-navy">
          Welcome back, {user.name.split(" ")[0]}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {ROLE_LABELS[user.role]}
          {user.tenantName ? ` · ${user.tenantName}` : " · Global scope"}
        </p>
        <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
      </div>

      {onboardingAlert && (
        <OnboardingAlertBanner
          status={onboardingAlert.status}
          completedCount={onboardingAlert.completedCount}
          requiredCount={onboardingAlert.requiredCount}
        />
      )}

      <div
        className={`grid gap-4 sm:grid-cols-2 ${
          isCompanyAdmin
            ? "lg:grid-cols-3 xl:grid-cols-4"
            : isOperationsRole
              ? "lg:grid-cols-3 xl:grid-cols-3"
              : isEmployee
                ? "lg:grid-cols-2 xl:grid-cols-4"
                : "xl:grid-cols-4"
        }`}
      >
        {stats.map((stat) => {
          const card = (
            <>
              <p className="text-sm font-medium text-muted-foreground">{stat.label}</p>
              <p
                className={cn(
                  "mt-2 text-3xl font-bold",
                  stat.variant === "warning" ? "text-amber-700" : "text-navy"
                )}
              >
                {stat.value}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">{stat.hint}</p>
            </>
          );

          return (
            <div
              key={stat.label}
              className={cn(
                "rounded-xl border bg-white p-5 shadow-sm",
                stat.variant === "warning"
                  ? "border-amber-300 bg-amber-50/60"
                  : "border-border"
              )}
            >
              {stat.href ? (
                <Link href={stat.href} className="block hover:opacity-90">
                  {card}
                </Link>
              ) : (
                card
              )}
            </div>
          );
        })}
      </div>

      {isOperationsRole && stationCards && stationCards.length > 0 && (
        <section className="rounded-xl border border-border bg-white p-6 shadow-sm">
          <h3 className="text-lg font-semibold text-navy">Amazon station</h3>
          <p className="mt-1 text-sm text-muted-foreground">
            The numbers pulled from Amazon, in one place.{" "}
            <Link href="/dashboard/amazon" className="font-medium text-orange">
              All Amazon numbers
            </Link>
          </p>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {stationCards.map((card) => (
              <Link
                key={card.title}
                href={card.href}
                className="rounded-xl border border-border p-4 transition-colors hover:border-orange/40 hover:bg-orange/5"
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                  {card.title}
                </p>
                <p className="mt-2 text-xl font-bold text-navy">{card.value}</p>
                <p className="mt-2 text-xs text-muted-foreground">{card.hint}</p>
              </Link>
            ))}
          </div>
        </section>
      )}

      {isOperationsRole && operationsDetails && operationsMetrics && (
        <OperationsDashboardPanel
          details={operationsDetails}
          metrics={operationsMetrics}
        />
      )}

      <div className="rounded-xl border border-border bg-white p-6 shadow-sm">
        <h3 className="text-lg font-semibold text-navy">
          {isEmployee ? "Your Work" : "Quick Actions"}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {isEmployee
            ? "Jump to your schedule, available shifts, or inspections."
            : "Shortcuts to modules you have access to."}
        </p>

        {isEmployee ? (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {actions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="group flex flex-col rounded-xl border border-border p-4 transition-colors hover:border-orange/40 hover:bg-orange/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
              >
                <span className="text-sm font-semibold text-navy group-hover:text-orange">
                  {action.label}
                </span>
                {action.description && (
                  <span className="mt-1 text-xs text-muted-foreground">
                    {action.description}
                  </span>
                )}
              </Link>
            ))}
          </div>
        ) : (
          <div className="mt-4 flex flex-wrap gap-3">
            {actions.map((action) => (
              <Link
                key={action.href}
                href={action.href}
                className="inline-flex items-center rounded-lg bg-orange px-4 py-2 text-sm font-medium text-orange-foreground transition-colors hover:bg-orange-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange focus-visible:ring-offset-2"
              >
                {action.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
