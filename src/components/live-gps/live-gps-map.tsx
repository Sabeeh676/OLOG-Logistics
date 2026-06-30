"use client";

import dynamic from "next/dynamic";
import type { LiveDriverRecord } from "@/lib/gps/types";
import type { LocationHistoryPoint } from "@/lib/gps/types";

const LiveGpsMapInner = dynamic(
  () => import("./live-gps-map-inner").then((mod) => mod.LiveGpsMapInner),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-full min-h-[420px] items-center justify-center rounded-xl border border-border bg-canvas text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  }
);

type LiveGpsMapProps = {
  drivers: LiveDriverRecord[];
  selectedEmployeeId: string | null;
  trail: LocationHistoryPoint[];
  onSelectDriver: (employeeId: string) => void;
};

export function LiveGpsMap(props: LiveGpsMapProps) {
  return <LiveGpsMapInner {...props} />;
}
