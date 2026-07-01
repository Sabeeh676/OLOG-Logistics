import { DispatchModule } from "@/components/dispatch/dispatch-module";
import { enforceCoordinatorAccess } from "@/lib/auth/guards";
import {
  listRouteAssignableDrivers,
  listRouteAssignableVehicles,
} from "@/lib/dispatch/route-drivers";
import { serializeRoute } from "@/lib/dispatch/types";
import { ensureDispatchRouteSchema } from "@/lib/db/ensure-dispatch-route-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function DispatchPage() {
  const session = await enforceCoordinatorAccess();
  const canManage = ["COMPANY_ADMIN", "SUPERVISOR"].includes(session.user.role)
    || session.user.jobRole === "DISPATCHER";
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Dispatch & Routing</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to manage dispatches.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureDispatchRouteSchema();

  const [routes, drivers, vehicles] = await Promise.all([
    prisma.route.findMany({
      where: { tenantId },
      include: {
        driver: {
          select: {
            id: true,
            firstName: true,
            lastName: true,
            employeeCode: true,
            licenseExpiration: true,
          },
        },
        vehicle: {
          select: {
            id: true,
            unitNumber: true,
            make: true,
            model: true,
            licensePlate: true,
            insuranceExpiration: true,
          },
        },
      },
      orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    }),
    listRouteAssignableDrivers(tenantId),
    listRouteAssignableVehicles(tenantId),
  ]);

  return (
    <DispatchModule
      initialRoutes={routes.map(serializeRoute)}
      drivers={drivers}
      vehicles={vehicles}
      canManage={canManage}
      tenantName={session.user.tenantName}
    />
  );
}
