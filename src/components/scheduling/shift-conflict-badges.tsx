import type { ScheduleConflict } from "@/lib/scheduling/calendar-overlays";
import { cn } from "@/lib/utils";

type ShiftConflictBadgesProps = {
  conflicts: ScheduleConflict[];
  size?: "xs" | "sm";
  className?: string;
};

export function ShiftConflictBadges({
  conflicts,
  size = "xs",
  className,
}: ShiftConflictBadgesProps) {
  if (conflicts.length === 0) return null;

  const textSize = size === "sm" ? "text-[10px]" : "text-[9px]";
  const padding = size === "sm" ? "px-2 py-0.5" : "px-1.5 py-0.5";

  return (
    <div className={cn("flex flex-wrap gap-0.5", className)}>
      {conflicts.map((conflict) => (
        <span
          key={`${conflict.kind}-${conflict.shortLabel}`}
          title={conflict.message}
          className={cn(
            "inline-flex w-fit rounded-full font-medium",
            textSize,
            padding,
            conflict.kind === "leave"
              ? "bg-violet-100 text-violet-800"
              : "bg-slate-200 text-slate-800"
          )}
        >
          {conflict.shortLabel}
        </span>
      ))}
    </div>
  );
}

type ShiftConflictStripeProps = {
  conflicts: ScheduleConflict[];
};

/** Colored top stripe on shift cards when overlays sit underneath. */
export function ShiftConflictStripe({ conflicts }: ShiftConflictStripeProps) {
  if (conflicts.length === 0) return null;

  return (
    <div className="flex h-1 w-full shrink-0 overflow-hidden rounded-t-sm">
      {conflicts.map((conflict) => (
        <div
          key={`${conflict.kind}-${conflict.shortLabel}`}
          title={conflict.message}
          className={cn(
            "min-w-[40%] flex-1",
            conflict.kind === "leave"
              ? "bg-violet-400"
              : "bg-[repeating-linear-gradient(-45deg,#94a3b8,#94a3b8_2px,#cbd5e1_2px,#cbd5e1_4px)]"
          )}
        />
      ))}
    </div>
  );
}
