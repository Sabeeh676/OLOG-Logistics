const TIME_RE = /^(\d{2}):(\d{2})$/;

export function isValidTime(t) {
  if (typeof t !== "string") return false;
  const m = TIME_RE.exec(t);
  if (!m) return false;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  return h >= 0 && h <= 23 && mm >= 0 && mm <= 59;
}

function toValidDate(value) {
  if (value == null) return null;
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return null;
  return d;
}

export function computeDueSlot(now, config, lastSuccessAt) {
  const nowDate = toValidDate(now);
  if (!nowDate) return null;
  const cfg = config || {};
  const times = Array.isArray(cfg.times) ? cfg.times.filter(isValidTime) : [];
  if (!times.length) return null;
  const days = Array.isArray(cfg.days) ? cfg.days : null;

  const slots = [];
  for (const dayOffset of [0, -1]) {
    const d = new Date(nowDate);
    d.setDate(d.getDate() + dayOffset);
    if (days && !days.includes(d.getDay())) continue;
    for (const t of times) {
      const parts = t.split(":");
      const slot = new Date(d);
      slot.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
      if (slot.getTime() <= nowDate.getTime()) slots.push(slot);
    }
  }
  if (!slots.length) return null;

  const mostRecent = new Date(Math.max(...slots.map((s) => s.getTime())));
  const lastSuccess = toValidDate(lastSuccessAt);
  if (lastSuccess && lastSuccess.getTime() > nowDate.getTime()) return null;
  return !lastSuccess || lastSuccess.getTime() < mostRecent.getTime() ? mostRecent : null;
}

export function nextSlotAfter(now, config) {
  const nowDate = toValidDate(now);
  if (!nowDate) return null;
  const cfg = config || {};
  const times = Array.isArray(cfg.times) ? cfg.times.filter(isValidTime) : [];
  if (!times.length) return null;
  const sortedTimes = times.slice().sort();
  const days = Array.isArray(cfg.days) ? cfg.days : null;

  for (let dayOffset = 0; dayOffset <= 7; dayOffset += 1) {
    const d = new Date(nowDate);
    d.setDate(d.getDate() + dayOffset);
    if (days && !days.includes(d.getDay())) continue;
    for (const t of sortedTimes) {
      const parts = t.split(":");
      const slot = new Date(d);
      slot.setHours(Number(parts[0]), Number(parts[1]), 0, 0);
      if (slot.getTime() > nowDate.getTime()) return slot;
    }
  }
  return null;
}

export function cleanTimes(times, max = 6) {
  const cap = typeof max === "number" && max > 0 ? Math.floor(max) : 6;
  const list = Array.isArray(times) ? times.filter(isValidTime) : [];
  const sorted = list.slice().sort();
  const out = [];
  for (const t of sorted) {
    if (!out.includes(t)) out.push(t);
  }
  return out.slice(0, cap);
}

export function findTickCollisions(times, tickMinutes) {
  const tick = typeof tickMinutes === "number" && tickMinutes > 0 ? tickMinutes : 0;
  const sorted = Array.isArray(times) ? times.filter(isValidTime).slice().sort() : [];
  const out = [];
  if (!tick) return out;
  for (let i = 1; i < sorted.length; i += 1) {
    const a = sorted[i - 1].split(":");
    const b = sorted[i].split(":");
    const diff = Number(b[0]) * 60 + Number(b[1]) - (Number(a[0]) * 60 + Number(a[1]));
    if (diff >= 0 && diff < tick) out.push([sorted[i - 1], sorted[i]]);
  }
  return out;
}

export function formatSlotHint(date) {
  if (!date) return "No upcoming run.";
  try {
    return `Next: ${new Intl.DateTimeFormat(undefined, {
      weekday: "short",
      hour: "numeric",
      minute: "2-digit",
    }).format(date)}`;
  } catch {
    return "Next run scheduled.";
  }
}