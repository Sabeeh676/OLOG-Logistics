import { VansAssetsModule } from "@/components/compliance/vans-assets-module";
import { loadVansBoard } from "@/lib/amazon-imports/vans-board";
import { enforceRouteAccess } from "@/lib/auth/guards";
import { ensureAmazonImportSchema } from "@/lib/db/ensure-amazon-import-schema";
import { ensureTenantExists } from "@/lib/tenant/ensure-tenant";

export default async function VansAssetsPage() {
  const session = await enforceRouteAccess("/dashboard/vans");
  const tenantId = session.user.tenantId;

  if (!tenantId) {
    return (
      <div className="rounded-xl border border-border bg-white p-8 shadow-sm">
        <h2 className="text-xl font-bold text-navy">Vans and assets</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Select a company to view the Amazon van roster.
        </p>
      </div>
    );
  }

  await ensureTenantExists(tenantId);
  await ensureAmazonImportSchema();
  const board = await loadVansBoard(tenantId);

  const canUpload =
    session.user.role === "COMPANY_ADMIN" || session.user.role === "SUPERVISOR";

  return (
    <VansAssetsModule
      tenantName={session.user.tenantName}
      initialBoard={board}
      canUpload={canUpload}
    />
  );
}
