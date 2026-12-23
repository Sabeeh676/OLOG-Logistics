"use client";

import { Cloud } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiClient } from "@/lib/api/client";
import { formatAppMonthDay, formatAppWeekday } from "@/lib/format/date";
import type { AmazonRosterOverlay } from "@/lib/amazon-imports/roster-overlay";
import { getWeekDays, getWeekStart, isSameCalendarDay } from "@/lib/shifts/types";
import { useHydrated } from "@/hooks/use-hydrated";
import { cn } from "@/lib/utils";

type AmazonRosterOverlayPanelProps = {
  weekAnchor: string;
};

function formatAmazonMinutes(minutes: number | null): string {
  if (minutes == null || !(minutes >= 0)) return "";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  const suffix = h >= 12 ? "PM" : "AM";
  const hour12 = h % 12 === 0 ? 12 : h % 12;
  return `${hour12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export function AmazonRosterOverlayPanel({ weekAnchor: weekAnchorIso }: AmazonRosterOverlayPanelProps) {
  const hydrated = useHydrated();
  const weekAnchor = useMemo(() => new Date(weekAnchorIso), [weekAnchorIso]);
  const [overlay, setOverlay] = useState<AmazonRosterOverlay | null>(null);
  const [loading, setLoading] = useState(true);

  const weekStart = useMemo(() => getWeekStart(weekAnchor), [weekAnchor]);
  const weekDays = useMemo(() => getWeekDays(weekAnchor), [weekAnchor]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiClient<AmazonRosterOverlay | null>(
        `/api/v1/amazon-imports/roster-overlay?weekStart=${encodeURIComponent(weekStart.toISOString())}`
      );
      setOverlay(data);
    } catch {
      setOverlay(null);
    } finally {
      setLoading(false);
    }
  }, [weekStart]);

  useEffect(() => {
    void load();
  }, [load]);

  const dayMap = useMemo(() => {
    const map = new Map<string, AmazonRosterOverlay["days"][number]>();
    for (const day of overlay?.days ?? []) {
      map.set(day.date, day);
    }
    return map;
  }, [overlay]);

  if (loading) {
    return (
      <p className="text-xs text-muted-foreground">Loading Amazon roster overlay…</p>
    );
  }

  if (!overlay) {
    return (
      <p className="text-xs text-muted-foreground">
        No Amazon weekly roster feed yet. Enable Weekly roster in Daily Sync and run Sync now.
      </p>
    );
  }

  if (overlay.matchNote) {
    return <p className="text-xs text-amber-800">{overlay.matchNote}</p>;
  }

  return (
    <div className="rounded-lg border border-dashed border-teal-300/60 bg-teal-50/30 p-3">
      <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-teal-900">
        <Cloud className="h-3.5 w-3.5" />
        Amazon roster overlay
        {overlay.station ? <span className="font-normal text-muted-foreground">({overlay.station})</span> : null}
      </div>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-7">
        {weekDays.map((day) => {
          const key = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, "0")}-${String(day.getDate()).padStart(2, "0")}`;
          const amazonDay = dayMap.get(key);
          const isToday = hydrated && isSameCalendarDay(day, new Date());
          return (
            <div
              key={key}
              className={cn(
                "rounded-md border border-border/70 bg-white/80 p-2",
                isToday && "border-teal-400"
              )}
            >
              <p className="text-[10px] font-semibold uppercase text-muted-foreground">
                {formatAppWeekday(day)}
              </p>
              <p className="text-xs font-medium text-navy">{formatAppMonthDay(day)}</p>
              <ul className="mt-1 space-y-0.5 text-[11px] text-muted-foreground">
                {(amazonDay?.reservations ?? []).length ? (
                  amazonDay!.reservations.map((r, i) => (
                    <li key={`${r.date}-${i}`}>
                      <span className="font-medium text-navy">{r.serviceTypeName || "Shift"}</span>
                      {r.startMinutes != null ? (
                        <span> · {formatAmazonMinutes(r.startMinutes)}</span>
                      ) : null}
                      {r.status ? <span className="text-muted-foreground"> · {r.status}</span> : null}
                    </li>
                  ))
                ) : (
                  <li>—</li>
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}