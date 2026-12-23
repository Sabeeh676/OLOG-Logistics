const MAX_ENTRIES = 80;

export function formatActivityTime(iso) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    }).format(new Date(iso));
  } catch {
    return "";
  }
}

export async function appendActivity(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return;
  const stored = await chrome.storage.local.get("activityLog");
  const log = Array.isArray(stored.activityLog) ? stored.activityLog : [];
  const at = new Date().toISOString();
  for (const raw of entries) {
    const text = String(raw || "").trim();
    if (!text) continue;
    const kind = /failed|error|sign-in|did not/i.test(text) ? "error" : /unchanged/i.test(text) ? "muted" : "ok";
    log.unshift({ at, text, kind });
  }
  await chrome.storage.local.set({ activityLog: log.slice(0, MAX_ENTRIES) });
}