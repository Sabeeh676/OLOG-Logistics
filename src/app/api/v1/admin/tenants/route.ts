import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import {
  listTenantsForSystemAdmin,
  provisionTenant,
} from "@/lib/admin/tenants";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { provisionTenantSchema } from "@/lib/validations/admin";
import { resolvePublicAppUrl } from "@/lib/http/public-origin";

export async function GET() {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);
    const tenants = await listTenantsForSystemAdmin();
    return jsonOk({ tenants });
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);
    const body = provisionTenantSchema.parse(await request.json());
    const result = await provisionTenant(body, {
      appBaseUrl: resolvePublicAppUrl(request),
    });

    return jsonCreated({
      tenant: result.tenant,
      adminUserId: result.adminUserId,
      activationUrl: result.activationUrl,
      inviteExpiresAt: result.inviteExpiresAt,
      message:
        "Tenant provisioned. An onboarding email was sent to the company administrator.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
