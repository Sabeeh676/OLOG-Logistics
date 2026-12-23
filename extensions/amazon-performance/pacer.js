const MAX_REST_MS = 25000;

const FALLBACK = {
  BURST_MS: [2000, 3000],
  REST_MS: [8000, 15000],
  GAP_MS: [400, 1200],
  ENABLED: true,
};

function toMs(v) {
  if (v == null || v === "") return null;
  const n = typeof v === "number" ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.round(Math.max(0, n));
}

function pickPair(v) {
  if (!Array.isArray(v) || v.length < 2) return null;
  const lo = toMs(v[0]);
  const hi = toMs(v[1]);
  if (lo === null || hi === null) return null;
  return [lo, hi];
}

function readRange(raw, defaults, key, ceiling) {
  let pair = pickPair(raw && raw[key]);
  if (!pair) pair = pickPair(defaults && defaults[key]);
  if (!pair) pair = [FALLBACK[key][0], FALLBACK[key][1]];
  let lo = Math.min(pair[0], pair[1]);
  let hi = Math.max(pair[0], pair[1]);
  if (ceiling != null) {
    lo = Math.min(lo, ceiling);
    hi = Math.min(hi, ceiling);
  }
  return [lo, hi];
}

function readBool(v) {
  if (v === true || v === 1 || v === "true") return true;
  if (v === false || v === 0 || v === "false") return false;
  return null;
}

function restCeiling(raw, defaults) {
  let ceiling = MAX_REST_MS;
  const fromDefaults = toMs(defaults && defaults.MAX_REST_MS);
  if (fromDefaults !== null && fromDefaults < ceiling) ceiling = fromDefaults;
  const fromRaw = toMs(raw && raw.MAX_REST_MS);
  if (fromRaw !== null && fromRaw < ceiling) ceiling = fromRaw;
  return ceiling;
}

export function normalizePacing(raw, defaults) {
  const ceiling = restCeiling(raw, defaults);
  let enabled = readBool(raw && raw.ENABLED);
  if (enabled === null) enabled = readBool(defaults && defaults.ENABLED);
  if (enabled === null) enabled = FALLBACK.ENABLED;
  return {
    BURST_MS: readRange(raw, defaults, "BURST_MS", null),
    REST_MS: readRange(raw, defaults, "REST_MS", ceiling),
    GAP_MS: readRange(raw, defaults, "GAP_MS", ceiling),
    ENABLED: enabled,
  };
}

function drawRange(range, random = Math.random) {
  const lo = Array.isArray(range) && Number.isFinite(range[0]) ? Number(range[0]) : 0;
  const hi = Array.isArray(range) && Number.isFinite(range[1]) ? Number(range[1]) : lo;
  if (!(hi > lo)) return lo;
  return lo + Math.floor(random() * (hi - lo));
}

function midpoint(range) {
  const lo = Array.isArray(range) && Number.isFinite(range[0]) ? Number(range[0]) : 0;
  const hi = Array.isArray(range) && Number.isFinite(range[1]) ? Number(range[1]) : lo;
  return (lo + hi) / 2;
}

export function createPacer(cfg, opts = {}) {
  const conf = normalizePacing(cfg, cfg);
  const random = typeof opts.random === "function" ? opts.random : Math.random;
  let budgetMs = null;

  function afterItem(elapsedMs) {
    let spent = toMs(elapsedMs);
    if (spent === null) spent = 0;
    if (!conf.ENABLED) {
      return { waitMs: drawRange(conf.GAP_MS, random), kind: "gap" };
    }
    if (budgetMs === null) budgetMs = drawRange(conf.BURST_MS, random);
    budgetMs -= spent;
    if (budgetMs > 0) {
      const gap = drawRange(conf.GAP_MS, random);
      budgetMs -= gap;
      return { waitMs: gap, kind: "gap" };
    }
    const rest = drawRange(conf.REST_MS, random);
    budgetMs = null;
    return { waitMs: rest, kind: "rest" };
  }

  function reset() {
    budgetMs = null;
  }

  return { afterItem, reset };
}

export function projectDurationMs(cfg, itemCount, perItemMs) {
  const conf = normalizePacing(cfg, cfg);
  const count = Math.floor(Number(itemCount));
  if (!Number.isFinite(count) || count <= 0) return 0;
  let per = toMs(perItemMs);
  if (per === null) per = 0;
  const gap = midpoint(conf.GAP_MS);
  let total = count * per;
  const waits = count - 1;
  if (waits <= 0) return Math.round(total);
  if (!conf.ENABLED) return Math.round(total + waits * gap);
  const burst = midpoint(conf.BURST_MS);
  const rest = midpoint(conf.REST_MS);
  const perItemBudget = per + gap;
  let itemsPerBurst;
  if (perItemBudget > 0) {
    itemsPerBurst = Math.ceil((burst + gap) / perItemBudget);
    if (itemsPerBurst < 1) itemsPerBurst = 1;
  } else if (burst > 0) {
    itemsPerBurst = Infinity;
  } else {
    itemsPerBurst = 1;
  }
  const rests = itemsPerBurst === Infinity ? 0 : Math.floor(waits / itemsPerBurst);
  const gaps = waits - rests;
  return Math.round(total + gaps * gap + rests * rest);
}

export { MAX_REST_MS };