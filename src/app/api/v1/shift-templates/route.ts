import { handleApiError } from "@/lib/api/errors";
import { jsonCreated, jsonOk } from "@/lib/api/response";
import { requireApiRoles } from "@/lib/auth/api-auth";
import { SHIFT_WRITE_ROLES } from "@/lib/auth/shift-auth";
import {
  createShiftTemplate,
  listShiftTemplates,
} from "@/lib/shift-templates/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";
import { createShiftTemplateSchema } from "@/lib/validations/shift-templates";

export async function GET() {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const templates = await listShiftTemplates(tenantId);
    return jsonOk(templates);
  } catch (error) {
    return handleApiError(error);
  }
}

export async function POST(request: Request) {
  try {
    await requireApiRoles(SHIFT_WRITE_ROLES);
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);
    const body = createShiftTemplateSchema.parse(await request.json());

    const template = await createShiftTemplate(tenantId, body);
    return jsonCreated(template);
  } catch (error) {
    return handleApiError(error);
  }
}
