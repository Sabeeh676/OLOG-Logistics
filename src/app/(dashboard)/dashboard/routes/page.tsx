import { RoutesVansModule } from "@/components/compliance/routes-vans-module";
import { loadLatestInvoiceRecon } from "@/lib/amazon-imports/invoice-recon";
import { loadAmazonOperations } from "@/lib/amazon-imports/operations-service";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { getOpsSettings } from "@/lib/ops-settings/service";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function RoutesVansPage() {
  const session = await enforceRouteAccess("/dashboard/routes");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Routes and vans</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view Amazon routes and vans.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const [operations, invoiceRecon, ops] = await Promise.all([
    loadAmazonOperations(tenantId),
    loadLatestInvoiceRecon(tenantId),
    getOpsSettings(tenantId),
  ]);

  const canUpload =
    session.user.role === "COMPANY_ADMIN" || session.user.role === "SUPERVISOR";
  const defaultStationCode = ops.stations[0]?.code ?? "";

  return (
    <RoutesVansModule
      tenantName={session.user.tenantName}
      initialOperations={operations}
      initialInvoiceRecon={invoiceRecon}
      canUpload={canUpload}
      defaultStationCode={defaultStationCode}
    />
  );
}
