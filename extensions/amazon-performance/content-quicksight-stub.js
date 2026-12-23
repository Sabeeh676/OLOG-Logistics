/**
 * Minimal QuickSight embed hook. Grants the extension a listener on Amazon's
 * supplementary report iframes once optional host permission is allowed.
 */
if (/\.quicksight\.aws\.amazon\.com$/i.test(location.host)) {
  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "OLOG_QS_PING") {
      sendResponse({ ok: true, href: location.href });
      return true;
    }
    return false;
  });
}