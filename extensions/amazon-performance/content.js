function collectAmazonPagePayload() {
  const main = document.querySelector("main") ?? document.body;
  const rawText = (main.innerText || document.body.innerText || "")
    .replace(/\u00a0/g, " ")
    .slice(0, 80000);

  return {
    sourceUrl: location.href,
    pageTitle: document.title || "Amazon Logistics",
    rawText,
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  const type = message?.type;
  if (type !== "OLOG_COLLECT_AMAZON_PAGE" && type !== "OLOG_COLLECT_AMAZON_PERFORMANCE") {
    return;
  }

  try {
    sendResponse({ ok: true, payload: collectAmazonPagePayload() });
  } catch (error) {
    sendResponse({
      ok: false,
      error: error instanceof Error ? error.message : "Could not read this page.",
    });
  }

  return true;
});
