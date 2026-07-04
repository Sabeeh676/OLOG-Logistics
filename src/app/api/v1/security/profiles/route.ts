import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireApiSession } from "@/lib/auth/api-auth";
import { enrichSessionUser } from "@/lib/auth/dispatcher-auth";
import { ensureSecurityProfilesSchema } from "@/lib/db/ensure-security-profiles-schema";
import { resolveTenantId } from "@/lib/tenant/context";
import {
  listSecurityProfiles,
  updateSecurityProfile,
} from "@/lib/security/service";
import { requirePermission } from "@/lib/security/require-permission";
import {
  serializeSecurityProfile,
  updateSecurityProfileSchema,
} from "@/lib/validations/security";
import type { WorkforceRoleSlug } from "@/lib/security/permissions";

export async function GET() {
  try {
    try {
      await ensureSecurityProfilesSchema();
    } catch (schemaError) {
      console.error("[security/profiles] schema ensure failed:", schemaError);
    }

    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("security_profiles.manage", user);
    const tenantId = await resolveTenantId();

    const profiles = await listSecurityProfiles(tenantId);
    return jsonOk(profiles.map(serializeSecurityProfile));
  } catch (error) {
    return handleApiError(error);
  }
}

export async function PATCH(request: Request) {
  try {
    await ensureSecurityProfilesSchema();
    const session = await requireApiSession();
    const user = await enrichSessionUser(session.user);
    await requirePermission("security_profiles.manage", user);
    const tenantId = await resolveTenantId();

    const body = updateSecurityProfileSchema.parse(await request.json());
    const updated = await updateSecurityProfile(
      tenantId,
      body.roleSlug as WorkforceRoleSlug,
      body.permissions
    );

    return jsonOk(serializeSecurityProfile(updated));
  } catch (error) {
    return handleApiError(error);
  }
}
