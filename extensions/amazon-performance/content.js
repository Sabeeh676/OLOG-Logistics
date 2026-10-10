function collectAmazonPerformancePayload() {
  const main = document.querySelector("main") ?? document.body;
  const rawText = (main.innerText || document.body.innerText || "")
    .replace(/\u00a0/g, " ")
    .slice(0, 80000);

  return {
    sourceUrl: location.href,
    pageTitle: document.title || "Amazon Performance",
    rawText,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "OLOG_COLLECT_AMAZON_PERFORMANCE") {
    return;
  }

  try {
    sendResponse({ ok: true, payload: collectAmazonPerformancePayload() });
  } catch (error) {
    sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : "Could not read this page.",
    });
  }

  return true;
});
