import { redirect } from "next/navigation";
import { InspectionsModule } from "@/components/inspections/inspections-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { resolveEmployeeForSession } from "@/lib/employees/resolve-employee";
import { serializeInspection } from "@/lib/inspections/types";
import { formatVehicleLabel } from "@/lib/dispatch/types";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { prisma } from "@/lib/prisma";

export default async function InspectionsPage() {
  const session = await enforceRouteAccess("/dashboard/inspections");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    redirect("/dashboard");
  }

  await ensureTenantExists(tenantId);

  const employee = await resolveEmployeeForSession(tenantId, session.user);

  const [vehicles, inspections] = await Promise.all([
    prisma.vehicle.findMany({
      where: { tenantId, isActive: true },
      orderBy: { unitNumber: "asc" },
    }),
    employee
      ? prisma.vehicleInspection.findMany({
          where: { tenantId, employeeId: employee.id },
          include: {
            vehicle: { select: { id: true, unitNumber: true, licensePlate: true } },
            employee: { select: { firstName: true, lastName: true } },
          },
          orderBy: { submittedAt: "desc" },
          take: 20,
        })
      : Promise.resolve([]),
  ]);

  return (
    <InspectionsModule
      inspectorName={session.user.name}
      vehicles={vehicles.map((vehicle) => ({
        id: vehicle.id,
        label: formatVehicleLabel(vehicle),
        unitNumber: vehicle.unitNumber,
      }))}
      initialInspections={inspections.map(serializeInspection)}
    />
  );
}
