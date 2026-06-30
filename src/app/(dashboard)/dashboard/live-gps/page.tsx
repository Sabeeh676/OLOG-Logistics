import { LiveGpsModule } from "@/components/live-gps/live-gps-module";
import { enforceRoles } from "@/lib/auth/guards";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";
import { getTenantSettings } from "@/lib/tenant-settings/service";
import { prisma } from "@/lib/prisma";

export default async function LiveGpsPage() {
  const session = await enforceRoles(["COMPANY_ADMIN", "SUPERVISOR"]);
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Live GPS</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a tenant context to view driver locations.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);

  const [settings, tenant] = await Promise.all([
    getTenantSettings(tenantId),
    prisma.tenant.findUnique({
      where: { id: tenantId },
      select: { name: true },
    }),
  ]);

  return (
    <LiveGpsModule
      liveGpsEnabled={settings.liveGpsEnabled}
      tenantName={tenant?.name ?? null}
    />
  );
}
