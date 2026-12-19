const DASHBOARD_SOURCE = "olog-dashboard";
const EXT_SOURCE = "olog-extension";

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin) return;
  const data = event.data;
  if (!data || data.source !== DASHBOARD_SOURCE) return;

  if (data.type === "OLOG_PING_EXTENSION") {
    chrome.runtime.sendMessage({ type: "OLOG_PING" }, (response) => {
      const missing = chrome.runtime.lastError;
      window.postMessage(
        {
          source: EXT_SOURCE,
          type: "OLOG_PING_ACK",
          ok: !missing && Boolean(response?.ok),
        },
        window.location.origin
      );
    });
    return;
  }

  if (data.type === "OLOG_SYNC_NOW") {
    chrome.runtime.sendMessage({ type: "OLOG_SYNC_NOW" }, (response) => {
      const missing = chrome.runtime.lastError;
      if (missing) {
        window.postMessage(
          {
            source: EXT_SOURCE,
            type: "OLOG_SYNC_FULL_DONE",
            ok: false,
            error: "Amazon plugin not found. Load the OLOG import extension and sign in.",
          },
          window.location.origin
        );
        return;
      }
      if (response && response.ok === false) {
        window.postMessage(
          {
            source: EXT_SOURCE,
            type: "OLOG_SYNC_FULL_DONE",
            ok: false,
            error: response.error || "Sync could not start.",
          },
          window.location.origin
        );
      }
    });
    return;
  }

  if (data.type === "OLOG_SYNC_LOAD_OUT") {
    chrome.runtime.sendMessage({ type: "OLOG_SYNC_LOAD_OUT", job: data.job }, (response) => {
      const missing = chrome.runtime.lastError;
      if (missing) {
        window.postMessage(
          {
            source: EXT_SOURCE,
            type: "OLOG_SYNC_LOAD_OUT_DONE",
            job: data.job,
            ok: false,
            error: "Amazon plugin not found. Load the OLOG import extension and sign in.",
          },
          window.location.origin
        );
        return;
      }
      if (response && response.ok === false) {
        window.postMessage(
          {
            source: EXT_SOURCE,
            type: "OLOG_SYNC_LOAD_OUT_DONE",
            job: data.job,
            ok: false,
            error: response.error,
            line: response.line,
          },
          window.location.origin
        );
      }
    });
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== "OLOG_SYNC_LOAD_OUT_DONE" && message?.type !== "OLOG_SYNC_FULL_DONE") return;
  window.postMessage({ source: EXT_SOURCE, ...message }, window.location.origin);
});