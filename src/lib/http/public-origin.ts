import { env } from "@/lib/env";

/** Public site URL for invite/activation links (prefers the live request origin). */
export function resolvePublicAppUrl(request?: Request): string {
  if (request) {
    const fromRequest = originFromRequest(request);
    if (fromRequest) {
      return fromRequest;
    }
  }

  const configured = env.app.url.trim();
  if (configured) {
    return configured.replace(/\/$/, "");
  }

  const netlifyUrl =
    process.env.URL?.trim() || process.env.DEPLOY_PRIME_URL?.trim() || "";
  return netlifyUrl.replace(/\/$/, "") || "http://localhost:3000";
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
