import { formatVehicleLabel } from "@/lib/dispatch/types";
import {
  notifyDispatchAssigned,
  notifyDispatchUpdated,
} from "@/lib/notifications/workforce";

type RouteNotifySnapshot = {
  id: string;
  routeNumber: string;
  origin: string;
  destination: string;
  status: string;
  driverId: string | null;
  vehicleId: string | null;
  vehicle: {
    unitNumber: string;
    make: string | null;
    model: string | null;
    licensePlate: string | null;
  } | null;
};

function vehicleLabel(
  vehicle: RouteNotifySnapshot["vehicle"]
): string | null {
  if (!vehicle) return null;
  return formatVehicleLabel(vehicle);
}

export async function notifyDriverForRouteChange(input: {
  tenantId: string;
  previous: {
    driverId: string | null;
    vehicleId: string | null;
    status: string;
  };
  route: RouteNotifySnapshot;
}): Promise<void> {
  const { previous, route } = input;
  const driverId = route.driverId;
  if (!driverId) return;

  const driverChanged = previous.driverId !== driverId;
  const vehicleChanged = previous.vehicleId !== route.vehicleId;
  const deployed =
    route.status === "EN_ROUTE" && previous.status !== "EN_ROUTE";

  const payload = {
    tenantId: input.tenantId,
    employeeId: driverId,
    routeId: route.id,
    routeNumber: route.routeNumber,
    origin: route.origin,
    destination: route.destination,
    vehicleLabel: vehicleLabel(route.vehicle),
  };

  if (driverChanged) {
    await notifyDispatchAssigned({
      ...payload,
      deployed: deployed || route.status === "EN_ROUTE",
    });
    return;
  }

  if (deployed) {
    await notifyDispatchAssigned({
      ...payload,
      deployed: true,
    });
    return;
  }

  if (vehicleChanged) {
    await notifyDispatchUpdated(payload);
  }
}
