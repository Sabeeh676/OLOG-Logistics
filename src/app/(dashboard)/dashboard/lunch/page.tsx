import { LunchBreaksModule } from "@/components/compliance/lunch-breaks-module";
import { listAmazonImportCaptures } from "@/lib/amazon-imports/service";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function LunchBreaksPage() {
  const session = await enforceRouteAccess("/dashboard/lunch");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Lunch breaks</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view Amazon lunch clock-in and clock-out times.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const captures = await listAmazonImportCaptures(tenantId, { kind: "meal_break", limit: 12 });

  return (
    <LunchBreaksModule
      tenantName={session.user.tenantName}
      initialCaptures={captures}
    />
  );
}
