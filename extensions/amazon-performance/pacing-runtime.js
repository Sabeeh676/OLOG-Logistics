import { PACING_DEFAULTS } from "./extension-config.js";
import { createPacer, normalizePacing } from "./pacer.js";

export async function loadRuntimePacers() {
  const stored = await chrome.storage.local.get("pacingSettings");
  const settings = stored.pacingSettings || {};
  return {
    dvic: createPacer(normalizePacing(settings.DVIC, PACING_DEFAULTS.DVIC)),
    demand: createPacer(normalizePacing(settings.DEMAND, PACING_DEFAULTS.DEMAND)),
    packages: createPacer(normalizePacing(settings.PACKAGES, PACING_DEFAULTS.PACKAGES)),
  };
}

export async function waitPaced(pacer, startedMs, sleep) {
  const { waitMs } = pacer.afterItem(Date.now() - startedMs);
  if (waitMs > 0) await sleep(waitMs);
}