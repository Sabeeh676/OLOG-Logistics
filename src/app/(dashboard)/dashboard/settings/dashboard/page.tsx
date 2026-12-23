import { DashboardSettingsPanel } from "@/components/settings/dashboard/dashboard-settings-panel";
import type { DashboardTileUser } from "@/components/settings/dashboard/dashboard-settings-panel";
import { loadSettingsPageContext } from "@/lib/settings/load-settings-page";
import { prisma, withPrismaRetry } from "@/lib/prisma";

export default async function DashboardSettingsPage() {
  const { tenantId, ops } = await loadSettingsPageContext();

  if (!tenantId || !ops) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Dashboard</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company tenant to manage settings.
        </p>
      </div>
    );
  }

  const stationLabel = ops.stations[0]?.name ?? "Bath, NY";

  const [users, payRateMissing] = await withPrismaRetry(() =>
    Promise.all([
      prisma.user.findMany({
        where: { tenantId, isActive: true, role: { in: ["COMPANY_ADMIN", "SUPERVISOR"] } },
        select: {
          id: true,
          role: true,
          employee: { select: { firstName: true, lastName: true, hourlyRate: true } },
        },
        orderBy: { createdAt: "asc" },
        take: 50,
      }),
      prisma.employee.count({
        where: { tenantId, hourlyRate: null },
      }),
    ])
  );

  const tileUsers: DashboardTileUser[] = users.map((user) => {
    const name = user.employee
      ? `${user.employee.firstName} ${user.employee.lastName}`.trim()
      : "User";
    const roleLabel =
      user.role === "COMPANY_ADMIN"
        ? "Owner"
        : user.role === "SUPERVISOR"
          ? "Manager"
          : "Staff";
    const isOwner = user.role === "COMPANY_ADMIN";
    const needsWageAccess =
      !isOwner && user.role === "SUPERVISOR" && user.employee?.hourlyRate == null;

    return {
      userId: user.id,
      name,
      roleLabel,
      stationLabel,
      isOwner,
      needsWageAccess,
    };
  });

  return (
    <DashboardSettingsPanel
      initial={ops}
      tileUsers={tileUsers}
      employeesWithoutPayRate={payRateMissing}
    />
  );
}