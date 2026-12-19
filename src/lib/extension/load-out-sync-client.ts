const DASHBOARD_SOURCE = "olog-dashboard";
const EXT_SOURCE = "olog-extension";

export type LoadOutSyncJobId = "routes" | "dvic" | "endOfDay" | "mealBreaks";

export function pingOlogExtension(timeoutMs = 1500): Promise<boolean> {
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve(false);
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { source?: string; type?: string; ok?: boolean };
      if (!data || data.source !== EXT_SOURCE || data.type !== "OLOG_PING_ACK") return;
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve(Boolean(data.ok));
    }

    window.addEventListener("message", onMessage);
    window.postMessage({ source: DASHBOARD_SOURCE, type: "OLOG_PING_EXTENSION" }, window.location.origin);
  });
}

export function syncAllAmazon(timeoutMs = 20 * 60 * 1000): Promise<{ ok: boolean; error?: string; lines?: string[] }> {
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve({ ok: false, error: "Full sync timed out. Meal scan can take several minutes — try Sync now in the plugin." });
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        source?: string;
        type?: string;
        ok?: boolean;
        error?: string;
        lines?: string[];
      };
      if (!data || data.source !== EXT_SOURCE || data.type !== "OLOG_SYNC_FULL_DONE") return;
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve({
        ok: Boolean(data.ok),
        error: typeof data.error === "string" ? data.error : undefined,
        lines: Array.isArray(data.lines) ? data.lines : undefined,
      });
    }

    window.addEventListener("message", onMessage);
    window.postMessage({ source: DASHBOARD_SOURCE, type: "OLOG_SYNC_NOW" }, window.location.origin);
  });
}

export function syncLoadOutJob(
  job: LoadOutSyncJobId,
  timeoutMs = 12 * 60 * 1000
): Promise<{ ok: boolean; error?: string; line?: string }> {
  return new Promise((resolve) => {
    const timeout = window.setTimeout(() => {
      window.removeEventListener("message", onMessage);
      resolve({ ok: false, error: "Sync timed out. Stay signed into Amazon and try again." });
    }, timeoutMs);

    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as {
        source?: string;
        type?: string;
        job?: string;
        ok?: boolean;
        error?: string;
        line?: string;
      };
      if (
        !data ||
        data.source !== EXT_SOURCE ||
        data.type !== "OLOG_SYNC_LOAD_OUT_DONE" ||
        data.job !== job
      ) {
        return;
      }
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
      resolve({
        ok: Boolean(data.ok),
        error: typeof data.error === "string" ? data.error : undefined,
        line: typeof data.line === "string" ? data.line : undefined,
      });
    }

    window.addEventListener("message", onMessage);
    window.postMessage({ source: DASHBOARD_SOURCE, type: "OLOG_SYNC_LOAD_OUT", job }, window.location.origin);
  });
}