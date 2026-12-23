const CONTEXT_URL = "https://logistics.amazon.com/companion/platform/api/context";
const DSP_CODE_RE = /^[A-Z0-9]{1,12}$/;
const PROVIDER_ID_RE = /^amzn1\.flex\.provider\.v1\.[0-9a-f-]{36}$/i;

export function parseAmazonContext(json) {
  let body = json;
  if (typeof body === "string") {
    try {
      body = JSON.parse(body);
    } catch {
      return null;
    }
  }
  const user = body?.user;
  if (!user || typeof user !== "object") return null;
  const dspCode = String(user.dspShortCode || "")
    .trim()
    .toUpperCase();
  const providerId = String(user.dspId || "")
    .trim()
    .toLowerCase();
  return {
    dspCode: DSP_CODE_RE.test(dspCode) ? dspCode : "",
    providerId: PROVIDER_ID_RE.test(providerId) ? providerId : "",
  };
}

export function sessionMatchesSettings(session, settings) {
  const expectedDsp = String(settings?.expectedDsp || "")
    .trim()
    .toUpperCase();
  const expectedCompanyId = String(settings?.expectedCompanyId || "")
    .trim()
    .toLowerCase();
  if (!session) return { ok: false, error: "Could not read the Amazon login (companion context)." };
  if (expectedDsp && session.dspCode && session.dspCode !== expectedDsp) {
    return {
      ok: false,
      error: `Amazon DSP is ${session.dspCode} but OLOG expects ${expectedDsp}. Fix Settings → Company → Amazon or sign into the correct DSP in Chrome.`,
    };
  }
  if (expectedCompanyId && session.providerId && session.providerId !== expectedCompanyId) {
    return {
      ok: false,
      error: `Amazon company id does not match OLOG. Update Settings → Company → Amazon company id.`,
    };
  }
  return { ok: true, dspCode: session.dspCode, providerId: session.providerId };
}

export { CONTEXT_URL };