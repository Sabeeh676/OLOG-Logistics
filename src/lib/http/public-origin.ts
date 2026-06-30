/**
 * Canonical public site URL from environment.
 * On Netlify, URL is the live site (e.g. olog-logistics.netlify.app) — prefer it over a stale APP_URL.
 */
export function resolveConfiguredAppUrl(): string {
  const netlifySite =
    process.env.URL?.trim() || process.env.DEPLOY_PRIME_URL?.trim() || "";
  const configured = process.env.APP_URL?.trim() || "";

  if (process.env.NETLIFY === "true" && netlifySite) {
    return netlifySite.replace(/\/$/, "");
  }

  if (configured) {
    return configured.replace(/\/$/, "");
  }

  if (netlifySite) {
    return netlifySite.replace(/\/$/, "");
  }

  return "http://localhost:3000";
}

/** Public site URL for invite/activation links (prefers the live request origin). */
export function resolvePublicAppUrl(request?: Request): string {
  if (request) {
    const fromRequest = originFromRequest(request);
    if (fromRequest) {
      return fromRequest;
    }
  }

  return resolveConfiguredAppUrl();
}

function originFromRequest(request: Request): string | null {
  try {
    const url = new URL(request.url);
    const host =
      request.headers.get("x-forwarded-host")?.split(",")[0]?.trim() ||
      request.headers.get("host")?.trim() ||
      url.host;

    if (!host || host.includes("localhost")) {
      return null;
    }

    const proto =
      request.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() ||
      url.protocol.replace(":", "");

    if (proto !== "http" && proto !== "https") {
      return null;
    }

    return `${proto}://${host}`;
  } catch {
    return null;
  }
}
