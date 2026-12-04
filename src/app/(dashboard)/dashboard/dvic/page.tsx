import { DvicTimesModule } from "@/components/compliance/dvic-times-module";
import { listAmazonImportCaptures } from "@/lib/amazon-imports/service";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function DvicTimesPage() {
  const session = await enforceRouteAccess("/dashboard/dvic");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">DVIC times</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view Amazon inspection times.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const captures = await listAmazonImportCaptures(tenantId, { kind: "dvic", limit: 8 });

  return (
    <DvicTimesModule
      tenantName={session.user.tenantName}
      initialCaptures={captures}
    />
  );
}
