import { handleApiError, ApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { ROLE_LABELS } from "@/lib/auth/types";
import { isProductionDeploy } from "@/lib/env/production";

/** Dev-only reference endpoint listing RBAC roles. Disabled in production. */
export async function GET() {
  try {
    if (isProductionDeploy()) {
      throw new ApiError(404, "Not found.");
    }

    return jsonOk({
      roles: Object.entries(ROLE_LABELS).map(([value, label]) => ({
        value,
        label,
      })),
      note: "Use npm run db:seed locally for demo portal accounts. Production tenants are provisioned via /admin/tenants.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
