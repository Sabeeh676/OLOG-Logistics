import { VehiclesModule } from "@/components/vehicles/vehicles-module";
import { enforceRoles } from "@/lib/auth/guards";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { ensureVehicleSchema } from "@/lib/db/ensure-vehicle-schema";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { serializeVehicle } from "@/lib/vehicles/types";

export default async function FleetVehiclesPage() {
  const session = await enforceRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
  const canManage = session.user.role === "COMPANY_ADMIN";
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Fleet Registry</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to manage fleet vehicles.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureVehicleSchema();

  const vehicles = await withPrismaRetry(() =>
    prisma.vehicle.findMany({
      where: { tenantId },
      orderBy: [{ isActive: "desc" }, { unitNumber: "asc" }],
    })
  );

  return (
    <VehiclesModule
      initialVehicles={vehicles.map(serializeVehicle)}
      canManage={canManage}
      tenantName={session.user.tenantName}
    />
  );
}
