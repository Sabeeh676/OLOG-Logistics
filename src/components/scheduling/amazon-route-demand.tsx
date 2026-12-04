import Link from "next/link";
import { calendarDateKey, type RouteBoard } from "@/lib/amazon-imports/operations";
import { formatAppMonthDay, formatAppWeekday } from "@/lib/format/date";
import { cn } from "@/lib/utils";

type AmazonRouteDemandProps = {
  weekDays: Date[];
  routes: RouteBoard | null;
  canManage: boolean;
};

function dateFromKey(key: string): Date {
  const [year, month, day] = key.split("-").map(Number);
  return new Date(year, (month ?? 1) - 1, day ?? 1);
}

export function AmazonRouteDemand({ weekDays, routes, canManage }: AmazonRouteDemandProps) {
  if (!routes) {
    if (!canManage) return null;
    return (
      <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
        Import the Amazon routes page to show the daily route count here.{" "}
        <Link href="/dashboard/routes" className="font-medium text-orange">
          Routes and vans
        </Link>
      </p>
    );
  }

  if (!routes.dated) {
    return (
      <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
        {routes.summary} This import has no dates, so the counts stay on{" "}
        <Link href="/dashboard/routes" className="font-medium text-orange">
          Routes and vans
        </Link>
        .
      </p>
    );
  }

  const visible = weekDays.map((day) => {
    const key = calendarDateKey(day);
    const known = Object.prototype.hasOwnProperty.call(routes.countsByDate, key);
    return { day, key, known, count: known ? routes.countsByDate[key] : undefined };
  });
  const any = visible.some((day) => day.known);

  if (!any) {
    return (
      <p className="border-t border-border px-4 py-3 text-sm text-muted-foreground">
        Amazon routes in this import are for other dates.{" "}
        <Link href="/dashboard/routes" className="font-medium text-orange">
          Open Routes and vans
        </Link>
        .
      </p>
    );
  }

  return (
    <div className="border-t border-border px-4 py-3">
      <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        Amazon route count
        {routes.authorizedVans != null ? ` · ${routes.authorizedVans} authorized vans` : ""}
      </p>
      <div
        className={cn(
          "mt-2 grid gap-2",
          visible.length > 1 && "sm:grid-cols-4 lg:grid-cols-7"
        )}
      >
        {visible.map((day) => {
          const over =
            day.count != null &&
            routes.authorizedVans != null &&
            day.count > routes.authorizedVans;
          return (
            <div key={day.key} className="rounded-lg border border-border bg-canvas/40 px-2 py-2">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                {formatAppWeekday(day.day)}
              </p>
              <p className="text-xs text-navy">{formatAppMonthDay(day.day)}</p>
              <p className={cn("mt-1 text-sm font-semibold", over ? "text-amber-800" : "text-navy")}>
                {day.count == null
                  ? day.known
                    ? "No routes"
                    : "—"
                  : `${day.count} routes`}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function formatRouteDate(key: string): string {
  return formatAppMonthDay(dateFromKey(key));
}
