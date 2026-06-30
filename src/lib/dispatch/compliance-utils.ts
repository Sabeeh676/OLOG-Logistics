import { isLicenseExpired } from "@/lib/employees/types";
import { isInsuranceExpired } from "@/lib/vehicles/types";

export function isDriverCompliant(employee: {
  isActive: boolean;
  licenseExpiration: Date | string | null;
}): boolean {
  if (!employee.isActive) return false;
  if (!employee.licenseExpiration) return true;
  const value =
    employee.licenseExpiration instanceof Date
      ? employee.licenseExpiration.toISOString()
      : employee.licenseExpiration;
  return !isLicenseExpired(value);
}

export function isVehicleDispatchCompliant(vehicle: {
  isActive: boolean;
  status: string;
  insuranceExpiration: Date | string | null;
}): boolean {
  if (!vehicle.isActive || vehicle.status !== "ACTIVE") return false;
  if (!vehicle.insuranceExpiration) return true;
  const value =
    vehicle.insuranceExpiration instanceof Date
      ? vehicle.insuranceExpiration.toISOString()
      : vehicle.insuranceExpiration;
  return !isInsuranceExpired(value);
}
