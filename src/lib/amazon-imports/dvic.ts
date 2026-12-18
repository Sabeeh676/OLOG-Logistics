import type { AmazonImportItem } from "@/lib/amazon-imports/read";

/** Cargo vans are expected to take about 90 seconds. Shorter is rushed. */
export const DVIC_RUSHED_UNDER_SECONDS = 90;

/** Larger DOT trucks are expected to take about 5 minutes. */
export const DVIC_DOT_RUSHED_UNDER_SECONDS = 300;

export type DvicTimeRow = {
  trip: string;
  driver: string | null;
  date: string | null;
  van: string | null;
  durationLabel: string;
  seconds: number | null;
  rushed: boolean;
};

export function dvicRushedUnderSeconds(fleetType: string | null | undefined): number {
  const value = (fleetType ?? "").toUpperCase();
  if (
    value.includes("DOT") ||
    value.includes("STEP") ||
    value.includes("BOX") ||
    value === "SV"
  ) {
    return DVIC_DOT_RUSHED_UNDER_SECONDS;
  }
  return DVIC_RUSHED_UNDER_SECONDS;
}

export function parseDvicDurationSeconds(value: string): number | null {
  const text = value.trim().toLowerCase();
  if (!text) return null;

  const clock = text.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (clock) {
    const first = Number(clock[1]);
    const second = Number(clock[2]);
    const third = clock[3] != null ? Number(clock[3]) : null;
    if (third != null) return first * 3600 + second * 60 + third;
    return first * 60 + second;
  }

  const minutes = text.match(/(\d+)\s*(?:min|m)\b/);
  const seconds = text.match(/(\d+)\s*(?:sec|seconds|s)\b/);
  if (!minutes && !seconds) return null;

  return (minutes ? Number(minutes[1]) * 60 : 0) + (seconds ? Number(seconds[1]) : 0);
}

export function formatDvicDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  if (minutes === 0) return `${remainder} sec`;
  if (remainder === 0) return `${minutes} min`;
  return `${minutes} min ${remainder} sec`;
}

export function buildDvicTimeRows(items: AmazonImportItem[]): DvicTimeRow[] {
  return items.map((item) => {
    const raw = item.detail?.trim() || item.label.trim();
    const seconds =
      typeof item.seconds === "number" && Number.isFinite(item.seconds)
        ? item.seconds
        : parseDvicDurationSeconds(raw);
    return {
      trip: item.label.trim() || "DVIC",
      driver: item.driver?.trim() || null,
      date: item.date?.trim() || null,
      van: item.van?.trim() || null,
      durationLabel: seconds != null ? formatDvicDuration(seconds) : raw || "—",
      seconds,
      rushed: seconds != null && seconds < dvicRushedUnderSeconds(item.fleetType),
    };
  });
}
