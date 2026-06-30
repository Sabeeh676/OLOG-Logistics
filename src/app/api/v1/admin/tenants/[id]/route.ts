import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { setTenantActiveStatus } from "@/lib/admin/tenants";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { updateTenantStatusSchema } from "@/lib/validations/admin";

type RouteContext = { params: Promise<{ id: string }> };

export async function PATCH(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(["SYSTEM_ADMIN"]);
    const { id } = await context.params;
    const body = updateTenantStatusSchema.parse(await request.json());
    const tenant = await setTenantActiveStatus(id, body.isActive);

    return jsonOk({
      tenant,
      message: body.isActive ? "Tenant activated." : "Tenant suspended.",
    });
  } catch (error) {
    return handleApiError(error);
  }
}
