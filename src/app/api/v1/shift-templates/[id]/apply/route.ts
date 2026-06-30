import { handleApiError } from "@/lib/api/errors";
import { jsonCreated } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import { applyShiftTemplate } from "@/lib/shift-templates/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { applyShiftTemplateSchema } from "@/lib/validations/shift-templates";

type RouteContext = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: RouteContext) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const { id } = await context.params;
    const body = applyShiftTemplateSchema.parse(await request.json());

    const result = await applyShiftTemplate(tenantId, id, body);
    return jsonCreated({
      ...result,
      message: `Shift created from template "${result.template.name}".`,
    });
  } catch (error) {
    return handleApiError(error);
  }
}
