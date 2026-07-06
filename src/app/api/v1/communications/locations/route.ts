import { handleApiError } from "@/lib/api/errors";
import { jsonOk } from "@/lib/api/response";
import { requireCommunicationsReadAccess } from "@/lib/security/communications-access";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";
import { resolveTenantId } from "@/lib/tenant/context";

export async function GET() {
  try {
    await requireCommunicationsReadAccess();
    const tenantId = await resolveTenantId();
    await ensureTenantExists(tenantId);

    const locations = await prisma.location.findMany({
      where: { tenantId, isActive: true },
      select: { id: true, name: true },
      orderBy: { name: "asc" },
    });

    return jsonOk(locations);
  } catch (error) {
    return handleApiError(error);
  }
}
