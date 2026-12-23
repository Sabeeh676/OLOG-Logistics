import {
  DEMAND_ESTIMATE_STATIONS,
  DEMAND_PER_ITEM_MS,
  DVIC_ESTIMATE_VANS,
  DVIC_PER_ITEM_MS,
  PACKAGES_ESTIMATE_ROUTES,
  PACKAGES_PER_ITEM_MS,
  PACING_DEFAULTS,
} from "./extension-config.js";
import { normalizePacing, projectDurationMs } from "./pacer.js";

const STORAGE_KEY = "pacingSettings";

function $(id) {
  return document.getElementById(id);
}

function readPair(loId, hiId) {
  const lo = Number($(loId)?.value);
  const hi = Number($(hiId)?.value);
  if (!Number.isFinite(lo) || !Number.isFinite(hi)) return null;
  return [lo, hi];
}

function writePair(loId, hiId, pair) {
  if (!Array.isArray(pair)) return;
  if ($(loId)) $(loId).value = String(pair[0]);
  if ($(hiId)) $(hiId).value = String(pair[1]);
}

function bindFlow(prefix, defaults, estimateItems, perItemMs, estimateEl) {
  const enabledEl = $(`${prefix}-pace-enabled`);
  const burstLo = `${prefix}-pace-burst-lo`;
  const burstHi = `${prefix}-pace-burst-hi`;
  const restLo = `${prefix}-pace-rest-lo`;
  const restHi = `${prefix}-pace-rest-hi`;
  const gapLo = `${prefix}-pace-gap-lo`;
  const gapHi = `${prefix}-pace-gap-hi`;

  function currentCfg(enabled) {
    const burst = readPair(burstLo, burstHi);
    const rest = readPair(restLo, restHi);
    const gap = readPair(gapLo, gapHi);
    return normalizePacing(
      {
        ENABLED: enabled,
        BURST_MS: burst || defaults.BURST_MS,
        REST_MS: rest || defaults.REST_MS,
        GAP_MS: gap || defaults.GAP_MS,
      },
      defaults
    );
  }

  function updateEstimate() {
    if (!estimateEl) return;
    const cfg = currentCfg(enabledEl?.checked !== false);
    const ms = projectDurationMs(cfg, estimateItems, perItemMs);
    const min = Math.max(1, Math.round(ms / 60000));
    estimateEl.hidden = false;
    estimateEl.textContent = `Approx ${min} min for ${estimateItems} items at current pacing.`;
  }

  for (const id of [burstLo, burstHi, restLo, restHi, gapLo, gapHi]) {
    $(id)?.addEventListener("input", updateEstimate);
  }
  enabledEl?.addEventListener("change", updateEstimate);
  updateEstimate();
  return currentCfg;
}

export async function initPacingEditor() {
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const settings = stored[STORAGE_KEY] || {};

  const flows = [
    { prefix: "dvic", key: "DVIC", defaults: PACING_DEFAULTS.DVIC },
    { prefix: "demand", key: "DEMAND", defaults: PACING_DEFAULTS.DEMAND },
    { prefix: "packages", key: "PACKAGES", defaults: PACING_DEFAULTS.PACKAGES },
    { prefix: "perf-daily", key: "PERF_DAILY", defaults: PACING_DEFAULTS.PERF_DAILY },
  ];

  for (const flow of flows) {
    const raw = settings[flow.key] || {};
    const norm = normalizePacing(raw, flow.defaults);
    const p = flow.prefix;
    if ($(`${p}-pace-enabled`)) $(`${p}-pace-enabled`).checked = norm.ENABLED;
    writePair(`${p}-pace-burst-lo`, `${p}-pace-burst-hi`, norm.BURST_MS);
    writePair(`${p}-pace-rest-lo`, `${p}-pace-rest-hi`, norm.REST_MS);
    writePair(`${p}-pace-gap-lo`, `${p}-pace-gap-hi`, norm.GAP_MS);
  }

  const perfNote = $("perf-pacing-note");
  if (perfNote) {
    perfNote.textContent = "Weekly performance imports use file downloads only (pacing off).";
  }

  bindFlow("dvic", PACING_DEFAULTS.DVIC, DVIC_ESTIMATE_VANS, DVIC_PER_ITEM_MS, $("dvic-pace-estimate"));
  bindFlow("demand", PACING_DEFAULTS.DEMAND, DEMAND_ESTIMATE_STATIONS, DEMAND_PER_ITEM_MS, $("demand-pace-estimate"));
  bindFlow(
    "packages",
    PACING_DEFAULTS.PACKAGES,
    PACKAGES_ESTIMATE_ROUTES,
    PACKAGES_PER_ITEM_MS,
    $("packages-pace-estimate")
  );
  bindFlow(
    "perf-daily",
    PACING_DEFAULTS.PERF_DAILY,
    DEMAND_ESTIMATE_STATIONS,
    700,
    $("perf-daily-pace-estimate")
  );

  function readFlow(prefix, defaults) {
    return normalizePacing(
      {
        ENABLED: $(`${prefix}-pace-enabled`)?.checked,
        BURST_MS: readPair(`${prefix}-pace-burst-lo`, `${prefix}-pace-burst-hi`) || defaults.BURST_MS,
        REST_MS: readPair(`${prefix}-pace-rest-lo`, `${prefix}-pace-rest-hi`) || defaults.REST_MS,
        GAP_MS: readPair(`${prefix}-pace-gap-lo`, `${prefix}-pace-gap-hi`) || defaults.GAP_MS,
      },
      defaults
    );
  }

  $("save-pacing-btn")?.addEventListener("click", async () => {
    const next = {
      DVIC: readFlow("dvic", PACING_DEFAULTS.DVIC),
      DEMAND: readFlow("demand", PACING_DEFAULTS.DEMAND),
      PACKAGES: readFlow("packages", PACING_DEFAULTS.PACKAGES),
      PERF_DAILY: readFlow("perf-daily", PACING_DEFAULTS.PERF_DAILY),
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    const saved = $("pacing-saved-note");
    if (saved) {
      saved.hidden = false;
      setTimeout(() => {
        saved.hidden = true;
      }, 2000);
    }
  });

  $("reset-pacing-btn")?.addEventListener("click", async () => {
    await chrome.storage.local.remove(STORAGE_KEY);
    await initPacingEditor();
  });
}