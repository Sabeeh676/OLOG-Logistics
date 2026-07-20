import type { SchedulableJobRole } from "@/generated/prisma/client";
import type { UserRole } from "@/lib/auth/types";
import { ROLE_LABELS } from "@/lib/auth/types";
import type { RouteStatus, OnboardingStatus } from "@/generated/prisma/client";
import type { AccountStatus } from "@/lib/employees/account-status";
import { resolveAccountStatus } from "@/lib/employees/account-status";

export type { AccountStatus };

export type EmployeeRecord = {
  id: string;
  tenantId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  position: string | null;
  jobRole: SchedulableJobRole | null;
  driverLicense: string | null;
  licenseExpiration: string | null;
  hourlyRate: number | null;
  overtimeRate: number | null;
  payrollId: string | null;
  isActive: boolean;
  userId: string | null;
  accountStatus: AccountStatus;
  onboardingStatus: OnboardingStatus;
  createdAt: string;
  updatedAt: string;
  activeRoute: EmployeeActiveRoute | null;
};

export type EmployeeActiveRoute = {
  id: string;
  routeNumber: string;
  status: "PENDING" | "EN_ROUTE";
  origin: string;
  destination: string;
  vehicle: {
    id: string;
    unitNumber: string;
    licensePlate: string | null;
  } | null;
};

export type EmployeeFormValues = {
  employeeCode: string;
  fullName: string;
  email: string;
  role: Exclude<UserRole, "SYSTEM_ADMIN">;
  jobRole: SchedulableJobRole | "";
  driverLicense: string;
  licenseExpiration: string;
  phone: string;
  hourlyRate: string;
  overtimeRate: string;
  payrollId: string;
};

export const ASSIGNABLE_EMPLOYEE_ROLES: Exclude<UserRole, "SYSTEM_ADMIN">[] = [
  "COMPANY_ADMIN",
  "SUPERVISOR",
  "EMPLOYEE",
];

export function splitFullName(fullName: string): {
  firstName: string;
  lastName: string;
} {
  const trimmed = fullName.trim();
  const parts = trimmed.split(/\s+/).filter(Boolean);
  if (parts.length === 0) {
    return { firstName: "", lastName: "" };
  }
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(" "),
  };
}

export function formatFullName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName}`.trim();
}

export function formatRoleLabel(role: UserRole): string {
  return ROLE_LABELS[role] ?? role;
}

import { formatAppDate } from "@/lib/format/date";

export function formatDate(value: string | null): string {
  return formatAppDate(value);
}

export function toDateInputValue(value: string | null): string {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toISOString().slice(0, 10);
}

export function isLicenseExpiringSoon(value: string | null): boolean {
  if (!value || isLicenseExpired(value)) return false;

  const exp = new Date(value);
  if (Number.isNaN(exp.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);

  const thirtyDaysFromNow = new Date(today);
  thirtyDaysFromNow.setDate(thirtyDaysFromNow.getDate() + 30);

  return exp >= today && exp <= thirtyDaysFromNow;
}

export function isLicenseExpired(value: string | null): boolean {
  if (!value) return false;
  const exp = new Date(value);
  if (Number.isNaN(exp.getTime())) return false;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  exp.setHours(0, 0, 0, 0);
  return exp < today;
}

export type EmployeeDisplayStatus = {
  label: "Active" | "Inactive" | "Expired" | "Expiring Soon";
  className: string;
};

export type EmployeeAssignment = {
  label: string;
  className: string;
};

function pickActiveRoute(
  routes: Array<{
    id: string;
    routeNumber: string;
    status: RouteStatus;
    origin: string;
    destination: string;
    vehicle: {
      id: string;
      unitNumber: string;
      licensePlate: string | null;
    } | null;
  }>
): EmployeeActiveRoute | null {
  if (routes.length === 0) return null;

  const enRoute = routes.find((route) => route.status === "EN_ROUTE");
  if (enRoute) return enRoute as EmployeeActiveRoute;

  const pending = routes.find((route) => route.status === "PENDING");
  return pending ? (pending as EmployeeActiveRoute) : null;
}

/** Assignment badge from active dispatch routes (PENDING / EN_ROUTE). */
export function getEmployeeAssignment(employee: EmployeeRecord): EmployeeAssignment {
  if (!employee.activeRoute) {
    return {
      label: "Available / Unassigned",
      className: "bg-slate-100 text-slate-600",
    };
  }

  if (employee.activeRoute.status === "EN_ROUTE") {
    return {
      label: `On Route (${employee.activeRoute.routeNumber})`,
      className: "bg-emerald-50 text-emerald-700",
    };
  }

  const vehicleLabel = employee.activeRoute.vehicle?.unitNumber;
  return {
    label: vehicleLabel
      ? `Assigned (${vehicleLabel})`
      : `Assigned (${employee.activeRoute.routeNumber})`,
    className: "bg-blue-50 text-blue-800",
  };
}

/** Status badge: license compliance overrides employment status when expiring/expired. */
export function getEmployeeDisplayStatus(employee: {
  isActive: boolean;
  licenseExpiration: string | null;
}): EmployeeDisplayStatus {
  if (isLicenseExpired(employee.licenseExpiration)) {
    return {
      label: "Expired",
      className: "bg-red-50 text-red-700",
    };
  }

  if (isLicenseExpiringSoon(employee.licenseExpiration)) {
    return {
      label: "Expiring Soon",
      className: "bg-yellow-100 text-yellow-800",
    };
  }

  if (!employee.isActive) {
    return {
      label: "Inactive",
      className: "bg-slate-100 text-slate-600",
    };
  }

  return {
    label: "Active",
    className: "bg-emerald-50 text-emerald-700",
  };
}

export function employeeToFormValues(employee: EmployeeRecord): EmployeeFormValues {
  return {
    employeeCode: employee.employeeCode,
    fullName: formatFullName(employee.firstName, employee.lastName),
    email: employee.email,
    role: employee.role === "SYSTEM_ADMIN" ? "EMPLOYEE" : employee.role,
    jobRole: employee.jobRole ?? "",
    driverLicense: employee.driverLicense ?? "",
    licenseExpiration: toDateInputValue(employee.licenseExpiration),
    phone: employee.phone ?? "",
    hourlyRate:
      employee.hourlyRate !== null && employee.hourlyRate !== undefined
        ? String(employee.hourlyRate)
        : "",
    overtimeRate:
      employee.overtimeRate !== null && employee.overtimeRate !== undefined
        ? String(employee.overtimeRate)
        : "",
    payrollId: employee.payrollId ?? "",
  };
}

export function serializeEmployee(employee: {
  id: string;
  tenantId: string;
  employeeCode: string;
  firstName: string;
  lastName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  position: string | null;
  jobRole?: SchedulableJobRole | null;
  driverLicense: string | null;
  licenseExpiration: Date | null;
  hourlyRate?: { toString(): string } | number | null;
  overtimeRate?: { toString(): string } | number | null;
  payrollId?: string | null;
  isActive: boolean;
  userId?: string | null;
  onboardingStatus?: OnboardingStatus;
  createdAt: Date;
  updatedAt: Date;
  user?: {
    id: string;
    passwordHash: string | null;
    mustChangePassword?: boolean;
    isActive: boolean;
  } | null;
  routes?: Array<{
    id: string;
    routeNumber: string;
    status: RouteStatus;
    origin: string;
    destination: string;
    vehicle: {
      id: string;
      unitNumber: string;
      licensePlate: string | null;
    } | null;
  }>;
}): EmployeeRecord {
  const toRate = (value: { toString(): string } | number | null | undefined) => {
    if (value === null || value === undefined) return null;
    const numeric = Number(value);
    return Number.isFinite(numeric) ? numeric : null;
  };

  return {
    id: employee.id,
    tenantId: employee.tenantId,
    employeeCode: employee.employeeCode,
    firstName: employee.firstName,
    lastName: employee.lastName,
    email: employee.email,
    phone: employee.phone,
    role: employee.role,
    position: employee.position,
    jobRole: employee.jobRole ?? null,
    driverLicense: employee.driverLicense,
    licenseExpiration: employee.licenseExpiration?.toISOString() ?? null,
    hourlyRate: toRate(employee.hourlyRate),
    overtimeRate: toRate(employee.overtimeRate),
    payrollId: employee.payrollId ?? null,
    isActive: employee.isActive,
    userId: employee.userId ?? employee.user?.id ?? null,
    accountStatus: resolveAccountStatus(employee.user ?? null),
    onboardingStatus: employee.onboardingStatus ?? "NOT_STARTED",
    createdAt: employee.createdAt.toISOString(),
    updatedAt: employee.updatedAt.toISOString(),
    activeRoute: pickActiveRoute(employee.routes ?? []),
  };
}

export function formValuesToPayload(values: EmployeeFormValues) {
  const { firstName, lastName } = splitFullName(values.fullName);
  const employeeCode = values.employeeCode.trim();
  return {
    ...(employeeCode ? { employeeCode } : {}),
    firstName,
    lastName,
    email: values.email,
    role: values.role,
    jobRole: values.jobRole ? values.jobRole : null,
    phone: values.phone || undefined,
    driverLicense: values.driverLicense || undefined,
    licenseExpiration: values.licenseExpiration || undefined,
    hourlyRate: values.hourlyRate ? Number(values.hourlyRate) : undefined,
    overtimeRate: values.overtimeRate ? Number(values.overtimeRate) : undefined,
    payrollId: values.payrollId || undefined,
  };
}
