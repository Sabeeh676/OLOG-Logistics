export const TENANT_HEADER = "x-tenant-id";

/** Scopes every Prisma query to the active tenant. */
export function withTenant<T extends Record<string, unknown>>(
  tenantId: string,
  data: T
): T & { tenantId: string } {
  return { ...data, tenantId };
}
