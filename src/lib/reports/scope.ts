import type { Prisma } from "@/generated/prisma/client";
import { reportScopeSchema } from "@/lib/validations/reports";

export type ReportScope = {
  locationId?: string;
  departmentId?: string;
};

export function parseReportScope(searchParams: URLSearchParams): ReportScope {
  return reportScopeSchema.parse({
    locationId: searchParams.get("locationId") || undefined,
    departmentId: searchParams.get("departmentId") || undefined,
  });
}

export function employeeWhereFromScope(
  scope: ReportScope
): Prisma.EmployeeWhereInput {
  if (!scope.departmentId) return {};
  return { departmentId: scope.departmentId };
}

export function shiftWhereFromScope(scope: ReportScope): Prisma.ShiftWhereInput {
  return {
    ...(scope.locationId ? { locationId: scope.locationId } : {}),
    ...(scope.departmentId ? { departmentId: scope.departmentId } : {}),
  };
}

export function scopeQueryString(scope: ReportScope): string {
  const params = new URLSearchParams();
  if (scope.locationId) params.set("locationId", scope.locationId);
  if (scope.departmentId) params.set("departmentId", scope.departmentId);
  const query = params.toString();
  return query ? `&${query}` : "";
}
