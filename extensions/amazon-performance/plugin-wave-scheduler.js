import { calendarDay } from "./plugin-config.js";

const TICK_MINUTES = 15;

export function wavesForStation(config, stationCode) {
  const code = String(stationCode || config?.defaultStationCode || "")
    .trim()
    .toUpperCase();
  return (Array.isArray(config?.waves) ? config.waves : []).filter(
    (wave) => String(wave?.stationCode || "").trim().toUpperCase() === code
  );
}

export function stationTimezone(config, stationCode) {
  const station = (Array.isArray(config?.stations) ? config.stations : []).find(
    (row) => String(row?.code || "").trim().toUpperCase() === String(stationCode || config?.defaultStationCode || "").trim().toUpperCase()
  );
  return station?.timezone || config?.companyTimezone || "America/New_York";
}

function localMinutesSinceMidnight(timeZone, date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(date);
  const hour = Number(parts.find((p) => p.type === "hour")?.value || 0);
  const minute = Number(parts.find((p) => p.type === "minute")?.value || 0);
  return hour * 60 + minute;
}

export function parseHHMM(hhmm) {
  const bits = String(hhmm || "").slice(0, 5).split(":");
  const h = Number(bits[0]);
  const m = Number(bits[1]);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return null;
  return h * 60 + m;
}

function inTickWindow(nowMins, targetMins) {
  return nowMins >= targetMins && nowMins < targetMins + TICK_MINUTES;
}

export function lastWaveEndMinutes(waves) {
  let max = 0;
  for (const wave of waves) {
    const end = parseHHMM(wave?.timeOut);
    if (end != null) max = Math.max(max, end);
  }
  return max;
}

function scheduleFor(config, jobId) {
  const sched = config?.dailySync?.jobSchedules?.[jobId];
  return sched && typeof sched === "object" ? sched : null;
}

/**
 * Jobs due in this 15-minute tick (station local clock). Caller checks jobEnabled.
 */
export function listDueScheduledJobs(config, now = new Date()) {
  const stationCode = config?.defaultStationCode;
  const tz = stationTimezone(config, stationCode);
  const day = calendarDay(tz, now);
  const waves = wavesForStation(config, stationCode);
  const nowMins = localMinutesSinceMidnight(tz, now);
  const due = [];

  const extra = scheduleFor(config, "extra_routes");
  if (extra?.when === "set_times" && Array.isArray(extra.times)) {
    for (const raw of extra.times) {
      const target = parseHHMM(raw);
      if (target == null || !inTickWindow(nowMins, target)) continue;
      due.push({
        jobId: "extra_routes",
        slotKey: `extra_routes:${day}:${String(raw).slice(0, 5)}`,
      });
    }
  }

  const pretrip = scheduleFor(config, "dvic_pretrip");
  if (pretrip?.when === "after_wave_start") {
    const offset = Number(pretrip.offsetMinutes ?? 30);
    for (const wave of waves) {
      const start = parseHHMM(wave?.timeIn);
      if (start == null) continue;
      const target = start + offset;
      if (!inTickWindow(nowMins, target)) continue;
      due.push({
        jobId: "dvic_pretrip",
        waveId: wave.id,
        slotKey: `dvic_pretrip:${day}:${wave.id}`,
      });
    }
  }

  const posttrip = scheduleFor(config, "dvic_posttrip");
  if (posttrip?.when === "after_wave_end") {
    const offset = Number(posttrip.offsetMinutes ?? 30);
    for (const wave of waves) {
      const end = parseHHMM(wave?.timeOut);
      if (end == null) continue;
      const target = end + offset;
      if (!inTickWindow(nowMins, target)) continue;
      due.push({
        jobId: "dvic_posttrip",
        waveId: wave.id,
        slotKey: `dvic_posttrip:${day}:${wave.id}`,
      });
    }
  }

  const eod = scheduleFor(config, "itineraries");
  if (eod?.when === "after_last_wave_end" && waves.length > 0) {
    const target = lastWaveEndMinutes(waves) + Number(eod.offsetMinutes ?? 60);
    if (inTickWindow(nowMins, target)) {
      due.push({ jobId: "itineraries", slotKey: `itineraries:${day}` });
    }
  }

  const meals = scheduleFor(config, "meal_breaks");
  if (meals?.when === "after_end_of_day" && waves.length > 0) {
    const eodOffset = Number(eod?.offsetMinutes ?? 60);
    const target =
      lastWaveEndMinutes(waves) + eodOffset + Number(meals.offsetMinutes ?? 0);
    if (inTickWindow(nowMins, target)) {
      due.push({ jobId: "meal_breaks", slotKey: `meal_breaks:${day}` });
    }
  }

  return due;
}