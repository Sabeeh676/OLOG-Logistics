import { handleApiError } from "@/lib/api/errors";
import { requireLocationsReadAccess } from "@/lib/security/api-access";
import { jsonOk } from "@/lib/api/response";
import { serializeDepartment } from "@/lib/departments/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    await requireLocationsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const departments = await withPrismaRetry(() =>
      prisma.department.findMany({
        where: { tenantId },
        orderBy: [{ isActive: "desc" }, { name: "asc" }],
      })
    );

    return jsonOk(departments.map(serializeDepartment));
  } catch (error) {
    return handleApiError(error);
  }
}
