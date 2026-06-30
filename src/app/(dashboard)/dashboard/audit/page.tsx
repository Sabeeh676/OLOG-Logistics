import { AuditLogModule } from "@/components/audit/audit-log-module";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { formatFullName } from "@/lib/employees/types";
import { prisma, withPrismaRetry } from "@/lib/prisma";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function AuditLogPage() {
  const session = await enforceRouteAccess("/dashboard/audit");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Audit Log</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to view audit events.
        </p>
      </div>
    );
  }

  const userOptions = await withPrismaRetry(async () => {
    await ensureTenantExists(tenantId);

    const users = await prisma.user.findMany({
      where: { tenantId, isActive: true },
      select: {
        id: true,
        email: true,
        employee: {
          select: { firstName: true, lastName: true },
        },
      },
      orderBy: { email: "asc" },
    });

    return users.map((user) => ({
      id: user.id,
      email: user.email,
      label: user.employee
        ? `${formatFullName(user.employee.firstName, user.employee.lastName)} (${user.email})`
        : user.email,
    }));
  });

  return (
    <AuditLogModule tenantName={session.user.tenantName} users={userOptions} />
  );
}
