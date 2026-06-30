import { ApiError } from "@/lib/api/errors";
import { env } from "@/lib/env";
import { isProductionDeploy } from "@/lib/env/production";

function readCronSecretFromRequest(request: Request): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length);
  }

  return request.headers.get("x-cron-secret");
}

/**
 * Validates cron job authorization.
 * Production requires a configured CRON_SECRET matching the request header.
 */
export function assertCronAuthorized(request: Request): void {
  const secret = env.cron.secret;
  const token = readCronSecretFromRequest(request);

  if (!secret) {
    if (isProductionDeploy()) {
      throw new ApiError(503, "CRON_SECRET is not configured.");
    }
    return;
  }

  if (!token || token !== secret) {
    throw new ApiError(401, "Invalid cron authorization.");
  }
}
